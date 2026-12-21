import { useEffect, useMemo } from 'react'
import { Color, Float32BufferAttribute, MathUtils, Vector3, type BufferGeometry } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rings, type Point } from './dragonGeometry'

function painted(rows: number, sides: number, sample: (row: number, a: number, color: Color) => Point) {
  const colors: number[] = []
  const tint = new Color()
  const geometry = rings(rows, sides, (row, a) => {
    const p = sample(row, a, tint)
    colors.push(tint.r, tint.g, tint.b)
    return p
  })
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

function combine(parts: BufferGeometry[]) {
  const result = mergeGeometries(parts)
  for (const part of parts) part.dispose()
  return result
}

// A rounded five-point blossom. The same outline is embossed into the dish.
function blossom(size: number, depth: number, color: string, round = false) {
  const paint = new Color(color)
  return painted(12, round ? 20 : 60, (row, a, tint) => {
    const angle = Math.PI * (row / 12 - 0.5)
    const petal = round ? 1 : 0.54 + 0.46 * (0.5 + 0.5 * Math.cos(5 * a)) ** 1.65
    const r = size * petal * Math.cos(angle)
    tint.copy(paint).multiplyScalar(0.87 + 0.13 * Math.abs(Math.sin(angle)))
    return [r * Math.sin(a), r * Math.cos(a), -depth * Math.sin(angle)]
  })
}

function fruit() {
  // Sample overlapping lobes as a single skin. A soft union keeps the folds
  // between them continuous even when the berry turns right under the camera.
  const lobes: { center: Vector3; offset: number }[] = []
  function band(count: number, latitude: number, phase: number, radius: number, reach: number) {
    for (let i = 0; i < count; i++) {
      const a = phase + i * 2 * Math.PI / count
      const d = reach - radius
      const center = new Vector3(Math.cos(latitude) * Math.sin(a), Math.sin(latitude), Math.cos(latitude) * Math.cos(a))
      lobes.push({ center: center.multiplyScalar(d), offset: radius * radius - d * d })
    }
  }
  band(1, -Math.PI / 2, 0, 0.45, 1)
  band(5, -0.748, -0.51, 0.46, 0.96)
  band(7, 0.045, 0.11, 0.452, 1)
  band(5, 0.796, -0.354, 0.46, 1.018)
  band(1, Math.PI / 2, 0, 0.42, 1)

  const direction = new Vector3()
  const raspberry = new Color('#db2958'), coral = new Color('#ff5273'), peach = new Color('#ff987d')
  return painted(60, 112, (row, a, tint) => {
    const angle = Math.PI * (row / 60 - 0.5)
    const h = Math.sin(angle)
    direction.set(Math.cos(angle) * Math.sin(a), h, Math.cos(angle) * Math.cos(a))
    let r = 0.72
    for (const { center, offset } of lobes) {
      const along = direction.dot(center)
      const span = along * along + offset
      if (along < 0 || span < 0) continue
      const edge = along + Math.sqrt(span)
      const overlap = Math.max(0, 1 - Math.abs(edge - r) / 0.098)
      r = Math.max(r, edge) + 0.0245 * overlap * overlap
    }
    const crown = MathUtils.smoothstep(h, 0.06, 0.96)
    const valley = 1 - MathUtils.smoothstep(r, 0.77, 0.988)
    tint.lerpColors(raspberry, coral, MathUtils.smoothstep(h, -0.97, 0.16)).lerp(peach, 0.86 * crown)
    tint.multiplyScalar(1 - 0.29 * valley - 0.25 * MathUtils.smoothstep(h, 0.82, 1))
    const width = 0.192 * r * (1 + 0.059 * h)
    return [direction.x * width, 0.005 + 0.175 * h * r, direction.z * width]
  })
}

function leaf(yaw: number, length: number, lift: number, width: number) {
  const root = new Color('#348556'), tip = new Color('#b2eb72')
  return painted(16, 16, (row, a, tint) => {
    const t = row / 16
    const arch = Math.sin(t * Math.PI)
    const edge = Math.sin(a)
    const fold = 0.011 * (1 - Math.abs(edge)) - 0.009 * Math.cos(a)
    tint.lerpColors(root, tip, t).multiplyScalar(1 - 0.17 * Math.abs(edge))
    return [edge * width * arch ** 0.72, 0.162 + lift * t + (0.031 + fold) * arch, length * t]
  }).rotateY(yaw)
}

function sculptBerry() {
  return combine([
    fruit(),
    leaf(-1.32, 0.141, 0.043, 0.053),
    leaf(2.02, 0.128, 0.066, 0.054),
    leaf(3.64, 0.093, 0.054, 0.038),
    leaf(0.4, 0.104, 0.006, 0.047),
    blossom(0.033, 0.054, '#6aac53', true).translate(0, 0.194, 0),
    blossom(0.058, 0.016, '#fff6cf').rotateZ(0.19).rotateX(-0.54).translate(-0.014, 0.233, 0.032),
    blossom(0.021, 0.014, '#ffbd3f', true).rotateX(-0.54).translate(-0.014, 0.245, 0.052),
  ])
}

export function Cloudberry() {
  const geometry = useMemo(() => sculptBerry(), [])
  useEffect(() => () => geometry.dispose(), [geometry])
  return (
    <mesh name="cloudberry" geometry={geometry} castShadow receiveShadow>
      <meshStandardMaterial vertexColors roughness={0.38} />
    </mesh>
  )
}

// Radius, height, glaze and scallop depth, from the foot to the inner well.
const porcelain: [number, number, string, number][] = [
  [0, 0.012, '#8ab4ce', 0], [0.15, 0.012, '#8ab4ce', 0], [0.17, 0, '#78a5c7', 0],
  [0.202, 0, '#83b4d8', 0], [0.217, 0.012, '#add9f7', 0], [0.221, 0.024, '#76b0df', 0],
  [0.257, 0.029, '#63a7d9', 0.08], [0.314, 0.047, '#74bdf3', 0.38], [0.36, 0.073, '#8bd4ff', 0.75],
  [0.382, 0.093, '#aae2ff', 0.95], [0.389, 0.104, '#e4f4ff', 1], [0.39, 0.112, '#fff5df', 1],
  [0.389, 0.115, '#e1993b', 1], [0.386, 0.121, '#ffcf5d', 1], [0.382, 0.125, '#ffda80', 1],
  [0.38, 0.127, '#fff2d5', 1], [0.37, 0.133, '#fff7eb', 1], [0.356, 0.135, '#fffafd', 1],
  [0.341, 0.13, '#fff9ed', 0.98], [0.329, 0.119, '#f1f5fc', 0.92], [0.312, 0.101, '#dcebf9', 0.73],
  [0.287, 0.085, '#e5f1ff', 0.42], [0.245, 0.073, '#f9f7ee', 0.14], [0.193, 0.067, '#fff9f1', 0],
  [0.125, 0.067, '#f6f3ef', 0], [0, 0.067, '#e0e3ee', 0],
]

function sculptDish() {
  const palette = porcelain.map(([, , color]) => new Color(color))
  const bowl = painted(porcelain.length - 1, 140, (row, a, tint) => {
    const [radius, y, , depth] = porcelain[row]
    const seam = depth * (0.5 - 0.5 * Math.cos(10 * a)) ** 1.4
    const r = radius - 0.037 * seam
    tint.copy(palette[row]).multiplyScalar(1 - 0.07 * seam)
    return [r * Math.sin(a), y - 0.008 * seam, r * Math.cos(a)]
  })
  const dish = combine([
    bowl,
    blossom(0.054, 0.016, '#ec9636').rotateX(0.58).translate(0, 0.081, 0.372),
    blossom(0.043, 0.012, '#ffe07a').rotateX(0.58).translate(0, 0.074, 0.383),
  ])
  const rgba: number[] = []
  const shadow = rings(4, 48, (row, a) => {
    const r = [0.444, 0.376, 0.287, 0.205, 0][row]
    rgba.push(0.052, 0.14, 0.15, [0, 0.06, 0.23, 0.44, 0.44][row])
    return [r * Math.sin(a), 0.004, r * Math.cos(a)]
  })
  shadow.setAttribute('color', new Float32BufferAttribute(rgba, 4))
  return { dish, shadow }
}

export function BerryDish() {
  const { dish, shadow } = useMemo(() => sculptDish(), [])
  useEffect(() => () => {
    dish.dispose()
    shadow.dispose()
  }, [dish, shadow])
  return (
    <group name="berry-dish">
      <mesh geometry={shadow} raycast={() => {}}>
        <meshBasicMaterial vertexColors transparent depthWrite={false} />
      </mesh>
      <mesh geometry={dish} castShadow receiveShadow>
        <meshStandardMaterial vertexColors roughness={0.58} />
      </mesh>
    </group>
  )
}
