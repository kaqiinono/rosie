import { type BufferGeometry, CubicBezierCurve3, CurvePath, Float32BufferAttribute, MathUtils, Vector3 } from 'three'
import type { DragonFamily } from './dragonDesign'
import type { resting } from './useDragonTouch'
import { rings, type Point } from './dragonGeometry'

function arc(...points: [Point, Point, Point, Point]) {
  const [a, b, c, d] = points.map(p => new Vector3(...p))
  return new CubicBezierCurve3(a, b, c, d)
}

// Local +Z faces the viewer. The knuckle rolls forward before the tip
// falls away. These same curves are the seams of the membrane below.
const wrist: Point = [0.55, 0.455, 0.078]
const shoulder = arc([-0.115, 0.105, 0.065], [0.21, 0.093, 0.008], [0.37, 0.282, 0.038], wrist)
const inner = arc(wrist, [0.733, 0.347, 0.108], [0.867, 0.085, 0.087], [0.918, -0.163, 0.021])
const outer = arc(wrist, [0.884, 0.415, 0.141], [1.177, 0.161, 0.115], [1.307, -0.081, 0.024])
const leading = arc(wrist, [0.83, 0.667, 0.14], [1.415, 0.487, 0.117], [1.677, 0.155, -0.012])

// Sweep to the very last membrane vertex, then roll a small hemispherical
// cap past it. This keeps the hem enclosed even at the thinnest tip.
function bone(curves: CubicBezierCurve3[], radii: number[]) {
  const path = new CurvePath<Vector3>()
  for (const curve of curves) path.add(curve)
  const rows = 8 * (radii.length - 1)
  const cap = 8
  const frames = path.computeFrenetFrames(rows, false)
  const centers = path.getSpacedPoints(rows)
  return rings(rows + cap, 32, (row, a) => {
    const i = Math.min(row, rows)
    const j = Math.min(Math.floor(i / 8), radii.length - 2)
    const end = (row - i) / cap * Math.PI / 2
    const width = radii[j] + (radii[j + 1] - radii[j]) * (i / 8 - j)
    const r = width * Math.cos(end)
    const p = centers[i].clone()
      .addScaledVector(frames.tangents[i], width * Math.sin(end))
      .addScaledVector(frames.normals[i], r * Math.cos(a))
      .addScaledVector(frames.binormals[i], r * Math.sin(a))
    return [p.x, p.y, p.z]
  })
}

const root = new Vector3(-0.115, -0.15, 0.065)
const panels = [
  { left: null, right: inner, lift: 0.127, bow: 0.068 },
  { left: inner, right: outer, lift: 0.089, bow: 0.042 },
  { left: outer, right: leading, lift: 0.107, bow: 0.048 },
]
const steps = 36
const sides = 64

function membrane(polished: boolean) {
  const uv: number[] = []
  // Each closed section runs down the front and back up the reverse,
  // rounding the trailing hem without a flat extruded side wall.
  const mesh = rings(panels.length * steps, sides, (row, angle) => {
    const panel = Math.min(panels.length - 1, Math.floor(row / steps))
    const u = row / steps - panel
    // Sample the rolled rim more closely without adding rows to the membrane.
    const section = polished ? angle - 0.24 * Math.sin(2 * angle) : angle
    const v = (1 - Math.cos(section)) / 2
    const { left, right, lift, bow } = panels[panel]
    const point = left ? left.getPoint(v) : shoulder.v0.clone().lerp(root, v)
    point.lerp(right.getPoint(v), u)
    if (!left) {
      // Interpolate along the curved shoulder, fading towards the lower hem.
      const chord = shoulder.v0.clone().lerp(shoulder.v3, u)
      point.addScaledVector(shoulder.getPoint(u).sub(chord), 1 - v)
    }
    const bay = 4 * u * (1 - u)
    const scallop = polished ? bay * (1 - (1 - bay) ** 4) : bay
    point.y += lift * scallop * v ** 3
    point.z -= bow * bay * v * (2.6 - 1.9 * v)
    const span = Math.max(0, point.x / leading.v3.x)
    const halfThickness = 0.023 - 0.011 * span
    // Keep the translucent centre thin, but carry its thickness closer to
    // the hem so the profile rounds over before the two surfaces meet.
    const sin = Math.sin(section)
    point.z += halfThickness * (polished ? sin / Math.sqrt(0.21 + 0.79 * sin * sin) : sin)
    // Local distance from the ribs and wrist for contact shading and backlight.
    uv.push(bay, v)
    return [point.x, point.y, point.z]
  })
  mesh.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  return mesh
}

export function relaxedWings(polished = false) {
  const rib = (curve: CubicBezierCurve3) =>
    bone([curve], polished
      ? [0.047, 0.043, 0.039, 0.035, 0.032, 0.029, 0.026, 0.023, 0.022]
      : [0.047, 0.042, 0.037, 0.033, 0.03, 0.026, 0.022, 0.018, 0.014])
  return {
    wing: membrane(polished),
    leadingEdge: bone([shoulder, leading], polished
      ? [0.104, 0.095, 0.084, 0.076, 0.075, 0.068, 0.06, 0.052, 0.044, 0.037, 0.031, 0.027, 0.026]
      : [0.104, 0.093, 0.078, 0.069, 0.072, 0.064, 0.055, 0.048, 0.041, 0.034, 0.027, 0.021, 0.015]),
    innerRib: rib(inner),
    outerRib: rib(outer),
  }
}

// Precompute two bends and a trailing membrane bow. All the spars and the
// membrane use the same local pivots. Only the weights change during playback.
export function prepareWing(shape: BufferGeometry, family: DragonFamily, membrane = false) {
  const sky = family === 'sky'
  const uv = shape.getAttribute('uv')
  const poses = [0, 1, 2].map(channel => {
    const target = shape.clone()
    const p = target.getAttribute('position')
    const pivotX = sky ? (channel === 0 ? wrist[0] : 1.16) : (channel === 0 ? 0.4 : 0.76)
    const pivotY = sky ? (channel === 0 ? wrist[1] : 0.43) : (channel === 0 ? 0.37 : 0.62)
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
      if (channel === 2) {
        // The blue membrane's UVs measure distance from the ribs. The
        // shorter wish wing follows its continuous curved trailing edge.
        const bow = sky && membrane ? uv.getX(i) * Math.sin(Math.PI * uv.getY(i))
          : sky ? 0 : MathUtils.smoothstep(x, 0.1, 0.95) * (1 - MathUtils.smoothstep(y, 0, 0.65))
        p.setZ(i, z + 0.052 * bow)
        continue
      }
      const zone = sky ? 0.26 : 0.18
      const weight = MathUtils.smoothstep(x, pivotX - zone, pivotX + zone)
      const angle = weight * (channel === 0 ? 0.2 : 0.26)
      const sin = Math.sin(angle), cos = Math.cos(angle)
      const dx = x - pivotX, dy = y - pivotY
      p.setXYZ(i, pivotX + dx * cos - dy * sin, pivotY + dx * sin + dy * cos,
        z - weight * dx * (channel === 0 ? 0.07 : 0.14))
    }
    target.computeVertexNormals()
    return target
  })
  shape.morphAttributes.position = poses.map(pose => pose.getAttribute('position'))
  shape.morphAttributes.normal = poses.map(pose => pose.getAttribute('normal'))
}

export function relaxedPose() {
  return { rise: 0, sweep: 0, wrist: 0, tip: 0, bow: 0, flutter: 0 }
}

// Keep the two sides on one clock, with a different response time at each
// joint. Store the lag in the preview clock so export can freeze it too.
export function moveWing(wing: ReturnType<typeof relaxedPose>, side: number, family: DragonFamily,
  m: typeof resting & { breath: number; flutter: number }, stretch: number, t: number, dt: number) {
  const sky = family === 'sky'
  const energy = sky ? 1 : 0.79
  const curious = Math.max(0, side * m.curious)
  const flap = Math.max(m.flap, m.flutter)
  const lift = 0.074 * m.breath + 0.24 * stretch + 0.18 * curious - 0.13 * m.pet
    + 0.38 * flap + 0.1 * m.cheer
  const fold = MathUtils.smoothstep(t, 0, 1.4) * (1 - 0.45 * m.breath)
  wing.rise = energy * (lift - 0.054 * fold)
  wing.sweep = energy * (0.17 * fold + 0.11 * m.pet - 0.25 * stretch - 0.19 * flap - 0.11 * m.cheer)
  wing.wrist = MathUtils.damp(wing.wrist, wing.rise, 12 * energy, dt)
  wing.tip = MathUtils.damp(wing.tip, wing.wrist, 9 * energy, dt)
  wing.bow = MathUtils.damp(wing.bow, wing.tip, 8 * energy, dt)
  wing.flutter = m.pet * 0.13 * Math.sin(t * 15 * energy + side * 0.35)
}
