import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import {
  Bone, CubicBezierCurve3, Float32BufferAttribute, type Group, MathUtils, type Object3D,
  Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3,
} from 'three'
import { detail, footprints, type DragonFamily, type StandingPose } from './dragonDesign'
import { rings } from './dragonGeometry'
import { loft } from './dragonGeometryV2'
import { roundLimb } from './dragonLimbShape'
import { Fondant } from './DragonFinish'
import { useExpressionMotion } from './DragonIdle'
import { pawIds, useStance, type PawId, type StanceFrame } from './DragonStance'
import { PawMotion } from './PawMotion'

type Stance = { family: DragonFamily; posture: StandingPose }

const trunks = {
  sky: { height: 0.985, length: 1.21, extended: 1.39, depth: 0.98 },
  wish: { height: 1.065, length: 1.07, extended: 1.23, depth: 0.89 },
}

function poseTrunk(trunk: Object3D, family: DragonFamily, body = 0, dip = 0, shift = 0) {
  const { height, length, extended, depth } = trunks[family]
  trunk.position.set(shift, height - 0.065 * body + dip, MathUtils.lerp(-0.115, -0.09, body))
  trunk.rotation.x = MathUtils.lerp(1.105, 1.33, body)
  trunk.scale.set(1, MathUtils.lerp(length, extended, body), depth)
}

// In the seated sculpt the spine runs up +Y and the belly faces +Z.
// Pitch the whole trunk (including bib and dorsal ridge) towards +Z.
export function StandingTorso({ family, posture, children }: Stance & { children: ReactNode }) {
  const stance = useStance()
  const trunk = useRef<Group>(null)
  const wish = family === 'wish'
  const ready = !stance && posture === 'ready'
  useFrame(() => {
    if (!stance || !trunk.current) return
    const { body, dip, shift } = stance.current
    poseTrunk(trunk.current, family, body, dip, shift)
  })
  if (posture === 'biped') return (
    <group name="trunk" position={wish ? [0, 0.35, -0.095] : [0, 0.315, -0.085]}>{children}</group>
  )
  const { height, length, extended, depth } = trunks[family]
  return (
    <group ref={trunk} key={stance ? 'moving' : undefined} name="trunk"
      position={ready ? [0, height - 0.065, -0.09] : [0, height, -0.115]}
      rotation-x={ready ? 1.33 : 1.105}
      scale={[1, ready ? extended : length, depth]}>
      <group position-y={wish ? -0.8 : -0.705}>{children}</group>
    </group>
  )
}

// A single skin from the flat sole to the shoulder/hip. The elbow bends
// back, the knee forward. All sections are relative to the paw on the plate.
function legSkin(rear: boolean, size: number, polished: boolean) {
  const skin = loft([
    [0, 0, 0.015, 0, 0],
    [0.002, 0, 0.015, 0.138, 0.166],
    [0.033, 0, 0.017, 0.197, 0.216],
    [0.105, 0, 0.012, 0.215, 0.244],
    [0.178, 0, -0.009, 0.199, 0.212],
    [0.255, 0, -0.045, 0.164, 0.155],
    [0.326, 0, rear ? -0.074 : -0.061, 0.157, 0.152],
    [0.448, 0, rear ? 0.023 : -0.114, rear ? 0.19 : 0.164, rear ? 0.212 : 0.165],
    [0.608, 0, rear ? 0.122 : -0.164, rear ? 0.253 : 0.185, rear ? 0.263 : 0.193],
    [0.824, 0, rear ? 0.065 : -0.122, rear ? 0.262 : 0.203, rear ? 0.278 : 0.218],
    [rear ? 1.013 : 1.065, 0, rear ? 0.032 : -0.084, rear ? 0.194 : 0.189, 0.204],
    [rear ? 1.124 : 1.252, 0, rear ? 0.027 : -0.091, 0, 0],
  ])
  if (polished) {
    if (rear) roundLimb(skin, 0.326, 0.67, 1.013, 0.016)
    else roundLimb(skin, 0.225, 0.48, 1.04, 0.013)
  }
  skin.scale(size, 1, size)
  const vertices = skin.getAttribute('position')
  const indices: number[] = [], weights: number[] = []
  for (let i = 0; i < vertices.count; i++) {
    const y = vertices.getY(i)
    const upper = MathUtils.smoothstep(y, 0.46, 0.74)
    const lower = MathUtils.smoothstep(y, 0.232, 0.414)
    const ankle = MathUtils.smoothstep(y, 0.118, 0.226)
    indices.push(0, 1, 2, 3)
    weights.push(upper, lower - upper, ankle - lower, 1 - ankle)
  }
  skin.setAttribute('skinIndex', new Uint16BufferAttribute(indices, 4))
  skin.setAttribute('skinWeight', new Float32BufferAttribute(weights, 4))
  return skin
}

// Solve the two segments in the sagittal plane after binding. The ankle
// remains fixed and counter-rotates to keep the whole sole on the plate.
function bendLeg([root, joint, ankle]: Bone[], rear: boolean, y: number, z: number, planted = false, walk = 0) {
  const upper = joint.position.length(), lower = ankle.position.length()
  const ankleY = root.position.y + joint.position.y + ankle.position.y
  const ankleZ = root.position.z + joint.position.z + ankle.position.z
  let dy = y - ankleY, dz = z - ankleZ
  let d = Math.hypot(dy, dz)
  // Ease into extension during a stride. Leave a little bend in the knee
  // and absorb excess reach at the shoulder or hip, never at the sole.
  const reach = (upper + lower) * (1 - 0.009 * walk)
  const ease = 0.08 * reach * walk
  if (planted && d > reach - ease) {
    const limit = ease > 0 ? reach - ease * Math.exp((reach - ease - d) / ease) : reach
    const ratio = limit / d
    dy *= ratio
    dz *= ratio
    y = ankleY + dy
    z = ankleZ + dz
    d = limit
  }
  const along = (lower ** 2 + d ** 2 - upper ** 2) / (2 * d)
  const across = Math.sqrt(Math.max(0, lower ** 2 - along ** 2)) * (rear ? 1 : -1)
  const kneeY = ankleY + (dy * along - dz * across) / d
  const kneeZ = ankleZ + (dz * along + dy * across) / d
  const upperTurn = Math.atan2(z - kneeZ, y - kneeY) - Math.atan2(-joint.position.z, -joint.position.y)
  const lowerTurn = Math.atan2(kneeZ - ankleZ, kneeY - ankleY) - Math.atan2(-ankle.position.z, -ankle.position.y)
  root.position.set(0, y, z)
  root.rotation.x = upperTurn
  joint.rotation.x = lowerTurn - upperTurn
  ankle.rotation.x = -lowerTurn
}

const legSize = (wish: boolean, rear: boolean) => (wish ? 1.08 : 1) * (rear ? 1.06 : 1)
const legRoots = {
  hip: { y: 0.91, z: 0.05, sky: [0.835, -0.52], wish: [0.851, -0.56] },
  shoulder: { y: 1.04, z: -0.082, sky: [0.893, 0.508], wish: [0.916, 0.54] },
} as const

// Always solve from the standing skeleton. The foot is the origin of the leg
// mesh, so an advancing paw can lift without lifting its shoulder with it.
function poseLeg(leg: SkinnedMesh, family: DragonFamily, id: PawId, frame?: StanceFrame) {
  const { stand, ready } = footprints[family]
  const rear = id === 'hindLeft' || id === 'hindRight'
  const side = id === 'hindLeft' || id === 'frontLeft' ? 1 : -1
  const wish = family === 'wish'
  const startX = rear ? stand.rearX : stand.frontX
  const startZ = rear ? stand.rearZ : stand.frontZ
  const origin = rear ? legRoots.hip : legRoots.shoulder
  const size = legSize(wish, rear)
  const rootY = origin.y, rootZ = origin.z * size
  const bones = leg.skeleton.bones
  const [root, joint, ankle, paw] = bones
  root.position.set(0, rootY, rootZ)
  joint.position.x = ankle.position.x = 0
  if (!frame) {
    leg.position.set(side * startX, 0, startZ)
    root.rotation.x = joint.rotation.x = ankle.rotation.x = paw.rotation.x = 0
    return
  }
  const { body, dip, shift, feet } = frame
  const { x, y, z, pitch } = feet[id]
  leg.position.set(x, y, z)
  // Roll the toes around the paw joint only while there is clearance for
  // both ends of the sole. Pitch already includes the walk blend.
  paw.rotation.x = pitch * MathUtils.smoothstep(y, 0, 0.033 * size)
  const [endY, endZ] = origin[family]
  const height = MathUtils.lerp(rootY, endY, body) + dip - y
  const depth = MathUtils.lerp(startZ + rootZ, endZ, body) - z
  bendLeg(bones, rear, height, depth, true, frame.walk)

  // The weight shift moves the upper joint and half the knee. Its lateral
  // offsets cancel at the ankle, keeping the support paw planted.
  const dx = shift + side * MathUtils.lerp(startX, rear ? ready.rearX : ready.frontX, body) - x
  root.position.x = dx
  joint.position.x = ankle.position.x = -0.5 * dx
}

// Recompute joint seams in one canonical pose, even midway through a step.
export function resetStandingBindPose(group: Group, family: DragonFamily) {
  const trunk = group.getObjectByName('trunk')
  if (trunk) poseTrunk(trunk, family)
  const chest = trunk?.getObjectByName('chest')
  if (chest) {
    chest.scale.setScalar(1)
    chest.rotation.set(0, 0, 0)
  }
  for (const id of pawIds) {
    const leg = group.getObjectByName(id)
    if (leg instanceof SkinnedMesh) poseLeg(leg, family, id)
  }
}

// Sweep circular sections normal to the arm so the bent elbow keeps its depth.
function sculptArm(wish: boolean, fullness: number, polished: boolean) {
  const size = wish ? 1.15 : 1
  const reach = (fullness - 112) * 0.004
  const point = (x: number, y: number, z: number) => wish
    ? new Vector3(x * 1.24, y * 1.03, z * 1.2)
    : new Vector3(x, y, z)
  const palm = point(0.326, 0.646, 0.608 + reach)
  const path = new CubicBezierCurve3(
    palm,
    point(0.467, 0.762, 0.526 + reach),
    point(0.536, 0.91, 0.289 + reach * 0.28),
    point(0.409, 1.064, 0.157),
  )
  const steps = 36, cap = 10
  const centers = path.getSpacedPoints(steps)
  const { normals, binormals, tangents } = path.computeFrenetFrames(steps, false)
  const shades: number[] = []
  const skin = rings(steps + 2 * cap, 48, (row, angle) => {
    const i = MathUtils.clamp(row - cap, 0, steps)
    const t = i / steps
    // Round palm, a shallow wrist crease, then a fuller shoulder.
    const forearm = polished ? 0.011 * MathUtils.smoothstep(t, 0.08, 0.39) * (1 - MathUtils.smoothstep(t, 0.39, 0.82)) : 0
    const radius = size * (0.159 + forearm - 0.018 * MathUtils.smoothstep(t, 0, 0.22)
      + 0.027 * MathUtils.smoothstep(t, 0.22, 0.54)
      + 0.014 * MathUtils.smoothstep(t, 0.64, 1))
    const latitude = (row - cap - i) / cap * Math.PI / 2
    const out = normals[i].clone().multiplyScalar(Math.cos(angle))
      .addScaledVector(binormals[i], Math.sin(angle))
      .multiplyScalar(Math.cos(latitude)).addScaledVector(tangents[i], Math.sin(latitude))
    // Soft contact shading on the inner arc, from the belly to the armpit.
    const inward = -out.x * centers[i].x - out.z * centers[i].z
    const shade = MathUtils.smoothstep(inward, 0.02, 0.48 * size) * (0.14 + 0.12 * t)
      * (1 - MathUtils.smoothstep(t, 0.45, 0.92))
    shades.push(1 - shade, 1 - shade * 0.88, 1 - shade * 0.65)
    const p = centers[i].clone().addScaledVector(out, radius)
    return [p.x, p.y, p.z]
  })
  skin.setAttribute('color', new Float32BufferAttribute(shades, 3))
  return { skin, palm, size }
}

export function LittleArms({ family, fullness, color, enhanced, polished = false }: {
  family: DragonFamily; fullness: number; color: string; enhanced: boolean; polished?: boolean
}) {
  const wish = family === 'wish'
  const { skin, palm, size } = useMemo(() => sculptArm(wish, fullness, polished), [wish, fullness, polished])
  useEffect(() => () => skin.dispose(), [skin])
  return (
    <group>
      {[-1, 1].map(side => (
        <group key={side} scale-x={side}>
          <PawMotion family={family} arm={skin} side={enhanced ? side : 0} biped material={<Fondant part="body" color={color} />}>
            <group position={palm} scale={size} rotation={[0, -0.14, 0.15]}>
              {[-1, 0, 1].map(i => (
                <mesh key={i} position={[i * 0.094, -0.098 + i * i * 0.014, 0.104 - i * i * 0.026]}
                  rotation={[-0.52, 0, i * 0.18]} scale={[0.056, 0.074, 0.062]} castShadow receiveShadow>
                  <sphereGeometry args={[1, 32, 24]} />
                  <Fondant part="body" color={wish ? detail.cream : color} />
                </mesh>
              ))}
            </group>
          </PawMotion>
        </group>
      ))}
    </group>
  )
}

type LegProps = Stance & { color: string; rear: boolean; side: number; polished: boolean }

function Leg({ family, posture, color, rear, side, polished }: LegProps) {
  const motion = useExpressionMotion()
  const stance = useStance()
  const id: PawId = rear ? (side > 0 ? 'hindLeft' : 'hindRight') : (side > 0 ? 'frontLeft' : 'frontRight')
  const rest = useRef({ elbow: 0, wrist: 0 })
  const feet = footprints[family][posture]
  const fore = !rear && 'frontX' in feet
  const x = fore ? feet.frontX : feet.rearX
  const stagger = 'stagger' in feet ? side * feet.stagger : 0
  const z = fore ? feet.frontZ - stagger : feet.rearZ + stagger * 0.45
  const wish = family === 'wish'
  const size = legSize(wish, rear)
  const origin = rear ? legRoots.hip : legRoots.shoulder
  const skin = useMemo(() => legSkin(rear, size, polished), [rear, size, polished])
  const mesh = useRef<SkinnedMesh>(null)
  useEffect(() => () => skin.dispose(), [skin])
  useLayoutEffect(() => {
    const leg = mesh.current!
    leg.updateWorldMatrix(true, true)
    const joints: Bone[] = []
    leg.traverse(node => { if (node instanceof Bone) joints.push(node) })
    const root = joints[0].position.clone()
    const skeleton = new Skeleton(joints)
    leg.bind(skeleton)
    if (posture === 'ready') {
      const [height, depth] = origin[family]
      bendLeg(joints, rear, height, depth - z)
    }
    if (posture === 'biped') bendLeg(joints, true, wish ? 0.89 : 0.862, -0.115 - z)
    rest.current = { elbow: joints[1].rotation.x, wrist: joints[2].rotation.x }
    leg.updateWorldMatrix(true, true)
    leg.computeBoundingSphere()
    return () => {
      joints[0].position.copy(root)
      for (const bone of joints) bone.rotation.x = 0
      skeleton.dispose()
    }
  }, [skin, family, origin, wish, posture, rear, z])

  // Add the gesture after solving the stance, always relative to its resting
  // angles. Counter-rotate the wrist so the whole paw lifts with the toes.
  useFrame(() => {
    if (stance) {
      const frame = stance.current
      poseLeg(mesh.current!, family, id, frame)
      if (id === 'frontLeft') {
        const [, elbow, wrist] = mesh.current!.skeleton.bones
        const bend = (motion?.current.paw ?? 0) * frame.gesture * MathUtils.lerp(0.52, 0.32, frame.body)
        elbow.rotation.x -= bend
        wrist.rotation.x += 0.5 * bend
      }
      return
    }
    if (!fore || side < 0) return
    const [, elbow, wrist] = mesh.current!.skeleton.bones
    const bend = (motion?.current.paw ?? 0) * (posture === 'ready' ? 0.32 : 0.52)
    elbow.rotation.x = rest.current.elbow - bend
    wrist.rotation.x = rest.current.wrist + 0.5 * bend
  })

  const rootY = origin.y, rootZ = origin.z * size
  const bendZ = (rear ? 0.122 : -0.164) * size
  const ankleZ = (rear ? -0.074 : -0.061) * size
  return (
    <skinnedMesh ref={mesh} name={id} geometry={skin} castShadow receiveShadow
      position={[side * x, 0, z]}>
      <Fondant part="body" color={color} />
      <bone name={id + (rear ? 'Hip' : 'Shoulder')} position={[0, rootY, rootZ]}>
        <bone name={id + (rear ? 'Knee' : 'Elbow')} position={[0, 0.608 - rootY, bendZ - rootZ]}>
          <bone name={id + (rear ? 'Hock' : 'Wrist')} position={[0, -0.282, ankleZ - bendZ]}>
            <bone name={id + 'Paw'} position={[0, -0.19, -ankleZ]}>
              {[-1, 0, 1].map(i => (
                <mesh key={i} position={[i * 0.115 * size, -0.057, (0.224 - i * i * 0.036) * size]}
                  scale={wish ? [0.058, 0.055, 0.075] : [0.069, 0.071, 0.068]} castShadow receiveShadow>
                  <sphereGeometry args={[1, 24, 16]} />
                  <Fondant part="body" color={wish ? detail.cream : color} />
                </mesh>
              ))}
            </bone>
          </bone>
        </bone>
      </bone>
    </skinnedMesh>
  )
}

export function StandingLegs({ family, posture: requested, color, polished = false }: Stance & { color: string; polished?: boolean }) {
  const stance = useStance()
  const posture = stance ? 'stand' : requested
  return (
    <>
      {[-1, 1].map(side => (
        <group key={family + (stance ? 'moving' : posture) + side}>
          {posture !== 'biped' && <Leg family={family} posture={posture} color={color} side={side} rear={false} polished={polished} />}
          <Leg family={family} posture={posture} color={color} side={side} rear polished={polished} />
        </group>
      ))}
    </>
  )
}
