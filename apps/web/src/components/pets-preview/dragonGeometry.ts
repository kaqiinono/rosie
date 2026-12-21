import { BufferGeometry, CatmullRomCurve3, ExtrudeGeometry, Float32BufferAttribute, Shape, Vector3 } from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

export type Point = [number, number, number]

// One closed ring per row. Share vertices across the seam so the lighting stays continuous.
export function rings(rows: number, sides: number, point: (row: number, angle: number) => Point) {
  const vertices: number[] = []
  const indices: number[] = []
  for (let row = 0; row <= rows; row++) {
    for (let i = 0; i < sides; i++) {
      vertices.push(...point(row, i * 2 * Math.PI / sides))
      if (row === rows) continue
      const a = row * sides + i
      const b = row * sides + (i + 1) % sides
      indices.push(a, b, a + sides, b, b + sides, a + sides)
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  return geometry
}

// Sweep a changing radius along an arc-length parameterized spine.
export function sweep(points: Point[], radii: number[], rows = 32, sides = 16, roundedTip = false) {
  const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)))
  const { normals, binormals, tangents } = path.computeFrenetFrames(rows, false)
  const centers = path.getSpacedPoints(rows)
  const cap = roundedTip ? 8 : 0
  return rings(rows + cap, sides, (row, angle) => {
    const ring = Math.min(row, rows)
    const t = ring / rows * (radii.length - 1)
    const i = Math.min(Math.floor(t), radii.length - 2)
    let radius = radii[i] + (radii[i + 1] - radii[i]) * (t - i)
    const point = centers[ring].clone()
    if (roundedTip && i === radii.length - 2) {
      // Ease into a hemisphere with a level tangent at the last path ring.
      const u = t - i
      const latitude = (row - ring) / cap * Math.PI / 2
      const width = radii[i] * (1 - 0.18 * u * (2 - u))
      point.addScaledVector(tangents[ring], width * Math.sin(latitude))
      radius = width * Math.cos(latitude)
    }
    point.addScaledVector(normals[ring], radius * Math.cos(angle))
      .addScaledVector(binormals[ring], radius * Math.sin(angle))
    return [point.x, point.y, point.z]
  })
}

// The chin, cheeks and short muzzle are one continuous surface. Facial features
// sample this same surface so they hug the head even at an oblique angle.
const headHeight = 0.845
const headWidth = (h: number) => 1 - 0.115 * h
function headZ(x: number, h: number, z: number, refined = false) {
  const snout = 0.21 * Math.exp(-((x / 0.46) ** 2 + ((h + 0.34) / 0.29) ** 2))
  const base = 0.835 * z + Math.max(0, z) ** 2 * snout
  if (!refined || z <= 0) return base
  // Raise the bridge and form two small nostril wells without changing the skull.
  const nose = Math.exp(-((x / 0.255) ** 2 + ((h + 0.28) / 0.154) ** 2))
  const r2 = ((Math.abs(x) - 0.117) / 0.036) ** 2 + ((h * headHeight + 0.208) / 0.029) ** 2
  return base + z ** 2 * (0.084 * nose + 0.025 * Math.exp(-0.4 * r2) - 0.047 * Math.exp(-1.45 * r2))
}

export function headGeometry(refined = false, resolution = 1) {
  const rows = (refined ? 132 : 72) * resolution
  return rings(rows, (refined ? 192 : 112) * resolution, (row, a) => {
    const latitude = Math.PI * (row / rows - 0.5)
    // Concentrate samples at the muzzle, preserving the original outer contour.
    const h = Math.sin(refined ? latitude - 0.38 * Math.sin(2 * latitude) : latitude)
    const angle = refined ? a - 0.7 * Math.sin(a) : a
    const radius = refined ? Math.sqrt(1 - h * h) : Math.cos(latitude)
    const x = headWidth(h) * radius * Math.sin(angle)
    return [x, headHeight * h, headZ(x, h, radius * Math.cos(angle), refined)]
  })
}

export function onFace(x: number, y: number, offset = 0, refined = false): Point {
  const h = y / headHeight
  const z = Math.sqrt(Math.max(0, 1 - h * h - (x / headWidth(h)) ** 2))
  return [x, y, headZ(x, h, z, refined) + offset]
}

// A shallow curved inlay for the eye, iris or blush. Outer ring to centre.
export function inlay(cx: number, cy: number, width: number, height: number,
  depth: (x: number, y: number, r: number) => number, refined = false) {
  return rings(12, 48, (row, a) => {
    const r = 1 - row / 12
    const x = cx + width * Math.cos(a) * r
    const y = cy + height * Math.sin(a) * r
    return onFace(x, y, depth(x, y, r), refined)
  })
}

export function bodyGeometry() {
  return rings(40, 64, (row, a) => {
    const latitude = Math.PI * (row / 40 - 0.5)
    const h = Math.sin(latitude)
    const radius = Math.cos(latitude) * (1 - 0.28 * h)
    return [0.695 * radius * Math.sin(a), 0.86 * (1 + h), 0.654 * radius * Math.cos(a) - 0.075]
  })
}

function roundedShape(shape: Shape, depth: number, bevel: number) {
  const geometry = new ExtrudeGeometry(shape, {
    depth, curveSegments: 14, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 5,
  })
  return geometry.translate(0, 0, -depth / 2)
}

export function wingGeometry(polished = false) {
  const shape = new Shape()
  shape.moveTo(0, 0)
  if (polished) {
    // Roll through each scallop rather than meeting at a sharp corner.
    shape.bezierCurveTo(0.12, 0.41, 0.58, 0.76, 1.005, 0.789)
    shape.bezierCurveTo(1.047, 0.792, 1.053, 0.774, 1.03, 0.73)
    shape.bezierCurveTo(0.953, 0.58, 0.927, 0.41, 1.031, 0.226)
    shape.bezierCurveTo(1.052, 0.189, 1.046, 0.172, 1.015, 0.169)
    shape.bezierCurveTo(0.906, 0.16, 0.79, 0.15, 0.718, -0.032)
    shape.bezierCurveTo(0.701, -0.075, 0.684, -0.079, 0.651, -0.06)
    shape.bezierCurveTo(0.56, -0.008, 0.48, -0.018, 0.397, -0.117)
    shape.bezierCurveTo(0.38, -0.137, 0.365, -0.144, 0.337, -0.124)
    shape.quadraticCurveTo(0.208, -0.03, 0, 0)
    const shell = roundedShape(shape, 0.034, 0.037)
    // Shared bevel vertices keep the edge normals smooth during wing bends.
    shell.deleteAttribute('normal')
    shell.deleteAttribute('uv')
    const wing = mergeVertices(shell, 1e-5)
    wing.computeVertexNormals()
    return wing
  }
  shape.bezierCurveTo(0.12, 0.41, 0.58, 0.76, 1.02, 0.79)
  shape.bezierCurveTo(1.12, 0.79, 0.82, 0.57, 1.04, 0.21)
  shape.bezierCurveTo(1.09, 0.11, 0.85, 0.27, 0.71, -0.05)
  shape.bezierCurveTo(0.67, -0.13, 0.55, 0.12, 0.37, -0.14)
  shape.quadraticCurveTo(0.23, -0.03, 0, 0)
  return roundedShape(shape, 0.045, 0.035)
}

export function heartGeometry() {
  const shape = new Shape()
  shape.moveTo(0, 0)
  shape.bezierCurveTo(0.04, 0.06, 0.25, 0.19, 0.18, 0.31)
  shape.bezierCurveTo(0.13, 0.39, 0.04, 0.34, 0, 0.29)
  shape.bezierCurveTo(-0.04, 0.34, -0.13, 0.39, -0.18, 0.31)
  shape.bezierCurveTo(-0.25, 0.19, -0.04, 0.06, 0, 0)
  return roundedShape(shape, 0.035, 0.028)
}

function starOutline() {
  const shape = new Shape()
  shape.moveTo(0, 1)
  shape.quadraticCurveTo(0.15, 0.2, 0.82, 0)
  shape.quadraticCurveTo(0.15, -0.2, 0, -1)
  shape.quadraticCurveTo(-0.15, -0.2, -0.82, 0)
  shape.quadraticCurveTo(-0.15, 0.2, 0, 1)
  return shape
}

export function starGeometry() {
  return roundedShape(starOutline(), 0.1, 0.075)
}

export function cutStar() {
  const rim = starOutline().getPoints(4)
  const faces: number[] = []
  for (let i = 1; i < rim.length; i++) {
    const a = rim[i - 1], b = rim[i]
    faces.push(0, 0, 0.54, b.x, b.y, 0.16, a.x, a.y, 0.16)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(faces, 3))
  geometry.computeVertexNormals()
  return geometry
}
