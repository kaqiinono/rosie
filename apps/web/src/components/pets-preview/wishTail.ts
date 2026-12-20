import { CatmullRomCurve3, Vector3 } from 'three'
import { sweep, type Point } from './dragonGeometry'
import { transitionTailSkin } from './tailTransition'

const standPath: Point[] = [
  [0, 0.52, -0.35], [0.174, 0.362, -0.846], [0.634, 0.204, -1.134],
  [1.11, 0.151, -1.05], [1.382, 0.26, -0.73], [1.444, 0.49, -0.47],
]

// The root stays on the centreline. Stretching X carries the heart and
// the three cloud tufts along the same arc as the tail itself.
const paths: Record<'biped' | 'ready', Point[]> = {
  biped: [
    [0, 0.78, -0.397], [0.115, 0.48, -0.79], [0.34, 0.238, -1.07],
    [0.67, 0.174, -1.23], [1.1, 0.197, -1.07], [1.328, 0.349, -0.77], [1.4, 0.56, -0.635],
  ],
  ready: [
    [0, 0.75, -0.77], [0.13, 0.7, -1.22], [0.446, 0.789, -1.53],
    [0.787, 1.06, -1.57], [0.95, 1.36, -1.36], [0.962, 1.52, -1.13],
  ],
}
const radii = [0.38, 0.332, 0.257, 0.199, 0.151, 0.123, 0.075]

export function wishStandTail() {
  return sweep(standPath, radii, 60, 24)
}

export function transitionWishTail() {
  return { skin: transitionTailSkin(standPath, paths.ready, radii), ...tailDetails(paths.ready) }
}

export function sculptWishTail(posture: keyof typeof paths) {
  const points = paths[posture]
  const skin = sweep(points, radii, 72, 32)
  if (posture === 'biped') {
    const vertices = skin.getAttribute('position')
    for (let i = 0; i < vertices.count; i++) vertices.setY(i, Math.max(0, vertices.getY(i)))
    skin.computeVertexNormals()
  }
  return { skin, ...tailDetails(points) }
}

function tailDetails(points: Point[]) {
  const curve = new CatmullRomCurve3(points.map(p => new Vector3(...p)))
  const tufts = [0.315, 0.478, 0.618].map(t => {
    const u = t * (radii.length - 1)
    const i = Math.floor(u)
    const radius = radii[i] + (u - i) * (radii[i + 1] - radii[i])
    const tangent = curve.getTangentAt(t)
    const normal = new Vector3(0, 1, 0).addScaledVector(tangent, -tangent.y).normalize()
    return curve.getPointAt(t).addScaledVector(normal, 0.87 * radius).toArray() as Point
  })
  const heart = curve.getPointAt(1).addScaledVector(curve.getTangentAt(1), -0.045)
  return { tufts, heart: heart.toArray() as Point }
}
