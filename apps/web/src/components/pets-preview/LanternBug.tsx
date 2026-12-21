import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending, type BufferGeometry, Color, Float32BufferAttribute, MathUtils,
  type Mesh, type MeshStandardMaterial, SphereGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rings, sweep, type Point } from './dragonGeometry'

const coats = [
  { shell: '#ffb52e', trim: '#d56825', stem: '#955030', wing: '#89dbee', glow: '#ffb338' },
  { shell: '#ff879c', trim: '#dc4e70', stem: '#904358', wing: '#c0b9ff', glow: '#ff9960' },
  { shell: '#49d6b7', trim: '#159e99', stem: '#2a646c', wing: '#8ecbff', glow: '#ffce54' },
]

function painted(rows: number, sides: number, sample: (t: number, a: number, tint: Color) => Point) {
  const colors: number[] = []
  const tint = new Color()
  const geometry = rings(rows, sides, (row, a) => {
    const point = sample(row / rows, a, tint)
    colors.push(tint.r, tint.g, tint.b)
    return point
  })
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

function combine(parts: BufferGeometry[]) {
  const merged = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return merged
}

function wingPair(color: string) {
  const rim = new Color(color), pearl = new Color('#fffdf1')
  const parts: BufferGeometry[] = []
  for (const side of [-1, 1]) {
    for (const upper of [true, false]) {
      const dx = upper ? 0.222 : 0.179
      const dy = upper ? 0.18 : -0.084
      const length = Math.hypot(dx, dy)
      parts.push(painted(20, 24, (t, a, tint) => {
        const u = 0.5 - 0.5 * Math.cos(t * Math.PI)
        const arch = Math.sin(t * Math.PI)
        const edge = side * Math.sin(a)
        const width = (upper ? 0.092 : 0.062) * arch * (0.48 + 0.69 * u)
        const vein = Math.exp(-((edge - 0.16 * arch) ** 2) * 55)
        const wash = 0.26 + 0.54 * u + 0.18 * vein - 0.23 * edge ** 6
        tint.lerpColors(rim, pearl, wash).multiplyScalar(0.78 + 0.22 * u)
        return [
          side * (0.101 + dx * u + dy / length * width * edge),
          (upper ? -0.031 : -0.057) + dy * u - dx / length * width * edge + 0.014 * arch,
          -0.042 - 0.027 * u + (0.026 + 0.004 * vein) * arch * Math.cos(a),
        ]
      }))
    }
  }
  // Both pairs share one morph, pivoted at the shoulders. Mesh normals bend
  // with the tips so that the soft highlight travels across each wing.
  const folded = combine(parts.map((part, i) => {
    const side = i < 2 ? -1 : 1
    return part.clone().translate(-side * 0.101, 0.042, 0.042)
      .rotateZ(0.22 * side).rotateY(0.83 * side).translate(side * 0.101, -0.042, -0.042)
  }))
  const wings = combine(parts)
  wings.morphAttributes.position = [folded.getAttribute('position')]
  wings.morphAttributes.normal = [folded.getAttribute('normal')]
  folded.dispose()
  return wings
}

function sculptBug(index: number) {
  const coat = coats[index] ?? coats[0]
  const clay: BufferGeometry[] = [], light: BufferGeometry[] = []
  function solid(part: BufferGeometry, color: string, luminous = false) {
    const tint = new Color(color)
    const colors = new Float32Array(part.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    part.deleteAttribute('uv')
    part.setAttribute('color', new Float32BufferAttribute(colors, 3))
    const group = luminous ? light : clay
    group.push(part)
  }
  function bead(color: string, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, lit = false) {
    const tiny = w < 0.018
    solid(new SphereGeometry(1, tiny ? 10 : 16, tiny ? 6 : 10).scale(w, h, d).rotateZ(roll).translate(x, y, z), color, lit)
  }

  const trim = new Color(coat.trim), shell = new Color(coat.shell)
  const cream = new Color('#fff0cb'), blush = new Color('#ff8c82')
  clay.push(painted(22, 36, (t, a, tint) => {
    const h = -Math.cos(Math.PI * t), r = Math.sin(Math.PI * t)
    tint.lerpColors(trim, shell, MathUtils.smoothstep(h, -0.93, 0.48))
    return [0.164 * r * Math.sin(a), 0.065 + 0.134 * h, 0.012 + 0.135 * r * Math.cos(a)]
  }))
  clay.push(painted(26, 48, (t, a, tint) => {
    const h = -Math.cos(Math.PI * t), r = Math.sin(Math.PI * t)
    const x = 0.145 * (1 - 0.066 * h) * r * Math.sin(a)
    const y = 0.05 + 0.111 * h - 0.012 * Math.max(h, 0) * Math.exp(-((x / 0.035) ** 2))
    const cheek = Math.exp(-(((Math.abs(x) - 0.102) / 0.032) ** 2 + ((y - 0.024) / 0.019) ** 2))
    tint.lerpColors(cream, blush, 0.92 * cheek).multiplyScalar(0.95 + 0.055 * h)
    return [x, y, 0.08 + 0.094 * r * Math.cos(a)]
  }))
  const ink = new Color('#201935'), iris = new Color('#537ba2')
  for (const side of [-1, 1]) {
    const x = side * 0.059
    const eye = painted(16, 20, (t, a, tint) => {
      const h = -Math.cos(Math.PI * t), r = Math.sin(Math.PI * t)
      tint.lerpColors(ink, iris, MathUtils.smoothstep(-h, 0.16, 0.98))
      return [0.027 * r * Math.sin(a), 0.035 * h, 0.017 * r * Math.cos(a)]
    })
    clay.push(eye.rotateY(side * 0.25).translate(x, 0.059, 0.166))
    bead('#ffffff', x - 0.007, 0.071, 0.181 + side * 0.002, 0.0095, 0.01, 0.005, 0, true)
    bead('#ebfaff', x + 0.008, 0.052, 0.182 - side * 0.002, 0.004, 0.004, 0.003, 0, true)

    const tip = 0.273 + 0.004 * side * (index - 1)
    solid(sweep([[side * 0.058, 0.176, 0], [side * 0.068, 0.225, 0.003],
      [side * 0.088, 0.256, 0.01], [side * 0.116, tip, 0.018]],
    [0.012, 0.009, 0.008, 0.008], 14, 8), coat.stem)
    bead(coat.trim, side * 0.116, tip, 0.018, 0.029, 0.029, 0.029)
    bead('#ffdf86', side * 0.116, tip + 0.004, 0.024, 0.026, 0.026, 0.026, 0, true)
    bead(coat.shell, side * 0.106, -0.111, 0.049, 0.032, 0.054, 0.032, -side * 0.42)
    bead(coat.trim, side * 0.061, -0.237, 0.026, 0.031, 0.036, 0.034, side * 0.38)
  }
  solid(sweep([[-0.023, 0.032, 0.171], [-0.014, 0.022, 0.171], [0, 0.018, 0.171],
    [0.014, 0.023, 0.171], [0.024, 0.034, 0.171]], [0.0025, 0.0045, 0.005, 0.0045, 0.0025], 16, 8), '#713849')
  bead(coat.trim, 0, -0.056, 0, 0.115, 0.045, 0.109)
  bead('#ffca62', 0, -0.075, 0.106, 0.023, 0.022, 0.014)

  const honey = new Color(coat.glow), core = new Color('#fffbd3')
  light.push(painted(32, 36, (t, a, tint) => {
    const h = -Math.cos(Math.PI * t)
    const seam = Math.exp(-(((h + 0.41) / 0.055) ** 2)) + Math.exp(-(((h - 0.34) / 0.055) ** 2))
    const r = Math.sin(Math.PI * t) * (1 + 0.1 * h - 0.032 * seam)
    tint.lerpColors(honey, core, Math.min(1, r ** 3) * (1 - 0.43 * seam))
    return [0.123 * r * Math.sin(a), -0.15 + 0.124 * h, 0.107 * r * Math.cos(a)]
  }))

  const rgba: number[] = []
  const halo = rings(6, 32, (row, a) => {
    const r = 1 - row / 6
    rgba.push(1, 0.64, 0.16, 0.31 * (1 - r ** 2) ** 2)
    return [0.237 * r * Math.sin(a), -0.15 - 0.21 * r * Math.cos(a), -0.135]
  })
  halo.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  return { body: combine(clay), lamp: combine(light), wings: wingPair(coat.wing), halo }
}

export function LanternBug({ index }: { index: number }) {
  const { body, lamp, wings, halo } = useMemo(() => sculptBug(index), [index])
  const flutter = useRef<Mesh>(null)
  const glow = useRef<MeshStandardMaterial>(null)
  useEffect(() => () => {
    body.dispose()
    lamp.dispose()
    wings.dispose()
    halo.dispose()
  }, [body, lamp, wings, halo])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    const phase = t * (19 + index * 1.3) + index * 2.4 + 0.56 * Math.sin(3 * t)
    const morph = flutter.current?.morphTargetInfluences
    if (morph) morph[0] = 0.5 + 0.5 * Math.sin(phase)
    if (glow.current) glow.current.emissiveIntensity = 0.47 + 0.13 * Math.sin(t * 3.8 + index * 2.1)
  })
  return (
    <group name={`lantern-bug-${index}`}>
      <mesh geometry={body}>
        <meshStandardMaterial vertexColors roughness={0.62} />
      </mesh>
      <mesh ref={flutter} args={[wings]}>
        <meshStandardMaterial vertexColors roughness={0.41} />
      </mesh>
      <mesh geometry={lamp}>
        <meshStandardMaterial ref={glow} vertexColors roughness={0.34} emissive="#ffbc5e" emissiveIntensity={0.47} />
      </mesh>
      <mesh geometry={halo} raycast={() => {}}>
        <meshBasicMaterial transparent vertexColors depthWrite={false} blending={AdditiveBlending} />
      </mesh>
    </group>
  )
}
