import { useEffect, useMemo } from 'react'
import { MathUtils, type BufferGeometry } from 'three'

// All coordinates are in the seated body's local space, before mirroring.
const shapes = {
  wish: { center: 0.67, chest: 1.32, depth: 0.657, width: 0.72, spread: 8 / 18 },
  sky: { center: 0.56, chest: 1.16, depth: 0.555, width: 0.55, spread: 5 / 12 },
}
type Family = keyof typeof shapes

function reshape(source: BufferGeometry, family: Family, amount: number, arm = false) {
  const shape = source.clone()
  const p = shape.getAttribute('position')
  const { center, chest, depth, width, spread } = shapes[family]
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const rise = MathUtils.smoothstep(y, 0.045, center)
    const taper = 1 - MathUtils.smoothstep(y, center, chest)
    if (arm) {
      // Curve the elbow around the flank without moving the shoulder or toes.
      const bend = amount * MathUtils.smoothstep(y, 0.29, center) * taper
      p.setXYZ(i, x + 0.205 * bend, y, z + 0.32 * bend)
      continue
    }
    // Apply the same deformation to skin and bib to preserve their seams.
    const fullness = amount * rise * taper
    const flank = MathUtils.smoothstep(z, -0.29, -0.025)
    const front = MathUtils.smoothstep(z, 0, depth * 0.61) * (1 - 0.52 * (x / width) ** 2)
    const settle = 0.11 * fullness * (1 - rise) * front
    p.setXYZ(i, x * (1 + fullness * spread * flank), y - settle, z + depth * fullness * front)
  }
  shape.computeVertexNormals()
  shape.computeBoundingSphere()
  return shape
}

// The heavy head, wings and tail stay mounted while dragging the dial.
export function useSeatedBelly(family: Family, percent: number, body: BufferGeometry,
  bib: BufferGeometry, arm: BufferGeometry) {
  const shapes = useMemo(() => {
    if (percent === 100) return null
    const amount = (percent - 100) / 100
    return {
      body: reshape(body, family, amount),
      bib: reshape(bib, family, amount),
      arm: reshape(arm, family, amount, true),
    }
  }, [family, percent, body, bib, arm])
  useEffect(() => () => {
    if (shapes) for (const shape of Object.values(shapes)) shape.dispose()
  }, [shapes])
  return shapes ?? { body, bib, arm }
}
