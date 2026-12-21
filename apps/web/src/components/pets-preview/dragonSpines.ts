import { CatmullRomCurve3, Matrix4, Vector3 } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rings, sweep, type Point } from './dragonGeometry'
import { transitionTailSkin, withReadyTail } from './tailTransition'

// Shared with the tail sweep. The radii are equally spaced along its arc length.
export const tailPath: Point[] = [
  [0, 0.346, -0.295], [0.09, 0.246, -0.755], [0.32, 0.171, -1.02],
  [0.65, 0.12, -1.13], [0.913, 0.215, -0.995], [0.925, 0.346, -0.839],
]
export const tailRadii = [0.262, 0.237, 0.193, 0.152, 0.107, 0.081, 0.048, 0]

// Points are relative to the tail joint. Length changes therefore keep the
// root planted and change the sweep of the tip, including its dorsal spines.
const posedPaths: Record<'biped' | 'ready', Point[]> = {
  biped: [
    [0, 0, 0], [0.018, -0.215, -0.25], [0.087, -0.45, -0.5],
    [0.273, -0.523, -0.746], [0.563, -0.534, -0.855],
    [0.797, -0.479, -0.814], [0.913, -0.309, -0.653],
  ],
  ready: [
    [0, 0, 0], [0.038, -0.039, -0.369], [0.14, 0.054, -0.663],
    [0.314, 0.331, -0.833], [0.486, 0.584, -0.818],
    [0.577, 0.757, -0.657], [0.542, 0.823, -0.452],
  ],
}
export const tailSeats: Record<'biped' | 'ready', Point> = {
  biped: [0, 0.649, -0.36], ready: [0, 0.759, -0.805],
}

export function transitionSkyTail() {
  return {
    skin: transitionTailSkin(tailPath, posedPaths.ready, tailRadii),
    spines: withReadyTail(tailSpines(tailPath), tailSpines(posedPaths.ready)),
  }
}

export function posedTail(pose: keyof typeof posedPaths) {
  const points = posedPaths[pose]
  const skin = sweep(points, tailRadii, 72, 32)
  if (pose === 'biped') {
    const vertices = skin.getAttribute('position')
    const floor = -tailSeats.biped[1]
    for (let i = 0; i < vertices.count; i++) vertices.setY(i, Math.max(floor, vertices.getY(i)))
    skin.computeVertexNormals()
  }
  return { skin, spines: tailSpines(points) }
}

// A rounded teardrop with the widest cross-section at the skin and a buried
// root. Local +Y points out of the skin, -Z points along the spine.
function spine(height: number) {
  return rings(24, 28, (row, angle) => {
    const t = Math.PI * row / 24
    const u = -Math.cos(t)
    const radius = height * Math.sin(t) * (1 - 0.48 * u)
    return [
      0.5 * radius * Math.sin(angle),
      height * (0.24 + 0.76 * u),
      0.67 * radius * Math.cos(angle) - height * 0.32 * Math.max(0, u) ** 2,
    ]
  })
}

// Merge within each moving part so all seventeen spines take three draws.
type Seat = [x: number, y: number, z: number, tilt: number, height: number]
function row(seats: Seat[]) {
  return mergeGeometries(seats.map(([x, y, z, tilt, height]) =>
    spine(height).rotateX(tilt).translate(x, y, z)))
}

export function sculptSpines() {
  const crown = row([
    [0, 0.532, 0.408, 0.58, 0.154],
    [0, 0.65, 0.163, 0.21, 0.196],
    [0, 0.656, -0.11, -0.15, 0.176],
    [0, 0.539, -0.388, -0.59, 0.188],
    [0, 0.309, -0.595, -1.06, 0.189],
    [0, 0.011, -0.687, -1.53, 0.168],
    [0, -0.32, -0.633, -1.94, 0.146],
  ])
  const back = row([
    [0.053, 1.257, -0.382, -1.64, 0.128],
    [0.028, 1.049, -0.441, -1.57, 0.145],
    [0.012, 0.823, -0.477, -1.49, 0.162],
    [0.009, 0.604, -0.51, -1.34, 0.156],
  ])
  return { crown, back, tail: tailSpines(tailPath) }
}

function tailSpines(points: Point[]) {
  const path = new CatmullRomCurve3(points.map(p => new Vector3(...p)))
  return mergeGeometries([0.274, 0.406, 0.536, 0.661, 0.773, 0.86].map(t => {
    const k = t * (tailRadii.length - 1)
    const i = Math.floor(k)
    const radius = tailRadii[i] + (k - i) * (tailRadii[i + 1] - tailRadii[i])
    const tangent = path.getTangentAt(t)
    const side = tangent.clone().cross(new Vector3(0, 1, 0)).normalize()
    const up = side.clone().cross(tangent)
    const seat = path.getPointAt(t).addScaledVector(up, 0.89 * radius)
    const frame = new Matrix4().makeBasis(side, up, tangent.negate()).setPosition(seat)
    return spine(0.035 + 0.63 * radius).applyMatrix4(frame)
  }))
}
