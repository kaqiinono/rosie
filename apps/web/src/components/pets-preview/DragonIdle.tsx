import { useFrame, useThree } from '@react-three/fiber'
import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import { BufferAttribute, BufferGeometry, Color, Float32BufferAttribute, MathUtils, Mesh, Vector3, type Group, type Ray } from 'three'
import type { DragonFamily, Posture } from './dragonDesign'
import type { Point } from './dragonGeometry'
import { lowerLidLift, restingFace, withRestingTarget } from './dragonGeometryV2'
import { moveWing, relaxedPose } from './dragonWings'
import { resting, updateReaction, useDragonTouch, type Landmark } from './useDragonTouch'
import { stillFace, updateExpression, type Expression } from './dragonExpressions'
import { prepareFace } from './dragonFaceMotion'
import { tasteBerry } from './dragonFeeding'
import { castFlowerSpell } from './dragonFlowerSpell'
import { tendEgg, type EggMotion } from './dragonEggMotion'
import { Stance, useStance, useStanceTimeline, type StanceFrame } from './DragonStance'

const initialMotion = () => ({
  ...resting, ...stillFace, breath: 0, nod: 0, blink: 0, sway: 0, lift: 0, idleSmile: 0, nibble: 0,
  left: relaxedPose(), right: relaxedPose(), reach: 0,
})
const neutral = initialMotion()
const Motion = createContext<RefObject<typeof neutral> | null>(null)

export function useExpressionMotion() {
  return useContext(Motion)
}

// Keep the studio on demand rendering. One clock drives the whole dragon,
// including both eyelids. A tiled export must see exactly one pose throughout.
export function IdlePreview({ enabled, capture, family, posture, stanceTarget, walking, cheer, expression, stage, children,
  onGroundTap, travel, landmarks, feeding, spell, eggMotion }: {
  enabled: boolean; capture: RefObject<AbortController | null>; family: DragonFamily
  posture: Posture; stanceTarget: 'stand' | 'ready' | null; walking: boolean
  cheer: number; expression?: Expression; stage?: ReactNode; children: ReactNode
  onGroundTap?: (ray: Ray) => void
  landmarks?: readonly Landmark[]
  feeding?: RefObject<number>
  spell?: RefObject<number>
  eggMotion?: EggMotion
  travel?: (frame: StanceFrame, dt: number) => void
}) {
  const stance = useStanceTimeline(family, stanceTarget, walking, capture, travel)
  const invalidate = useThree(state => state.invalidate)
  const root = useRef<Group>(null)
  const acting = !!(feeding || spell || eggMotion)
  const reactionRef = useDragonTouch(root, enabled && !acting, family, posture, cheer, capture, onGroundTap, landmarks)
  const localEye = useMemo(() => new Vector3(), [])
  const motion = useRef(initialMotion())
  const idle = useRef(initialMotion())
  const time = useRef(0)
  const expressionStart = useRef(0)
  const enhanced = expression !== undefined
  const nextBlink = useRef(1.6)
  const nextStretch = useRef(4)
  useLayoutEffect(() => {
    time.current = 0
    nextBlink.current = 1.3 + Math.random() * 0.9
    nextStretch.current = 3.5 + Math.random() * 2
    idle.current = initialMotion()
    Object.assign(motion.current, idle.current)
    invalidate()
    if (!enabled) return
    const timer = window.setInterval(() => {
      if (!document.hidden && !capture.current) invalidate()
    }, 1000 / 30)
    return () => window.clearInterval(timer)
  }, [enabled, invalidate, capture, family, posture, enhanced])
  useLayoutEffect(() => {
    expressionStart.current = time.current
    reactionRef.current = null
  }, [expression, enabled, family, posture, reactionRef])

  useFrame(({ camera }, delta) => {
    if (!enabled || capture.current) return
    const dt = Math.min(delta, 0.067)
    time.current += dt
    const t = time.current
    const m = idle.current
    updateReaction(m, reactionRef.current, family, dt)
    const eye = travel && root.current ? root.current.worldToLocal(localEye.copy(camera.position)) : camera.position
    if (expression) updateExpression(m, expression, family, eye, t - expressionStart.current, dt, walking)
    const phase = 1.87 * t + 0.13 * Math.sin(0.82 * t)
    const fade = MathUtils.smoothstep(t, 0, 0.65)
    m.breath = (1 - Math.cos(phase)) * 0.5
    m.nod = (1 - Math.cos(phase - 0.32)) * 0.5 * fade
    m.sway = (0.78 * Math.sin(1.56 * t) + 0.22 * Math.sin(2.94 * t)) * fade
    m.lift = (1 - Math.cos(1.56 * t - 0.6)) * 0.5 * fade
    const progress = (t - nextStretch.current) / (family === 'sky' ? 2.45 : 3.2)
    const stretch = MathUtils.smoothstep(progress, 0, 0.38) * (1 - MathUtils.smoothstep(progress, 0.55, 1))
      * (1 - Math.max(m.pet, m.flap, m.cheer, Math.abs(m.curious), stance?.current.walk ?? 0))
    // Briefly part the lips as the sky dragon stretches, without feeding
    // the idle movement back into the touch response.
    m.idleSmile = family === 'sky' && (!expression || expression === 'idle') ? 0.27 * stretch : 0
    if (progress >= 1) nextStretch.current = t + 6 + Math.random() * 6
    const age = t - nextBlink.current
    m.blink = MathUtils.smoothstep(age, 0, 0.095) * (1 - MathUtils.smoothstep(age, 0.155, 0.31))
    m.blink = Math.max(m.blink, m.squint)
    if (age >= 0.31) nextBlink.current = t + 2.5 + Math.random() * 3.2
    // Sample on top of the damped idle pose. Do not feed a nod or a chew
    // back into the next frame's head rotation or expression.
    const pose = Object.assign(motion.current, m)
    if (feeding) {
      feeding.current += dt * (family === 'sky' ? 1 : 0.89)
      tasteBerry(pose, feeding.current, family)
    } else if (spell) {
      spell.current += dt
      castFlowerSpell(pose, spell.current, family)
    } else if (eggMotion) {
      if (!document.hidden) eggMotion.time.current += dt
      tendEgg(pose, eggMotion, family)
    }
    const wingStretch = acting ? 0 : stretch
    moveWing(pose.left, 1, family, pose, wingStretch, t, dt)
    moveWing(pose.right, -1, family, pose, wingStretch, t, dt)
  }, -1)

  // Share the gesture with the plate, but keep the plate out of the touch target.
  return (
    <Motion.Provider value={enabled ? motion : null}>
      <Stance.Provider value={stance}>
        {stage}
        <group ref={root}>{children}</group>
      </Stance.Provider>
    </Motion.Provider>
  )
}

export function BreathingPart({ part, children }: { part: 'chest' | 'head'; children: ReactNode }) {
  const motion = useContext(Motion)
  const ref = useRef<Group>(null)
  useFrame(() => {
    const group = ref.current!
    const { breath, nod, pitch, yaw, roll, bounce, wiggle, tilt, lean, reach } = motion?.current ?? neutral
    if (part === 'chest') {
      group.scale.set(1 + 0.013 * breath, 1 + 0.009 * breath + bounce * 0.25, 1 + 0.021 * breath)
      group.rotation.set(0.026 * lean, wiggle, 0)
    } else {
      group.position.set(reach, 0.017 * nod + bounce, 0.06 * lean)
      group.rotation.set(-0.015 * nod + pitch + 0.038 * lean, yaw, roll + tilt, 'YXZ')
    }
  })
  return <group ref={ref} name={part === 'head' ? 'neck' : part}>{children}</group>
}

// Rotate about the buried root of each ear in the mirrored head coordinates.
export function EarMotion({ family, side, children }: {
  family: DragonFamily; side: number; children: ReactNode
}) {
  const motion = useContext(Motion)
  const ref = useRef<Group>(null)
  const [x, y] = family === 'sky' ? [0.656, 0.178] : [0.77, 0.235]
  useFrame(() => {
    const { ear, droop, flutter } = motion?.current ?? neutral
    ref.current!.rotation.z = ear + 0.053 * flutter + (side > 0 ? -0.37 : 0.07) * droop
  })
  return (
    <group ref={ref} position={[x, y, 0]}>
      <group position={[-x, -y, 0]}>{children}</group>
    </group>
  )
}

// Recollect on React commits only. Changing eye size replaces the lenses,
// and switching the preview on mounts a new pair of lids.
function useMorphParts(update: (group: Group, parts: Mesh[]) => void) {
  const root = useRef<Group>(null)
  const partsRef = useRef<Mesh[]>([])
  useLayoutEffect(() => {
    const meshes: Mesh[] = []
    root.current!.traverse(node => {
      if (node instanceof Mesh && node.geometry.morphAttributes.position) {
        if (node.morphTargetInfluences?.length !== node.geometry.morphAttributes.position.length) node.updateMorphTargets()
        meshes.push(node)
      }
    })
    partsRef.current = meshes
  })
  useFrame(() => {
    if (root.current) update(root.current, partsRef.current)
  })
  return root
}

export function WingRig({ side, children }: { side: number; children: ReactNode }) {
  const motion = useContext(Motion)
  const root = useMorphParts((group, parts) => {
    const m = motion?.current ?? neutral
    const w = side > 0 ? m.left : m.right
    group.rotation.set(0, w.sweep, w.rise)
    for (const mesh of parts) {
      const weights = mesh.morphTargetInfluences!
      weights[0] = 3.2 * (w.wrist - w.rise)
      weights[1] = 3.6 * (w.tip - w.wrist) + w.flutter
      weights[2] = 2.2 * (w.bow - w.rise)
    }
  })
  return <group name="wing" ref={root}>{children}</group>
}

export function SmileRig({ children }: { children: ReactNode }) {
  const motion = useContext(Motion)
  const root = useMorphParts((_, parts) => {
    const m = motion?.current ?? neutral
    const closed = motion ? 1 - Math.max(m.happy, m.idleSmile, m.open) : 0
    for (const mesh of parts) {
      const weights = mesh.morphTargetInfluences!
      const side = mesh.parent?.scale.x === -1 ? -1 : 1
      const channels = mesh.geometry.morphAttributes.position!
      for (let i = 0; i < channels.length; i++) {
        switch (channels[i].name) {
          case 'nibble': weights[i] = m.nibble; break
          case 'cheek': weights[i] = m.cheek; break
          case 'corners': weights[i] = m.corners; break
          case 'skew': weights[i] = m.skew * side; break
          case 'pupilX': weights[i] = (m.gazeX * side - 0.05 * m.focus) * 5; break
          case 'pupilY': weights[i] = m.gazeY * 5; break
          // Bring the tongue forward first, before the fangs show.
          default: weights[i] = mesh.name === 'tongue' ? closed * closed : closed
        }
      }
    }
  })
  return <group name="smile" ref={root}>{children}</group>
}

// Local centre of the first ring in each tail sweep, before length scaling.
const tailPivots: Record<DragonFamily, Record<Posture, [number, number]>> = {
  sky: { sit: [0.346, -0.295], stand: [0.346, -0.295], biped: [0, 0], ready: [0, 0] },
  wish: { sit: [0.52, -0.35], stand: [0.52, -0.35], biped: [0.78, -0.397], ready: [0.75, -0.77] },
}

export function IdleTail({ family, posture, children }: {
  family: DragonFamily; posture: Posture; children: ReactNode
}) {
  const motion = useContext(Motion)
  const stance = useStance()
  const ref = useRef<Group>(null)
  const [y, z] = tailPivots[family][posture]
  const root = useMorphParts((group, parts) => {
    const { sway, lift, wag } = motion?.current ?? neutral
    const t = stance?.current.tail ?? (posture === 'ready' ? 1 : 0)
    if (stance) {
      const [ry, rz] = tailPivots[family].ready
      ref.current!.position.set(0, MathUtils.lerp(y, ry, t), MathUtils.lerp(z, rz, t))
      group.position.copy(ref.current!.position).multiplyScalar(-1)
      for (const mesh of parts) mesh.morphTargetInfluences![0] = t
    }
    // Keep the supporting tail low in the upright pose.
    ref.current!.rotation.y = (sway + 1.28 * wag) * (posture === 'biped' ? 0.045 : MathUtils.lerp(0.105, 0.16, t))
    ref.current!.rotation.z = lift * (posture === 'biped' ? 0 : MathUtils.lerp(0.021, 0.056, t))
    if (stance?.current.walk) {
      const { phase, walk } = stance.current
      ref.current!.rotation.y += walk * 0.128 * Math.sin(2 * Math.PI * phase - 0.74)
      ref.current!.rotation.z += walk * 0.038 * Math.sin(4 * Math.PI * phase - 1.2)
    }
  })
  return (
    <group ref={ref} position={[0, y, z]}>
      <group ref={root} position={[0, -y, -z]}>{children}</group>
    </group>
  )
}

type LidProps = {
  family: DragonFamily; size: number; color: string; surface: (x: number, y: number) => Point; enhanced?: boolean
}
const strips = 32, columns = 48
const indicesPerStrip = columns * 6

// The index buffer starts at the lower crease, runs out to the bottom rim,
// then from the top rim to the upper crease. One draw call can therefore
// advance each lid independently over the original glass.
function sculptLids({ family, size, color, surface }: LidProps, restingSmile = false) {
  const wish = family === 'wish'
  const w = size * (wish ? 0.166 : 0.131), h = size * (wish ? 0.211 : 0.14)
  const points: number[] = [], colors: number[] = []
  const indices = new Uint16Array(2 * strips * indicesPerStrip)
  const skin = new Color(color), crease = new Color('#345477')
  for (let row = 0; row <= strips; row++) {
    const t = row / strips
    for (const upper of [true, false]) {
      const tint = skin.clone().lerp(crease, MathUtils.smoothstep(t, 0.94, 1))
      for (let col = 0; col <= columns; col++) {
        const u = 1.06 * Math.sin(Math.PI * (col / columns - 0.5))
        const extent = Math.sqrt(Math.max(0, 1.06 ** 2 - u * u))
        const seam = extent * (0.04 - 0.31 * u * u)
        const v = MathUtils.lerp(upper ? extent : -extent, seam, t)
        const r2 = u * u + v * v
        const cheek = wish ? 0 : lowerLidLift(u, v, restingSmile)
        const [x, y, z] = surface((wish ? 0.442 : 0.364) + w * u, (wish ? 0.039 : -0.034) + h * (v + cheek))
        const bulge = wish ? 0.021 + 0.0744 * (1 - r2)
          : 0.006 + w * 0.55 * (Math.sqrt(1.15 - r2) - Math.sqrt(0.15))
        points.push(x, y, z + MathUtils.lerp(bulge, -0.003, MathUtils.smoothstep(r2, 1, 1.12)))
        colors.push(tint.r, tint.g, tint.b)
        if (row === strips || col === columns) continue
        const a = points.length / 3 - 1, b = a + 2 * (columns + 1)
        const strip = upper ? strips + row : strips - row - 1
        indices.set(upper ? [a, b, a + 1, a + 1, b, b + 1] : [a, a + 1, b, a + 1, b + 1, b],
          strip * indicesPerStrip + col * 6)
      }
    }
  }
  const shape = new BufferGeometry()
  shape.setAttribute('position', new Float32BufferAttribute(points, 3))
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
  shape.setIndex(new BufferAttribute(indices, 1))
  shape.computeVertexNormals()
  return shape
}

export function Eyelids(props: LidProps) {
  const motion = useContext(Motion)
  return motion ? <MovingLids {...props} motion={motion} /> : null
}

function MovingLids({ family, size, color, surface, motion, enhanced }: LidProps & { motion: RefObject<typeof neutral> }) {
  const ref = useRef<Mesh>(null)
  const shape = useMemo(() => {
    const lids = sculptLids({ family, size, color, surface })
    if (family === 'sky') withRestingTarget(lids, sculptLids({ family, size, color, surface: restingFace }, true))
    if (enhanced) prepareFace(lids, family, 'eye')
    return lids
  }, [family, size, color, surface, enhanced])
  useEffect(() => () => shape.dispose(), [shape])
  useFrame(() => {
    const { blink, lids } = motion.current
    const upper = Math.round(strips * MathUtils.lerp(0.13 * lids ** 2, 1, blink))
    const lower = Math.round(strips * MathUtils.lerp(0.41 * lids, 1, blink))
    ref.current!.visible = upper + lower > 0
    shape.setDrawRange((strips - lower) * indicesPerStrip, (upper + lower) * indicesPerStrip)
  })
  return (
    <mesh ref={ref} geometry={shape}>
      <meshStandardMaterial vertexColors roughness={0.79} />
    </mesh>
  )
}
