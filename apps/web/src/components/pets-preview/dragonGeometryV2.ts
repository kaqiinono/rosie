import { type BufferGeometry, ExtrudeGeometry, MathUtils, Shape } from 'three'
import { rings, sweep, type Point } from './dragonGeometry'
import { tailPath, tailRadii } from './dragonSpines'

// Height, centre X/Z, horizontal and front-to-back radii. Interpolate the whole
// section together so that the wrists can curve inward without a joint seam.
type Section = [number, number, number, number, number]
export function loft(sections: Section[], bib = false, rounded = false) {
  const count = (sections.length - 1) * 6
  return rings(count, 52, (row, angle) => {
    const i = Math.min(Math.floor(row / 6), sections.length - 2)
    const t = row / 6 - i
    const a = sections[Math.max(0, i - 1)], b = sections[i], c = sections[i + 1]
    const d = sections[Math.min(i + 2, sections.length - 1)]
    const [y, x, z, width, depth] = b.map((v, k) => {
      // Narrow creases sit between much taller sections. Keep their height
      // monotone so adjacent rings never fold back through each other.
      if (k === 0) return v + (c[k] - v) * t
      const m = (c[k] - a[k]) * 0.5
      const n = (d[k] - v) * 0.5
      return v + t * (m + t * (3 * (c[k] - v) - 2 * m - n + t * (m + n + 2 * (v - c[k]))))
    })
    const dx = Math.sin(angle) * width
    const height = y + (bib ? 0.65 * dx * dx : 0)
    const front = z + Math.cos(angle) * depth
    if (!rounded) return [x + dx, height, front]
    // Move the skin and the segmented bib together. The added volume peaks
    // below the chest and rolls away towards both flanks, leaving the back fixed.
    const fullness = Math.exp(-(((height - 0.55) / 0.345) ** 2))
    const wrap = Math.max(0, 1 - (dx / 0.54) ** 2)
    const weight = Math.min(1, Math.max(0, front / 0.29))
    return [x + dx, height, front + 0.066 * fullness * wrap * wrap * weight * weight * (3 - 2 * weight)]
  })
}

// Broad low cheeks and a narrower crown, with local coordinates shared by the face inlays.
function skull(h: number) {
  const r = Math.max(0, 1 - h * h) ** (0.43 + 0.105 * h)
  const cheeks = 0.048 * Math.exp(-(((h + 0.48) / 0.29) ** 2))
  return { width: 0.806 * r * (1 - 0.11 * h + cheeks), depth: 0.704 * r }
}

function nostrilWells(x: number, y: number) {
  const well = ((Math.abs(x) - 0.103) / 0.026) ** 2 + ((y + 0.164) / 0.022) ** 2
  return 0.011 * Math.exp(-0.46 * well) - 0.031 * Math.exp(-1.55 * well)
}

function muzzle(x: number, y: number, expressive: boolean) {
  const base = 0.138 * Math.exp(-((x / 0.235) ** 2 + ((y + 0.185) / 0.141) ** 2))
  if (!expressive) return base
  const bridge = Math.exp(-((x / 0.192) ** 2 + ((y + 0.168) / 0.1) ** 2))
  return base + 0.042 * bridge + nostrilWells(x, y)
}

export function face(x: number, y: number, lift = 0, expressive = false): Point {
  const { width, depth } = skull(y / 0.69)
  const z = Math.sqrt(Math.max(0, 1 - (x / width) ** 2))
  return [x, y, depth * z + z * z * muzzle(x, y, expressive) + lift]
}

export const softFace = (x: number, y: number, lift = 0) => face(x, y, lift, true)

// Keep the V2.3 nostril wells and eye seats on the same continuous surface.
export function roundedFace(x: number, y: number): Point {
  const p = softFace(x, y)
  const snout = 0.088 * Math.exp(-((x / 0.209) ** 2 + ((y + 0.182) / 0.121) ** 2))
  const chin = 0.166 * Math.exp(-((x / 0.235) ** 2 + ((y + 0.5) / 0.118) ** 2))
  const cheeks = 0.046 * Math.exp(-(((Math.abs(x) - 0.473) / 0.195) ** 2 + ((y + 0.248) / 0.138) ** 2))
  // Fade the new volume before the sides and the underside of the jaw.
  const blend = Math.min(1, p[2] / 0.42)
  p[2] += (snout + chin + cheeks) * blend * blend * (3 - 2 * blend)
  return p
}

// V2.4.2 centreline: distance down from eye level, depth above the skull,
// and tangent. Shared Hermite tangents keep the bridge and jaw smooth.
const profile: [number, number, number][] = [
  [-0.32, 0, 0], [-0.135, 0.015, 0.21], [0, 0.076, 0.73],
  [0.12, 0.182, 0.81], [0.185, 0.207, 0.22], [0.222, 0.204, -0.435],
  [0.26, 0.163, -1.78], [0.34, 0.108, 0],
  [0.44, 0.175, 1.05], [0.488, 0.23, 0.76], [0.538, 0.238, -0.5],
  [0.608, 0.139, -2.2], [0.68, 0, 0],
]

// Shorter nose and a broad, receding chin. Carry the lower lip into the
// jaw without the second forward peak in the original silhouette.
const softProfile: typeof profile = [
  [-0.32, 0, 0], [-0.135, 0.015, 0.21], [0, 0.076, 0.73],
  [0.12, 0.167, 0.61], [0.185, 0.187, 0.12], [0.222, 0.184, -0.34],
  [0.26, 0.164, -0.64], [0.34, 0.132, 0],
  [0.414, 0.157, 0.48], [0.458, 0.178, 0.43], [0.522, 0.199, 0],
  [0.606, 0.143, -1.72], [0.68, 0, 0],
]

// Keep the bridge and nostrils fixed. Below the nose the resting jaw
// recedes towards the neck instead of pushing out under the lower lip.
const restingProfile: typeof profile = [
  ...softProfile.slice(0, 6),
  [0.26, 0.163, -0.65], [0.34, 0.117, -0.43],
  [0.414, 0.084, -0.45], [0.458, 0.064, -0.44], [0.522, 0.038, -0.35],
  [0.606, 0.014, -0.22], [0.68, 0, 0],
]

function profileDepth(d: number, curve: typeof profile) {
  const i = curve.findIndex(([start]) => start >= d)
  if (i <= 0) return 0
  const [a, za, ma] = curve[i - 1]
  const [b, zb, mb] = curve[i]
  const t = (d - a) / (b - a)
  return za + (zb - za) * t * t * (3 - 2 * t)
    + (b - a) * t * (1 - t) * ((1 - t) * ma - t * mb)
}

function gentleFace(x: number, y: number, soft = false, closed = false): Point {
  const p = roundedFace(x, y)
  // End the blend inside the eye seats, widening only below the eyes.
  const jaw = MathUtils.smoothstep(-y, 0.2, 0.43)
  const spread = soft ? MathUtils.smoothstep(-y, 0.035, 0.21) : 0
  // Taper the sides together with the chin so the lower cheeks don't form
  // a second bulge when the centre recedes.
  const taper = closed ? MathUtils.smoothstep(-y, 0.36, 0.52) : 0
  const reach = 0.196 + 0.19 * jaw + 0.087 * spread * (1 - jaw) + 0.12 * taper
  const weight = 1 - MathUtils.smoothstep(Math.abs(x), 0.075, reach)
  if (weight === 0) return p
  const { width, depth } = skull(y / 0.69)
  const z = Math.sqrt(Math.max(0, 1 - (x / width) ** 2))
  const curve = closed ? restingProfile : soft ? softProfile : profile
  const lift = profileDepth(-y, curve) * Math.exp(-((x / (0.238 + 0.045 * jaw + 0.05 * spread)) ** 2))
  const target = depth * z + z * z * (lift + nostrilWells(x, y))
  p[2] += (target - p[2]) * weight
  p[1] += 0.023 * taper * weight * MathUtils.smoothstep(p[2], 0.06, 0.38)
  return p
}

// Lift the apples of the cheeks under the eyes and draw the corners in
// slightly. Both the face and the glass lenses sample this surface.
function smileSurface(x: number, y: number, soft: boolean, closed = false): Point {
  const p = gentleFace(x, y, soft, closed)
  const dx = Math.abs(x)
  const cheek = Math.exp(-(((dx - 0.433) / 0.168) ** 2 + ((y + (closed ? 0.184 : 0.202)) / 0.104) ** 2))
  const cornerX = closed ? smileWidth + 0.014 : 0.227
  const cornerY = closed ? smileLine(Math.sign(x)) : -0.215
  const dimple = Math.exp(-(((dx - cornerX) / (closed ? 0.061 : 0.043)) ** 2 + ((y - cornerY) / 0.032) ** 2))
  // Draw the outer lip back around the muzzle in depth, leaving the front
  // width unchanged. The shallow dimple sits just beyond the end of the lip.
  const wrap = closed ? 0.014 * Math.exp(-(((dx - 0.247) / 0.105) ** 2 + ((y - cornerY) / 0.073) ** 2)) : 0
  p[2] += ((closed ? 0.048 : 0.032) * cheek - (closed ? 0.016 : 0.012) * dimple - wrap) * MathUtils.smoothstep(p[2], 0.1, 0.42)
  return p
}

export const smilingFace = (x: number, y: number) => smileSurface(x, y, false)
export const softSmileFace = (x: number, y: number) => smileSurface(x, y, true)
export const restingFace = (x: number, y: number) => smileSurface(x, y, true, true)

// Keep the lens rim and the moving eyelid on the same cheek contour.
export function lowerLidLift(u: number, v: number, closed: boolean) {
  return (closed ? 0.21 : 0.125) * MathUtils.smoothstep(-v, 0.36, 1) * (1 - u * u)
}

// Shared by the opening, the recessed mouth and the tooth sockets.
function softLip(angle: number) {
  const u = Math.cos(angle), v = Math.sin(angle)
  const x = 0.21 * u * (1 - 0.39 * Math.min(0, v) ** 2)
  const arc = v >= 0 ? -v * (0.032 + 0.024 * u * u) : 0.157 * v - 0.097 * v * v
  return softSmileFace(x, -0.204 + arc - 0.0045 * u ** 3)
}

function smilingLip(angle: number) {
  const u = Math.cos(angle), v = Math.sin(angle)
  const side = Math.abs(u)
  // A shallow dip over each milk tooth. The two arcs share the same
  // corners, with a tiny difference in height to soften the tilted smile.
  const tilt = -0.0045 * u ** 3
  const upper = -0.242 - 0.014 * MathUtils.smoothstep(side, 0, 0.42)
    + 0.04 * MathUtils.smoothstep(side, 0.42, 1)
  const lower = -0.216 + 0.189 * v - 0.02 * v * v
  return smilingFace(0.222 * u * (1 + 0.31 * Math.min(0, v)), (v >= 0 ? upper : lower) + tilt)
}

// Both meshes terminate on this exact loop. The upper lip rests over the
// teeth, while the lower arc narrows towards the chin.
function lip(angle: number, gentle: boolean) {
  const u = Math.cos(angle), lower = Math.max(0, -Math.sin(angle))
  if (gentle) return gentleFace(0.209 * u * (1 - 0.18 * lower),
    -0.256 + 0.024 * u ** 4 + 0.006 * Math.max(0, Math.sin(angle)) - 0.183 * lower)
  return roundedFace(0.222 * u * (1 - 0.21 * lower),
    -0.252 + 0.022 * u ** 4 + 0.006 * Math.max(0, Math.sin(angle)) - 0.238 * lower)
}

// Turn the lip inward at the opening. Both sides of the seam use the same
// recess at distance zero, with a fuller rolled edge on the lower jaw.
function lipRoll(angle: number, distance: number, gentle: boolean) {
  const lower = Math.max(0, -Math.sin(angle))
  if (gentle) {
    const t = distance / 0.032
    return (0.004 + 0.003 * lower) * t * Math.exp(1 - t) - 0.012 * Math.exp(-1.3 * t)
  }
  const t = distance / 0.022
  return (0.012 + 0.018 * lower) * t * Math.exp(1 - t) - 0.019 * Math.exp(-2 * t)
}

// The centre stays low and relaxed. Most of the rise happens in the
// outer third, where the curve is still visible in profile.
const smileWidth = 0.214
const smileGap = 0.009
function smileLine(u: number) {
  return -0.351 + u * u * (0.035 + 0.02 * u * u - 0.002 * u)
}

function smileSculpt(version: BabyVersion, closed: boolean, polished: boolean) {
  const soft = version === 'softJoy'
  const joyful = version === 'joy' || soft
  const gentle = version === 'profile' || joyful
  const sides = 256
  const roll = closed ? 0.34 : 1
  const surface = closed ? restingFace : soft ? softSmileFace : joyful ? smilingFace : gentle ? gentleFace : roundedFace
  const border = Array.from({ length: sides }, (_, i) => {
    const a = i * 2 * Math.PI / sides
    if (closed) return restingFace(smileWidth * Math.cos(a), smileLine(Math.cos(a)) + smileGap * Math.sin(a))
    return soft ? softLip(a) : joyful ? smilingLip(a) : lip(a, gentle)
  })
  const edge = (a: number) => border[Math.round(a * sides / (2 * Math.PI))]
  const backRows = 48, frontRows = 120
  // Sweep from the back of the skull to its silhouette, then into the
  // opening. In unit-sphere coordinates the rim is a circle. Mapping back
  // through skull() preserves the original broad cheeks and narrow crown.
  const head = rings(backRows + frontRows, sides, (row, a) => {
    const [lx, ly] = edge(a)
    const front = row >= backRows
    const s = (backRows + frontRows - row) / frontRows
    const radius = front
      ? Math.sin(Math.PI / 2 * s * (0.32 + 0.68 * s))
      : Math.sin(Math.PI / 2 * row / backRows)
    const weight = front ? 1 - radius : 0
    const v = ly / 0.69
    const u = lx * Math.sqrt(1 - v * v) / skull(v).width
    const h = radius * Math.sin(a) + weight * v
    const w = Math.sqrt(Math.max(0, 1 - h * h))
    if (w < 1e-7) return [0, h * 0.69, 0]
    const { width, depth } = skull(h)
    const x = width * (radius * Math.cos(a) + weight * u) / w
    if (!front) return [x, h * 0.69, -depth * Math.sqrt(Math.max(0, 1 - (x / width) ** 2))]
    const p = surface(x, h * 0.69)
    // Use the same bridge on both jaw targets. Fade out before the lip seam.
    if (polished && Math.abs(x) < 0.19 && p[1] > -0.212 && p[1] < -0.052) {
      const y = p[1]
      const mask = MathUtils.smoothstep(y, -0.212, -0.176) * (1 - MathUtils.smoothstep(y, -0.11, -0.052))
        * (1 - MathUtils.smoothstep(Math.abs(x), 0.136, 0.19))
      const tip = Math.exp(-((x / 0.116) ** 2 + ((y + 0.162) / 0.068) ** 2))
      p[2] += mask * (0.012 * tip - 0.31 * nostrilWells(x, y))
    }
    p[2] += roll * lipRoll(a, Math.hypot(x - lx, p[1] - ly), gentle)
    return p
  })
  const smile = rings(32, sides, (row, a) => {
    const [x, y, z] = edge(a)
    const t = Math.PI / 2 * row / 32
    const r = Math.cos(t)
    const rim = z + roll * lipRoll(a, 0, gentle)
    if (closed) return [x * r, smileLine(x * r / smileWidth) + smileGap * Math.sin(a) * r,
      rim - (rim - 0.554) * Math.sin(t)]
    const center = gentle ? -0.342 : -0.36
    return [x * r, center + (y - center) * r, rim - (rim - 0.554) * Math.sin(t)]
  })
  const toothX = joyful ? 0.101 : gentle ? 0.107 : 0.117
  const socket = soft ? softLip(Math.acos(toothX / 0.21)) : surface(toothX, -0.255)
  const root = socket[2]
  const fang = rings(36, 48, (row, a) => {
    const t = -Math.cos(Math.PI * row / 36)
    const radius = (soft ? 0.0252 : joyful ? 0.028 : 0.032) * Math.sqrt(1 - t * t) * (1 + 0.16 * t)
    if (soft) return [toothX + 0.003 * t + radius * Math.sin(a), socket[1] - 0.017 + 0.031 * t,
      root - 0.063 + 0.012 * t + radius * Math.cos(a)]
    if (joyful) return [toothX + 0.004 * t + radius * Math.sin(a), -0.269 + 0.034 * t,
      root - 0.064 + 0.014 * t + radius * Math.cos(a)]
    return [toothX + 0.005 * t + radius * Math.sin(a), -0.282 + (gentle ? 0.036 : 0.043) * t,
      root - 0.053 + 0.016 * t + radius * Math.cos(a)]
  })
  const tongue = rings(36, 72, (row, a) => {
    const t = Math.PI * row / 36
    const r = Math.sin(t)
    if (soft) {
      const front = r * Math.cos(a)
      const y = -0.395 - 0.075 * Math.cos(t) + 0.01 * Math.max(0, front) ** 2
      return [0.112 * r * Math.sin(a), y, 0.621 + 0.091 * front - 0.24 * (y + 0.395)]
    }
    if (joyful) {
      const forward = r * Math.cos(a)
      const curl = 0.021 * Math.max(0, forward) ** 2
      return [0.098 * r * Math.sin(a), -0.385 - 0.065 * Math.cos(t) + curl, 0.631 + 0.094 * forward]
    }
    if (gentle) return [0.097 * r * Math.sin(a), -0.388 - 0.065 * Math.cos(t), 0.629 + 0.097 * r * Math.cos(a)]
    return [0.106 * r * Math.sin(a), -0.412 - 0.086 * Math.cos(t), 0.612 + 0.108 * r * Math.cos(a)]
  })
  return { head, smile, fang, tongue }
}

export function withRestingTarget(shape: BufferGeometry, target: BufferGeometry) {
  shape.morphAttributes.position = [target.getAttribute('position')]
  shape.morphAttributes.normal = [target.getAttribute('normal')]
  return shape
}

function openSmile(version: BabyVersion, polished: boolean) {
  const open = smileSculpt(version, false, polished)
  if (version !== 'softJoy') return open
  const closed = smileSculpt(version, true, polished)
  // Tuck the teeth behind the upper lip and withdraw the tongue as it closes.
  closed.fang.translate(0, 0.022, -0.09)
  closed.tongue.translate(0, 0, -0.19)
  for (const part of ['head', 'smile', 'fang', 'tongue'] as const) {
    withRestingTarget(open[part], closed[part])
  }
  return open
}

function head(expressive: boolean) {
  // Subdivide the original grid only across the nose, keeping the contour vertices.
  const rows = expressive ? 132 : 92
  const sides = expressive ? 206 : 136
  return rings(rows, sides, (row, a) => {
    const latitude = expressive ? row - Math.min(40, Math.max(0, row - 34) * 0.8) : row
    const h = Math.sin(Math.PI * (latitude / 92 - 0.5))
    const index = (a > Math.PI ? a - 2 * Math.PI : a) * sides / (2 * Math.PI)
    const angle = expressive
      ? (index - Math.sign(index) * Math.min(35, Math.abs(index) * 7 / 8)) * 2 * Math.PI / 136
      : a
    const { width, depth } = skull(h)
    const x = width * Math.sin(angle), y = h * 0.69, z = Math.cos(angle)
    return [x, y, depth * z + Math.max(0, z) ** 2 * muzzle(x, y, expressive)]
  })
}

function inset(cx: number, cy: number, w: number, h: number, lift: number) {
  return rings(14, 48, (row, a) => {
    const r = 1 - row / 14
    return face(cx + w * Math.cos(a) * r, cy + h * Math.sin(a) * r, lift + 0.007 * (1 - r * r))
  })
}

function smile(expressive: boolean) {
  const outline = new Shape()
  if (expressive) {
    outline.moveTo(0, -0.252)
    outline.bezierCurveTo(-0.084, -0.25, -0.17, -0.276, -0.223, -0.227)
    outline.bezierCurveTo(-0.157, -0.291, -0.169, -0.49, 0, -0.49)
    outline.bezierCurveTo(0.169, -0.49, 0.157, -0.291, 0.223, -0.227)
    outline.bezierCurveTo(0.17, -0.276, 0.084, -0.25, 0, -0.252)
  } else {
    outline.moveTo(0, -0.264)
    outline.quadraticCurveTo(-0.15, -0.27, -0.207, -0.237)
    outline.bezierCurveTo(-0.151, -0.27, -0.144, -0.479, 0, -0.479)
    outline.bezierCurveTo(0.144, -0.479, 0.151, -0.27, 0.207, -0.237)
    outline.quadraticCurveTo(0.15, -0.27, 0, -0.264)
  }
  const sides = expressive ? 160 : 80
  const border = outline.getSpacedPoints(sides)
  return rings(20, sides, (row, angle) => {
    const p = border[Math.round(angle / (2 * Math.PI) * sides)]
    const r = 1 - row / 20
    return face(p.x * r, -0.35 + (p.y + 0.35) * r, 0.006, expressive)
  })
}

function milkTooth() {
  // Bury the root in the upper lip. Bend the rounded tip slightly inward.
  return rings(36, 48, (row, angle) => {
    const t = -Math.cos(Math.PI * row / 36)
    const radius = 0.032 * Math.sqrt(1 - t * t) * (1 + 0.16 * t)
    const x = 0.117 + 0.005 * t + radius * Math.sin(angle)
    return softFace(x, -0.285 + 0.04 * t, 0.008 - 0.019 * t + radius * Math.cos(angle))
  })
}

function roundTongue() {
  return rings(32, 88, (row, angle) => {
    const r = Math.cos(Math.PI * row / 64)
    const v = Math.sin(angle) * r
    return softFace(0.105 * Math.cos(angle) * r * (1 + 0.12 * v), -0.395 + 0.081 * v,
      0.009 + 0.032 * Math.sqrt(1 - r * r))
  })
}

function ear() {
  // A single closed cup: back, rolled lip, then the recessed inner face.
  const profile = [[0, -0.14], [0.35, -0.13], [0.65, -0.1], [0.88, -0.04],
    [0.975, 0.03], [1, 0.084], [0.97, 0.126], [0.9, 0.152], [0.82, 0.15],
    [0.76, 0.127], [0.65, 0.077], [0.5, 0.033], [0.31, 0.006], [0, -0.004]]
  return rings(profile.length - 1, 64, (row, angle) => {
    const [r, z] = profile[row]
    const u = r * Math.cos(angle)
    return [0.362 * u, 0.226 * r * Math.sin(angle) * (1 - 0.44 * u), z - 0.058 * u]
  })
}

function wing() {
  const shape = new Shape()
  shape.moveTo(0, 0.12)
  shape.bezierCurveTo(0.25, 0.11, 0.55, 0.23, 0.535, 0.466)
  shape.bezierCurveTo(0.88, 0.607, 1.29, 0.571, 1.675, 0.228)
  shape.quadraticCurveTo(1.386, 0.323, 1.28, -0.039)
  shape.quadraticCurveTo(1.108, 0.071, 0.932, -0.141)
  shape.quadraticCurveTo(0.678, 0.078, 0, -0.151)
  shape.closePath()
  return new ExtrudeGeometry(shape, {
    depth: 0.048, bevelSize: 0.018, bevelThickness: 0.019, bevelSegments: 4, curveSegments: 28,
  }).translate(0, 0, -0.024)
}

// One continuous, mirrored profile. Sampling more densely at the apex rounds
// off the cap without pinching the inside of a bent tube.
function creamHorn() {
  const rows = 80, sides = 72
  const horn = rings(rows, sides, (row, angle) => {
    const t = Math.sin(row / rows * Math.PI / 2)
    const radius = 0.185 * Math.sqrt(1 - t) * (1 + t * (0.24 - 0.37 * t))
    return [
      0.375 + t * (0.245 - 0.29 * t) + radius * Math.sin(angle),
      0.5 + 0.59 * t,
      -0.076 - 0.069 * t + radius * Math.cos(angle),
    ]
  })
  // The last ring collapses into a single point. Give it a shared normal.
  const normals = horn.getAttribute('normal')
  for (let i = rows * sides; i < normals.count; i++) normals.setXYZ(i, 0, 1, 0)
  return horn
}

export type BabyVersion = 'baby' | 'toy' | 'smile' | 'sculpt' | 'profile' | 'joy' | 'softJoy'
export const hasRoundedBody = (version: BabyVersion) => version === 'sculpt' || version === 'profile' || version === 'joy' || version === 'softJoy'

export function sculptBaby(version: BabyVersion, polished = false) {
  const toy = version !== 'baby'
  const expressive = version === 'smile'
  const rounded = hasRoundedBody(version)
  const mouth = rounded ? openSmile(version, polished) : {
    head: head(expressive),
    smile: smile(expressive),
    tongue: expressive ? roundTongue() : inset(0, -0.393, 0.094, 0.07, 0.011),
    fang: expressive ? milkTooth() : sweep([face(0.112, -0.252, 0.011), face(0.11, -0.29, 0.015), face(0.105, -0.318, 0.013)],
      [0, 0.026, 0.024, 0.016, 0], 18),
  }
  return {
    ...mouth,
    ear: ear(),
    cheek: inset(0.522, -0.217, 0.151, 0.063, 0.004),
    nostril: inset(0.103, -0.164, 0.023, 0.019, 0.003),
    horn: toy ? creamHorn() : sweep([[0.375, 0.501, -0.076], [0.425, 0.74, -0.09], [0.427, 0.907, -0.124],
      [0.352, 1.074, -0.142], [0.324, 1.087, -0.145]],
      [0.184, 0.181, 0.169, 0.157, 0.141, 0.122, 0.098, 0.073, 0.047, 0], 44, 32),
    crest: sweep([[0, 0, 0], [0, 0.133, -0.023], [0, 0.248, 0.047]], [0.146, 0.132, 0.088, 0.055, 0], 28, 24),
    torso: loft([
      [0.021, 0, -0.082, 0, 0], [0.046, 0, -0.083, 0.34, 0.31], [0.21, 0, -0.067, 0.489, 0.436],
      [0.53, 0, -0.05, 0.545, 0.483], [0.88, 0, -0.04, 0.504, 0.439],
      [1.32, 0, -0.01, 0.398, 0.374], [1.59, 0, -0.03, 0, 0],
    ], false, rounded),
    belly: loft([
      [0.15, 0, 0.24, 0, 0], [0.35, 0, 0.312, 0.23, 0.13], [0.53, 0, 0.35, 0.278, 0.127],
      [0.553, 0, 0.35, 0.285, 0.117], [0.581, 0, 0.35, 0.295, 0.139],
      [0.753, 0, 0.35, 0.321, 0.142], [0.768, 0, 0.35, 0.32, 0.133],
      [0.79, 0, 0.35, 0.324, 0.146], [0.952, 0, 0.34, 0.32, 0.137],
      [0.973, 0, 0.34, 0.315, 0.122], [0.998, 0, 0.34, 0.322, 0.137],
      [1.264, 0, 0.297, 0.27, 0.123], [1.425, 0, 0.229, 0, 0],
    ], true, rounded),
    foreleg: loft([
      [0, 0.224, 0.527, 0, 0], [0.009, 0.225, 0.527, 0.157, 0.148],
      [0.079, 0.225, 0.52, 0.229, 0.221], [0.212, 0.235, 0.506, 0.212, 0.201],
      [0.492, rounded ? 0.331 : 0.307, rounded ? 0.451 : 0.416, 0.188, 0.183],
      [0.78, rounded ? 0.409 : 0.398, rounded ? 0.296 : 0.272, 0.174, 0.186],
      [1.023, 0.389, 0.17, 0.157, 0.184], [1.307, 0.335, 0.103, 0.121, 0.126],
      [1.394, 0.318, 0.086, 0, 0],
    ]),
    tail: sweep(tailPath, tailRadii, 52, 24),
  }
}

export function originalWings() {
  return {
    wing: wing(),
    leadingEdge: sweep([[0, 0.108, 0], [0.286, 0.155, 0], [0.489, 0.291, 0], [0.542, 0.462, 0],
      [0.821, 0.531, 0], [1.136, 0.517, 0], [1.445, 0.394, 0], [1.69, 0.218, 0]],
      [0.076, 0.047, 0.052, 0.045, 0.039, 0.034, 0.014], 64),
    innerRib: sweep([[0.54, 0.46, 0.023], [0.797, 0.247, 0.029], [0.932, -0.147, 0.024]],
      [0.036, 0.03, 0.026, 0.016]),
    outerRib: sweep([[0.549, 0.46, 0.024], [0.927, 0.328, 0.03], [1.282, -0.046, 0.023]],
      [0.036, 0.031, 0.025, 0.016]),
  }
}
