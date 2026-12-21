import { MathUtils, type BufferGeometry } from 'three'
import type { DragonFamily } from './dragonDesign'

// Applied once to a newly sculpted limb, before joint blending and binding.
// Leave Y untouched so the skin weights and the contact plane stay fixed.
export function roundLimb(shape: BufferGeometry, start: number, peak: number, end: number, depth: number) {
  const p = shape.getAttribute('position')
  const n = shape.getAttribute('normal')
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    if (y <= start || y >= end) continue
    const amount = depth * MathUtils.smoothstep(y, start, peak) * (1 - MathUtils.smoothstep(y, peak, end))
    p.setX(i, p.getX(i) + n.getX(i) * amount)
    p.setZ(i, p.getZ(i) + n.getZ(i) * amount)
  }
  shape.computeVertexNormals()
}

export function roundSeatedArm(shape: BufferGeometry, family: DragonFamily) {
  if (family === 'wish') roundLimb(shape, 0.35, 0.625, 1.04, 0.014)
  else roundLimb(shape, 0.22, 0.54, 1.025, 0.013)
}
