import { type BufferGeometry, CatmullRomCurve3, Quaternion, Vector3 } from 'three'
import { sweep, type Point } from './dragonGeometry'

export function withReadyTail(base: BufferGeometry, ready: BufferGeometry) {
  base.morphAttributes.position = [ready.getAttribute('position')]
  base.morphAttributes.normal = [ready.getAttribute('normal')]
  return base
}

// Independent Frenet frames may start on different axes. Carry each standing
// ring through the shortest rotation between tangents, so opposite vertices
// never swap sides halfway through a pose change. Both curves are local to
// their own tail socket and use the same normalized arc-length samples.
export function transitionTailSkin(stand: Point[], ready: Point[], radii: number[]) {
  const rows = 72, sides = 32
  const skin = sweep(stand, radii, rows, sides)
  const target = skin.clone()
  const positions = target.getAttribute('position')
  const from = new CatmullRomCurve3(stand.map(p => new Vector3(...p)))
  const to = new CatmullRomCurve3(ready.map(p => new Vector3(...p)))
  const turn = new Quaternion(), point = new Vector3()
  for (let row = 0; row <= rows; row++) {
    const t = row / rows
    const a = from.getPointAt(t), b = to.getPointAt(t)
    turn.setFromUnitVectors(from.getTangentAt(t), to.getTangentAt(t))
    for (let j = 0; j < sides; j++) {
      const i = row * sides + j
      point.fromBufferAttribute(positions, i).sub(a).applyQuaternion(turn).add(b)
      positions.setXYZ(i, point.x, point.y, point.z)
    }
  }
  target.computeVertexNormals()
  return withReadyTail(skin, target)
}
