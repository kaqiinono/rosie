import { useEffect, useMemo } from 'react'
import {
  Color, DataTexture, Float32BufferAttribute, LinearFilter, LinearMipmapLinearFilter,
  RepeatWrapping, SphereGeometry, type BufferGeometry,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rings } from './dragonGeometry'

const turn = Math.PI * 2
const sides = 160

// Radius, height, clay colour, radial ripple and vertical ripple, bottom up.
// The lip starts outside the entire 4.6-unit walking disc.
type Layer = [number, number, string, number, number]
const profile: Layer[] = [
  [0, -1.56, '#e1deff', 0, 0],
  [2.4, -1.47, '#e8eaff', 0.14, 0.07],
  [3.65, -1.25, '#f4f6ff', 0.12, 0.09],
  [4.24, -0.91, '#deebff', 0.07, 0.04],
  [4.36, -0.82, '#dfac84', 0.04, 0.025],
  [4.51, -0.74, '#f5bc8d', 0.04, 0.025],
  [4.54, -0.69, '#e4a77c', 0.04, 0.025],
  [4.51, -0.64, '#d49875', 0.04, 0.025],
  [4.59, -0.62, '#ffe0b6', 0.045, 0.032],
  [4.63, -0.565, '#fff3d3', 0.045, 0.032],
  [4.61, -0.51, '#fff2d8', 0.045, 0.032],
  [4.57, -0.49, '#e5b284', 0.045, 0.032],
  [4.66, -0.47, '#f3b77f', 0.045, 0.032],
  [4.72, -0.405, '#ffcf96', 0.045, 0.032],
  [4.73, -0.325, '#f8c58e', 0.045, 0.036],
  [4.69, -0.23, '#ca936c', 0.045, 0.05],
  [4.71, -0.205, '#76ac70', 0.065, 0.055],
  [4.81, -0.24, '#78c982', 0.09, 0.055],
  [4.86, -0.21, '#87d98d', 0.1, 0.05],
  [4.88, -0.155, '#9de190', 0.1, 0.04],
  [4.865, -0.093, '#b4e995', 0.1, 0.023],
  [4.81, -0.036, '#bdec94', 0.08, 0.01],
  [4.73, -0.009, '#b3e893', 0.055, 0.003],
  [4.645, 0, '#a9e499', 0.025, 0],
  [4.61, 0, '#a9e499', 0, 0],
]

function meadowSurface() {
  const rows = profile.length - 1 + 24
  const colors: number[] = []
  const mint = new Color('#99dea3'), lime = new Color('#d1ee95')
  const tint = new Color()
  const surface = rings(rows, sides, (row, a) => {
    const [r, y, color, dr, dy]: Layer = profile[row] ?? [4.61 * (rows - row) / 24, 0, '', 0, 0]
    const radius = r + dr * (0.68 * Math.sin(13 * a + Math.cos(5 * a)) + 0.32 * Math.cos(8 * a))
    const height = y + dy * (0.72 * Math.cos(16 * a + Math.sin(3 * a)) + 0.28 * Math.sin(7 * a))
    const x = radius * Math.sin(a), z = radius * Math.cos(a)
    if (color) tint.set(color)
    else {
      const mottling = Math.sin(2.3 * x + Math.sin(3.4 * z)) * Math.cos(2.9 * z - x)
      const wash = 0.39 + 0.28 * mottling + 0.13 * Math.cos(4.5 * x + 3.2 * z) + 0.16 * (1 - r / 4.61)
      tint.lerpColors(mint, lime, wash)
    }
    colors.push(tint.r, tint.g, tint.b)
    return [x, height, z]
  })
  surface.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return surface
}

function sculptMeadow() {
  // Keep the landscape fixed through React remounts and camera changes.
  let seed = 6529
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296
  const parts: BufferGeometry[] = [meadowSurface()]
  const puff = new SphereGeometry(1, 20, 12)
  const bead = new SphereGeometry(1, 8, 5)
  const tint = new Color()
  function oval(x: number, y: number, z: number, w: number, h: number, d: number,
    color: string, yaw = 0, lean = 0, cloud = false) {
    const part = (cloud ? puff : bead).clone()
    const position = part.getAttribute('position')
    const colors = new Float32Array(position.count * 3)
    tint.set(color)
    for (let i = 0; i < position.count; i++) {
      const v = position.getY(i)
      const shade = cloud ? 1 - 0.24 * Math.max(0, v) ** 2 : 0.94 + 0.06 * v
      colors.set([tint.r * shade, tint.g * shade, tint.b * shade], 3 * i)
    }
    part.setAttribute('color', new Float32BufferAttribute(colors, 3))
    parts.push(part.scale(w, h, d).rotateX(lean).rotateY(yaw).translate(x, y, z))
  }

  // Overlapping cushions and smaller curls tucked into the seams.
  for (let i = 0; i < 23; i++) {
    const a = turn * (i + 0.12 * random()) / 23
    const size = 0.77 + 0.23 * random()
    const r = 3.92 + 0.12 * random()
    oval(r * Math.sin(a), -1.02, r * Math.cos(a), 0.91 * size, 0.59 * size, 0.9 * size,
      i % 3 ? '#f6faff' : '#f2efff', a, 0, true)
    const b = a + 0.13
    const curl = 0.18 + 0.15 * random()
    oval(4.46 * Math.sin(b), -0.89 - 0.26 * random(), 4.46 * Math.cos(b),
      curl, curl * 0.94, curl, '#fffaff', b, 0, true)
  }

  // A loose scattering of tiny grass fans and five-petal flowers. Keep
  // the centre bare and leave the outermost strip for the island scenery.
  for (let i = 0; i < 66; i++) {
    const a = i * 2.39996 + random() * 0.18
    const r = Math.sqrt(4.8 + random() * 12.8)
    const x = r * Math.sin(a), z = r * Math.cos(a)
    const yaw = random() * turn
    const size = 0.7 + random() * 0.5
    // Keep the path and threshold clear without reseeding the rest of the meadow.
    if (z < -2.8 && Math.abs(x) < 1.1) continue
    if (z < -1.98 && Math.abs(x + 0.44 * (z + 2.9)) < 0.39) continue
    if (i % 5 === 0) {
      for (let j = 0; j < 5; j++) {
        const b = yaw + turn * j / 5
        oval(x + 0.042 * size * Math.sin(b), 0.019, z + 0.042 * size * Math.cos(b),
          0.027 * size, 0.018, 0.039 * size, i % 3 ? '#fffcec' : '#ffe88b', b, -0.14)
      }
      oval(x, 0.033, z, 0.031 * size, 0.023, 0.031 * size, '#ffbd4f')
    } else {
      for (let j = -1; j <= 1; j++) {
        const b = yaw + j * 2.2
        const offset = (j ? 0.035 : 0.018) * size
        oval(x + offset * Math.sin(b), 0.026 * size, z + offset * Math.cos(b),
          0.018 * size, (j ? 0.057 : 0.068) * size, 0.012 * size,
          j ? '#86cf75' : '#a9e66d', b, j ? 0.76 : 0.35)
      }
    }
  }

  // One static mesh and one small mipmapped grain tile for the whole island.
  for (const part of parts) part.deleteAttribute('uv')
  const geometry = mergeGeometries(parts)
  const position = geometry.getAttribute('position')
  const uv = new Float32Array(position.count * 2)
  for (let i = 0; i < position.count; i++) {
    uv[2 * i] = (position.getX(i) + position.getY(i) * 0.6) / 1.6
    uv[2 * i + 1] = (position.getZ(i) - position.getY(i) * 0.8) / 1.6
  }
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  const pixels = new Uint8Array(128 * 128 * 4)
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = pixels[i + 1] = pixels[i + 2] = 229 + random() * 27
    pixels[i + 3] = 255
  }
  const grain = new DataTexture(pixels, 128, 128)
  grain.wrapS = grain.wrapT = RepeatWrapping
  grain.generateMipmaps = true
  grain.magFilter = LinearFilter
  grain.minFilter = LinearMipmapLinearFilter
  grain.needsUpdate = true
  return { geometry, grain }
}

export function CloudMeadow() {
  const { geometry, grain } = useMemo(() => sculptMeadow(), [])
  useEffect(() => () => {
    geometry.dispose()
    grain.dispose()
  }, [geometry, grain])
  return (
    <mesh geometry={geometry} receiveShadow>
      <meshStandardMaterial vertexColors map={grain} roughness={0.92} />
    </mesh>
  )
}
