import { useFrame } from '@react-three/fiber'
import { type RefObject, useEffect, useMemo, useRef } from 'react'
import {
  type BufferGeometry, Color, Float32BufferAttribute, type Group, MathUtils, type Mesh,
  type MeshBasicMaterial, type MeshStandardMaterial, Vector2,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { DragonFamily } from './dragonDesign'
import { eggDuration, knocks } from './dragonEggMotion'
import { rings, type Point } from './dragonGeometry'

const turn = Math.PI * 2
const halfHeight = 0.425

// All enamel details follow the same tapered shell, including the back.
function surface(angle: number, y: number, relief = 0): Point {
  const h = y / halfHeight - 1
  const r = 0.306 * Math.sqrt(Math.max(0, 1 - h * h)) * (1 - 0.16 * h) + relief
  return [r * Math.sin(angle), y, r * Math.cos(angle)]
}

function starOutline() {
  const corners = Array.from({ length: 10 }, (_, i) => {
    const a = i * turn / 10
    return new Vector2(-Math.sin(a), Math.cos(a)).multiplyScalar(i % 2 ? 0.54 : 1)
  })
  return corners.flatMap((p, i) => {
    const left = p.clone().lerp(corners[(i + 9) % 10], 0.18)
    const right = p.clone().lerp(corners[(i + 1) % 10], 0.18)
    const points = Array.from({ length: 5 }, (_, j) => {
      const t = j / 4
      return left.clone().lerp(p, t).lerp(p.clone().lerp(right, t), t)
    })
    points.push(p.clone().lerp(corners[(i + 1) % 10], 0.5))
    return points
  })
}

function sculptEgg() {
  const clouds: BufferGeometry[] = [], enamel: BufferGeometry[] = [], gold: BufferGeometry[] = []
  const glints: BufferGeometry[] = []
  const tint = new Color()
  function sculpt(parts: BufferGeometry[], rows: number, sides: number, point: (row: number, a: number) => Point) {
    const colors: number[] = []
    const shape = rings(rows, sides, (row, a) => {
      const p = point(row, a)
      colors.push(tint.r, tint.g, tint.b)
      return p
    })
    shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
    parts.push(shape)
  }

  const shadow = new Color('#b3c9f8'), milk = new Color('#fffaf2')
  function cushion(x: number, y: number, z: number, width: number, height: number) {
    sculpt(clouds, 14, 24, (row, a) => {
      const v = Math.PI * (row / 14 - 0.5)
      const r = width * Math.cos(v)
      tint.lerpColors(shadow, milk, 0.55 + 0.45 * Math.sin(v))
      return [x + r * Math.sin(a), y + height * Math.sin(v), z + r * Math.cos(a)]
    })
  }
  cushion(0, 0.105, 0, 0.343, 0.105)
  for (let i = 0; i < 9; i++) {
    const a = turn * i / 9
    const size = 0.13 + 0.015 * Math.cos(4 * a)
    cushion(0.25 * Math.sin(a), 0.124 - 0.013 * Math.cos(a), 0.25 * Math.cos(a), size, size * 0.76)
  }

  const lilac = new Color('#bcaff2'), sky = new Color('#8fd8fc'), frost = new Color('#e7e4ff')
  sculpt(enamel, 56, 80, (row, a) => {
    const h = Math.sin(Math.PI * (row / 56 - 0.5))
    const t = (1 + h) * 0.5
    const wash = t + 0.038 * Math.sin(3 * a + 7 * t) * (1 - h * h)
    tint.lerpColors(lilac, sky, Math.min(1, wash / 0.52))
    tint.lerp(milk, Math.max(0, (wash - 0.52) / 0.48) ** 1.4)
    tint.lerp(frost, 0.13 * (1 - h * h) * (1 + Math.sin(5 * a - 11 * t)))
    return surface(a, t * 2 * halfHeight)
  })

  // Rolled porcelain clouds with a fine gilded lip around the lower shell.
  const scallop = (a: number) => 0.182 + 0.082 * Math.sqrt(0.53 + 0.47 * Math.cos(12 * a)) + 0.015 * Math.cos(4 * a)
  sculpt(enamel, 8, 144, (row, a) => {
    const t = row / 8
    tint.lerpColors(frost, milk, t)
    return surface(a, 0.121 + (scallop(a) - 0.121) * t, 0.017 * Math.sin(Math.PI * t * 0.78) - 0.002)
  })
  sculpt(gold, 10, 144, (row, a) => {
    const v = Math.PI * (row / 10 - 0.5)
    tint.set('#ffbf52')
    return surface(a, scallop(a) + 0.009 * Math.sin(v), 0.013 * Math.cos(v) - 0.002)
  })

  const outline = starOutline()
  const bezel: [number, number, string][] = [
    [0.94, -0.004, '#cb7837'], [1, 0.009, '#e99a39'], [0.97, 0.018, '#ffbe46'],
    [0.91, 0.024, '#ffe58c'], [0.83, 0.024, '#ffe897'], [0.78, 0.019, '#df8d29'],
    [0.72, 0.025, '#ffbc38'], [0.59, 0.033, '#ffcf51'], [0, 0.042, '#ffea96'],
  ]
  for (const facing of [0, Math.PI]) {
    sculpt(gold, bezel.length - 1, outline.length, (row, a) => {
      const [scale, relief, color] = bezel[row]
      const p = outline[Math.round(a * outline.length / turn)]
      tint.set(color)
      return surface(facing + 0.426 * p.x * scale, 0.449 + 0.132 * p.y * scale, relief)
    })
    for (const side of [-1, 1]) {
      for (const [offset, height, size] of [[0.59, 0.504, 0.034], [1.06, 0.366, 0.022], [1.42, 0.63, 0.025]]) {
        sculpt(gold, 3, 20, (row, a) => {
          const r = size * (1 - row / 3)
          tint.set(row === 0 ? '#efa339' : '#ffdf74')
          return surface(facing + side * offset + r * Math.cos(a) ** 3 / 0.29,
            height + 1.4 * r * Math.sin(a) ** 3, row * 0.004)
        })
      }
      for (const [offset, height, size] of [[0.72, 0.425, 0.009], [0.41, 0.625, 0.014], [1.24, 0.545, 0.011]]) {
        sculpt(glints, 4, 12, (row, a) => {
          const v = row * Math.PI / 8
          const r = size * Math.cos(v)
          tint.set('#fff5cc')
          return surface(facing + side * offset + r * Math.cos(a) / 0.26,
            height + r * Math.sin(a), size * Math.sin(v))
        })
      }
    }
  }
  return {
    nest: mergeGeometries(clouds), shell: mergeGeometries(enamel),
    stars: mergeGeometries(gold), pearls: mergeGeometries(glints),
  }
}

const ignoreRay = () => {}
const amber = new Color('#ffb238')
const starlight = new Color('#ffdf85')

// A quick push followed by a smaller, slower recoil, with no residual offset.
function tap(age: number, duration: number) {
  if (age <= 0 || age >= duration) return 0
  const u = age / duration
  return Math.sin(turn * u) * (1 - u) ** 2
}

export function WishingEgg({ reply, family = 'sky' }: { reply?: RefObject<number>; family?: DragonFamily }) {
  const parts = useMemo(() => sculptEgg(), [])
  const egg = useRef<Group>(null)
  const glow = useRef<MeshBasicMaterial>(null)
  const stars = useRef<MeshStandardMaterial>(null)
  const ripple = useRef<Mesh<BufferGeometry, MeshBasicMaterial>>(null)
  const time = useRef(0)
  useEffect(() => () => { for (const part of Object.values(parts)) part.dispose() }, [parts])
  useFrame((_, delta) => {
    if (!egg.current || !glow.current || !stars.current) return
    time.current += Math.min(delta, 0.08)
    const t = time.current
    const beat = t % 4.8
    const s = reply?.current ?? 0
    const idle = 1 - MathUtils.smoothstep(s, 0, 0.19) + MathUtils.smoothstep(s, 3.15, eggDuration.reply)
    const nudge = Math.sin(beat * 10) * Math.exp(-((beat - 0.73) ** 2) / 0.27) * idle
    const first = tap(s - knocks[0], 0.33)
    const second = tap(s - knocks[1], 0.42)
    const stretch = -0.034 * tap(s, 0.36) + 0.032 * first + 0.047 * second
    const phase = MathUtils.clamp((s - 1.55) / 1.9, 0, 1)
    const answer = Math.sin(Math.PI * phase) ** 2
    const breeze = family === 'sky' ? answer : 0
    const wish = family === 'wish' ? answer : 0
    egg.current.scale.set(1 - stretch / 2, 1 + stretch, 1 - stretch / 2)
    egg.current.rotation.z = 0.014 * Math.sin(t * 1.7) + 0.044 * nudge
      + 0.088 * first - 0.119 * second + 0.063 * breeze * Math.sin(turn * 1.6 * phase)
    egg.current.rotation.x = 0.009 * Math.cos(t * 1.35) + 0.013 * nudge
      + 0.026 * (first + second) - 0.023 * breeze

    const flash = Math.max(0, first + 1.3 * second)
    stars.current.emissive.lerpColors(amber, starlight, wish)
    stars.current.emissiveIntensity = 0.14 + 1.3 * flash + 1.55 * wish
    glow.current.opacity = Math.min(1, 0.72 + 0.16 * Math.sin(3 * t) + 0.12 * Math.abs(nudge) + 0.29 * (flash + wish))

    // Each knock travels out of the shoulder that leans towards it.
    const ring = ripple.current
    if (ring) {
      const right = s >= knocks[1]
      const u = right ? (s - knocks[1]) / 0.4 : (s - knocks[0]) / 0.32
      ring.visible = u > 0 && u < 1
      if (ring.visible) {
        const angle = right ? 0.84 : -0.84
        const travel = 1 - (1 - u) ** 2
        ring.position.set(...surface(angle, 0.658 + 0.042 * travel, 0.016 + 0.063 * travel))
        ring.rotation.set(-0.5, angle, 0, 'YXZ')
        ring.scale.setScalar(0.022 + travel * (right ? 0.15 : 0.117))
        ring.material.opacity = MathUtils.smoothstep(u, 0, 0.1) * (1 - MathUtils.smoothstep(u, 0.28, 1))
      }
    }
  })
  return (
    <group name="wishing-egg">
      <mesh geometry={parts.nest} castShadow receiveShadow raycast={ignoreRay}>
        <meshStandardMaterial vertexColors roughness={0.78} />
      </mesh>
      <group ref={egg} position={[0, 0.17, 0]}>
        <mesh geometry={parts.shell} castShadow raycast={ignoreRay}>
          <meshPhysicalMaterial vertexColors roughness={0.32} clearcoat={0.52} clearcoatRoughness={0.21} />
        </mesh>
        <mesh geometry={parts.stars} raycast={ignoreRay}>
          <meshStandardMaterial ref={stars} vertexColors roughness={0.29} metalness={0.24} emissive="#ffb238" emissiveIntensity={0.14} />
        </mesh>
        <mesh geometry={parts.pearls} raycast={ignoreRay}>
          <meshBasicMaterial ref={glow} vertexColors transparent depthWrite={false} />
        </mesh>
        {reply && (
          <mesh ref={ripple} visible={false} raycast={ignoreRay}>
            <torusGeometry args={[1, 0.068, 6, 40]} />
            <meshBasicMaterial color="#ffe69d" transparent depthWrite={false} />
          </mesh>
        )}
      </group>
    </group>
  )
}
