import { useEffect, useMemo } from 'react'
import { Color, ExtrudeGeometry, Float32BufferAttribute, Shape, type BufferGeometry } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { rings, type Point } from './dragonGeometry'

// Radius, height, colour and gathering at each seam. The padded well is
// level at 0.11, with a low front lip and a higher roll behind the egg.
const profile: [number, number, string, number][] = [
  [0, 0.022, '#7188bc', 0], [0.304, 0.016, '#7188bc', 0], [0.33, 0, '#839bd0', 0],
  [0.373, 0, '#91a7da', 0], [0.389, 0.014, '#bbceff', 0], [0.395, 0.025, '#7793d3', 0],
  [0.433, 0.036, '#8faaf1', 0.1], [0.462, 0.059, '#6c95dc', 0.19],
  [0.48, 0.089, '#729fe9', 0.37], [0.484, 0.117, '#8dc7f7', 0.59],
  [0.478, 0.138, '#b0dfff', 0.81], [0.468, 0.154, '#ddf1ff', 0.96],
  [0.451, 0.168, '#fff9ec', 1], [0.43, 0.173, '#fffaf4', 1],
  [0.409, 0.166, '#f3f1ff', 0.88], [0.394, 0.15, '#d8dbff', 0.63],
  [0.377, 0.128, '#bbc5ef', 0.24], [0.348, 0.114, '#a2b8e8', 0.06],
  [0.31, 0.11, '#acbfef', 0], [0.26, 0.11, '#c8d4ff', 0], [0, 0.11, '#ececff', 0],
]

function painted(rows: number, sides: number, sample: (row: number, a: number, tint: Color) => Point) {
  const tint = new Color()
  const colors: number[] = []
  const geometry = rings(rows, sides, (row, a) => {
    const point = sample(row, a, tint)
    colors.push(tint.r, tint.g, tint.b)
    return point
  })
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

function rim(radius: number, y: number, a: number, gathering: number, tint: Color): Point {
  const seam = (0.5 - 0.5 * Math.cos(14 * a)) ** 2.1 * gathering
  const r = radius - 0.023 * seam
  tint.multiplyScalar(1 - 0.16 * seam)
  return [1.096 * r * Math.sin(a), y + 0.031 * (1 - Math.cos(a)) * gathering - 0.022 * seam, r * Math.cos(a)]
}

function crescent() {
  const moon = new Shape()
  moon.moveTo(0.035, 0.075)
  moon.bezierCurveTo(-0.013, 0.099, -0.083, 0.061, -0.083, 0)
  moon.bezierCurveTo(-0.083, -0.061, -0.013, -0.099, 0.035, -0.075)
  moon.quadraticCurveTo(0.045, -0.069, 0.032, -0.065)
  moon.bezierCurveTo(-0.045, -0.054, -0.045, 0.054, 0.032, 0.065)
  moon.quadraticCurveTo(0.045, 0.069, 0.035, 0.075)
  const relief = new ExtrudeGeometry(moon, {
    depth: 0.026, bevelSize: 0.007, bevelThickness: 0.008, bevelSegments: 4, curveSegments: 12,
  })
  relief.deleteAttribute('normal')
  relief.deleteAttribute('uv')
  const shape = mergeVertices(relief, 0.00001)
  relief.dispose()
  shape.computeVertexNormals()
  const position = shape.getAttribute('position')
  const colors = new Float32Array(position.count * 3)
  const amber = new Color('#d27b2d'), honey = new Color('#ffdd77'), tint = new Color()
  for (let i = 0; i < position.count; i++) {
    tint.lerpColors(amber, honey, (position.getZ(i) + 0.008) / 0.042).toArray(colors, i * 3)
  }
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return shape.rotateZ(0.53).rotateX(-0.12).translate(-0.006, 0.12, 0.464)
}

function combine(parts: BufferGeometry[]) {
  const result = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return result
}

function sculptCradle() {
  const cloud: BufferGeometry[] = [], gold: BufferGeometry[] = []
  const palette = profile.map(([, , color]) => new Color(color))
  cloud.push(painted(profile.length - 1, 168, (row, a, tint) => {
    const [radius, height, , gathering] = profile[row]
    return rim(radius, height, a, gathering, tint.copy(palette[row]))
  }))
  gold.push(painted(10, 168, (row, a, tint) => {
    const v = Math.PI * (row / 10 * 2 - 0.5)
    return rim(0.462 + 0.008 * Math.cos(v), 0.06 + 0.008 * Math.sin(v), a, 0.19, tint.set('#ffcd6f'))
  }))

  const lilac = new Color('#b6baf2'), milk = new Color('#fff9e9')
  function puff(x: number, y: number, z: number, radius: number) {
    cloud.push(painted(10, 16, (row, a, tint) => {
      const v = Math.PI * (row / 10 - 0.5)
      const r = radius * Math.cos(v)
      tint.lerpColors(lilac, milk, 0.62 + 0.38 * Math.sin(v))
      return [x + r * Math.sin(a), y + radius * 0.86 * Math.sin(v), z + r * Math.cos(a)]
    }))
  }
  for (let i = -3; i <= 3; i++) {
    const a = 0.345 * i
    puff(0.436 * Math.sin(a), 0.199 + 0.013 * Math.cos(3 * a), -0.395 * Math.cos(a), i % 2 ? 0.079 : 0.092)
  }

  // Three overlapping, swept feathers on each side. Mirror the section as
  // well as the path so that both wings keep outward-facing normals.
  for (const side of [-1, 1]) {
    for (const [dx, dy, dz, width] of [[0.172, 0.193, -0.131, 0.056], [0.173, 0.102, -0.069, 0.047], [0.144, 0.035, -0.012, 0.039]]) {
      const length = Math.hypot(dx, dy)
      cloud.push(painted(16, 16, (row, a, tint) => {
        const t = 0.5 - 0.5 * Math.cos(row * Math.PI / 16)
        const arch = Math.sin(row * Math.PI / 16)
        const r = width * arch * (0.64 + 0.57 * t)
        const edge = side * Math.sin(a)
        tint.lerpColors(lilac, milk, 0.26 + 0.74 * t).multiplyScalar(1 - 0.13 * edge ** 4)
        return [
          side * (0.389 + dx * t + 0.021 * arch + dy / length * r * edge),
          0.125 + dy * t - dx / length * r * edge,
          0.315 + dz * t + 0.87 * r * Math.cos(a),
        ]
      }))
    }
    puff(side * 0.39, 0.129, 0.334, 0.054)
    puff(side * 0.344, 0.107, 0.366, 0.031)
    puff(side * 0.419, 0.105, 0.301, 0.032)
  }

  const caramel = new Color('#dc8434'), lemon = new Color('#ffe891')
  function star(size: number, points: number) {
    return painted(12, points * 12, (row, a, tint) => {
      const v = Math.PI * (row / 12 - 0.5)
      const r = size * Math.cos(v) * (0.53 + 0.47 * (0.5 + 0.5 * Math.cos(points * a)) ** 1.7)
      tint.lerpColors(caramel, lemon, 0.5 + 0.5 * Math.sin(v))
      return [-r * Math.sin(a), r * Math.cos(a), size * 0.47 * Math.sin(v)]
    })
  }
  gold.push(crescent(), star(0.053, 5).rotateZ(-0.15).translate(0.044, 0.152, 0.478))
  for (const side of [-1, 1]) {
    gold.push(star(0.038, 4).rotateY(0.397 * side).translate(0.222 * side, 0.109, 0.435))
    puff(0.158 * side, 0.104, 0.454, 0.014)
    puff(0.271 * side, 0.103, 0.413, 0.012)
  }

  const rgba: number[] = []
  const shade = rings(4, 64, (row, a) => {
    const r = [0.578, 0.51, 0.438, 0.357, 0][row]
    rgba.push(0.054, 0.115, 0.21, [0, 0.08, 0.26, 0.45, 0.45][row])
    return [1.1 * r * Math.sin(a), 0.004, r * Math.cos(a)]
  })
  shade.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  return { cushion: combine(cloud), trim: combine(gold), shade }
}

const ignoreRay = () => {}

export function CloudCradle() {
  const parts = useMemo(() => sculptCradle(), [])
  useEffect(() => () => { for (const part of Object.values(parts)) part.dispose() }, [parts])
  return (
    <group name="cloud-cradle">
      <mesh geometry={parts.shade} raycast={ignoreRay}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} />
      </mesh>
      <mesh geometry={parts.cushion} raycast={ignoreRay} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.76} />
      </mesh>
      <mesh geometry={parts.trim} raycast={ignoreRay}>
        <meshStandardMaterial vertexColors roughness={0.31} metalness={0.24} emissive="#ffb744" emissiveIntensity={0.12} />
      </mesh>
    </group>
  )
}
