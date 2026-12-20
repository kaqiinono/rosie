import { BufferGeometry, MathUtils } from 'three'
import type { DragonFamily } from './dragonDesign'

// Position and normal targets are absolute in Three. Add the displacement
// to the base mesh, sampling the same landmarks on the resting sculpt for
// both sides of the lip seam, the glass lenses and the blinking lids.
export function prepareFace(shape: BufferGeometry, family: DragonFamily, part: 'head' | 'mouth' | 'eye', nibble = false) {
  const sky = family === 'sky'
  const base = shape.getAttribute('position')
  const rest = shape.morphAttributes.position?.[0] ?? base
  const targets = shape.morphAttributes.position ??= []
  const normals = shape.morphAttributes.normal ??= []
  const cheekX = sky ? 0.456 : 0.572
  const cheekY = sky ? -0.205 : -0.227
  const cornerX = sky ? 0.214 : 0.221
  const cornerY = sky ? -0.296 : -0.343
  const channels = ['cheek', 'corners', 'skew']
  if (nibble && !sky && part !== 'eye') channels.push('nibble')
  for (const channel of channels) {
    if (channel === 'corners' && part === 'eye') continue
    const position = base.clone()
    position.name = channel
    for (let i = 0; i < base.count; i++) {
      const x = rest.getX(i), y = rest.getY(i), z = rest.getZ(i)
      const side = Math.sign(x), u = Math.abs(x)
      if (channel === 'nibble') {
        // Move the smile inlay with the chin, keeping the original closed
        // seam. Taper before the nostrils, eye seats and sides of the skull.
        if (z < 0.28 || y > -0.24 || u > 0.67) continue
        const jaw = MathUtils.smoothstep(-y, 0.24, 0.49) * (1 - MathUtils.smoothstep(-y, 0.62, 0.84))
          * (1 - MathUtils.smoothstep(u, 0.19, 0.56)) * MathUtils.smoothstep(z, 0.28, 0.55)
        const puff = Math.exp(-(((u - 0.383) / 0.126) ** 2 + ((y + 0.408) / 0.112) ** 2))
        position.setXYZ(i, x + side * 0.012 * puff, y - 0.041 * jaw, z + 0.021 * puff - 0.012 * jaw)
        continue
      }
      if (z < 0.16 || y > 0.07 || y < -0.61 || u > 0.88) continue
      const front = MathUtils.smoothstep(z, 0.16, 0.43)
      const cheek = Math.exp(-(((u - cheekX) / 0.158) ** 2 + ((y - cheekY) / 0.107) ** 2))
      const lip = Math.exp(-(((u - cornerX) / 0.088) ** 2 + ((y - cornerY) / 0.073) ** 2))
        * MathUtils.smoothstep(u, 0.055, 0.182)
      const dimple = Math.exp(-(((u - cornerX - 0.018) / 0.053) ** 2 + ((y - cornerY) / 0.043) ** 2))
      const lift = channel === 'cheek' ? 1 : channel === 'skew' ? 0.39 * side : 0
      const turn = channel === 'corners' ? 1 : channel === 'skew' ? side : 0
      const dx = (sky ? 0.022 : 0.008) * lip * turn * side
      const dy = 0.023 * cheek * lift + 0.022 * lip * turn
      const dz = 0.026 * cheek * lift - 0.009 * dimple * (lift + 0.48 * turn) - 0.011 * lip * turn
      position.setXYZ(i, base.getX(i) + front * dx, base.getY(i) + front * dy, base.getZ(i) + front * dz)
    }
    const target = new BufferGeometry()
    target.setIndex(shape.getIndex())
    target.setAttribute('position', position)
    target.computeVertexNormals()
    targets.push(position)
    normals.push(target.getAttribute('normal'))
  }
}
