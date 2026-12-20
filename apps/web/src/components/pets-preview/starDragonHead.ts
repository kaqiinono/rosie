import { CatmullRomCurve3, Color, Float32BufferAttribute, MathUtils, Vector3, type BufferGeometry } from 'three'
import { headGeometry, onFace, type Point } from './dragonGeometry'

// One half of the original closed smile. Its projection is shared by the
// V1 stroke and the shallow groove in the V1.1 cheek surface.
export function smilePath(face: (x: number, y: number) => Point) {
  return [face(0, -0.366), face(0.09, -0.398), face(0.166, -0.385), face(0.221, -0.343)]
}

const smile = new CatmullRomCurve3(smilePath(onFace).map(p => new Vector3(...p))).getPoints(72)

function relief(x: number, y: number) {
  const side = Math.abs(x)
  const cheek = Math.exp(-(((side - 0.565) / 0.236) ** 2 + ((y + 0.235) / 0.166) ** 2))
  const chin = Math.exp(-((x / 0.337) ** 2 + ((y + 0.534) / 0.154) ** 2))
  const bridge = Math.exp(-((x / 0.225) ** 2 + ((y + 0.07) / 0.192) ** 2))
  let lift = 0.052 * cheek + 0.127 * chin + 0.041 * bridge
  if (side < 0.37 && y < -0.2 && y > -0.55) {
    let d2 = Infinity
    for (const p of smile) d2 = Math.min(d2, (side - p.x) ** 2 + (y - p.y) ** 2)
    // A soft lip around a recessed seam, with no opening or separate jaw.
    lift += 0.019 * Math.exp(-d2 / 0.0042) - 0.037 * Math.exp(-d2 / 0.00072)
  }
  return lift
}

export function wishFace(x: number, y: number, offset = 0): Point {
  const p = onFace(x, y, 0, true)
  p[2] += relief(x, y) * MathUtils.smoothstep(p[2], 0, 0.42) + offset
  return p
}

export function wishHead(polished = false) {
  const head = headGeometry(true, 2)
  const positions = head.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const z = positions.getZ(i)
    if (z <= 0) continue
    const x = positions.getX(i), y = positions.getY(i)
    let lift = relief(x, y)
    if (polished && Math.abs(x) < 0.22 && y > -0.32 && y < -0.08) {
      const mask = MathUtils.smoothstep(y, -0.32, -0.25) * (1 - MathUtils.smoothstep(y, -0.16, -0.08))
        * (1 - MathUtils.smoothstep(Math.abs(x), 0.16, 0.22))
      const tip = Math.exp(-((x / 0.138) ** 2 + ((y + 0.214) / 0.087) ** 2))
      const r2 = ((Math.abs(x) - 0.117) / 0.036) ** 2 + ((y + 0.208) / 0.029) ** 2
      lift += mask * (0.016 * tip + 0.017 * Math.exp(-1.45 * r2) - 0.01 * Math.exp(-0.4 * r2))
    }
    positions.setZ(i, z + lift * MathUtils.smoothstep(z, 0, 0.42))
  }
  head.computeVertexNormals()
  return head
}

// Preserve every original X/Y coordinate, including the glints and the two
// tapered corners. Only the depth and the thickness of the inlay change.
export function seatOnFace(shape: BufferGeometry, thickness = 1, offset = 0) {
  const positions = shape.getAttribute('position')
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i)
    const depth = positions.getZ(i) - onFace(x, y)[2]
    positions.setZ(i, wishFace(x, y)[2] + thickness * depth + offset)
  }
  shape.computeVertexNormals()
  return shape
}

// Move the sculpt, nostril inlays and smile groove together in depth only.
// The mask stays inside the eye seats, even with the largest eye setting.
export function softenWishMuzzle(...shapes: BufferGeometry[]) {
  for (const shape of shapes) {
    const positions = shape.getAttribute('position')
    for (let i = 0; i < positions.count; i++) {
      const x = Math.abs(positions.getX(i)), d = -positions.getY(i), z = positions.getZ(i)
      if (z <= 0 || d <= 0.1 || d >= 0.8 || x >= 0.42) continue
      const jaw = MathUtils.smoothstep(d, 0.215, 0.44)
      const mask = MathUtils.smoothstep(d, 0.1, 0.21) * (1 - MathUtils.smoothstep(d, 0.62, 0.8))
        * (1 - MathUtils.smoothstep(x, 0.175, 0.28 + 0.14 * jaw))
      const nose = Math.exp(-(((d - 0.248) / 0.128) ** 2))
      const chin = Math.exp(-(((d - 0.526) / 0.137) ** 2))
      const sides = Math.exp(-(((x - 0.208) / 0.102) ** 2))
      const center = Math.exp(-((x / 0.165) ** 2))
      positions.setZ(i, z + mask * (nose * (0.014 * sides - 0.03 * center)
        + chin * (0.012 * sides - 0.019 * center)))
    }
    shape.computeVertexNormals()
  }
}

// Press the pale blue lining into V1's swept ear, leaving its outline intact.
export function cupEar(shape: BufferGeometry, outer: string, inner: string) {
  const positions = shape.getAttribute('position')
  const normals = shape.getAttribute('normal')
  const base = new Color(outer), lining = new Color(inner)
  const tint = new Color()
  const colors: number[] = []
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i) - 1.027, y = positions.getY(i) - 0.415
    const u = (0.697 * x - 0.717 * y) / 0.126
    const v = (0.717 * x + 0.697 * y) / 0.236
    const r2 = u * u + v * v
    const front = MathUtils.smoothstep(normals.getZ(i), 0.08, 0.67)
    const dip = 0.092 * Math.exp(-1.6 * r2) - 0.013 * Math.exp(-(((r2 - 1) / 0.48) ** 2))
    positions.setZ(i, positions.getZ(i) - front * dip)
    tint.copy(base).lerp(lining, front * (1 - MathUtils.smoothstep(r2, 0.63, 1.16)))
    colors.push(tint.r, tint.g, tint.b)
  }
  shape.setAttribute('color', new Float32BufferAttribute(colors, 3))
  shape.computeVertexNormals()
  return shape
}
