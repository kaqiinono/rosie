import { MathUtils } from 'three'
import type { StanceFrame } from './DragonStance'

// A four-beat lateral walk. Each paw is on the ground for 64% of a cycle,
// so even at full speed there are always at least two supporting legs.
const beats = [
  ['hindLeft', 0], ['frontLeft', 0.25], ['hindRight', 0.5], ['frontRight', 0.75],
] as const
const swing = 0.36
const turn = Math.PI * 2
const islandStride = 0.288
const islandPeriod = 0.64
// Model-space units per second. The backstroke spans the entire contact
// interval, so translating by its opposite keeps every support paw planted.
export const islandWalkSpeed = 2 * islandStride / ((1 - swing) * islandPeriod)
const tracks = new WeakMap<StanceFrame, Record<keyof StanceFrame['feet'], number>>()

// Apply offsets to a freshly sampled standing pose, never the previous frame.
export function applyWalk(f: StanceFrame, drive: number, dt: number, island = false): number {
  const sky = f.family === 'sky'
  const weight = MathUtils.smoothstep(drive, 0, 1)
  const previous = f.walk
  f.walk = weight
  if (!weight) {
    f.phase = 0
    if (island) tracks.delete(f)
    return 0
  }
  const period = island ? islandPeriod : sky ? 1.12 : 1.24
  const cadence = island ? 1 : 0.42 + 0.58 * weight
  const step = dt * cadence / period
  f.phase = (f.phase + step) % 1
  const angle = turn * (f.phase - 0.305)
  f.shift -= 0.023 * Math.cos(angle) * weight
  f.dip -= (0.034 + 0.011 * Math.cos(2 * angle + 0.4)) * weight
  if (island) f.dip -= (0.029 + 0.007 * Math.cos(2 * angle + 0.4)) * weight
  f.gesture *= 1 - MathUtils.smoothstep(drive, 0, 0.45)
  f.tail += 0.19 * weight

  const halfStride = island ? islandStride : sky ? 0.111 : 0.117
  const distance = island ? islandWalkSpeed * weight * dt : 2 * halfStride * step * weight / (1 - swing)
  let track = island ? tracks.get(f) : undefined
  if (island && (!track || !previous)) {
    track = { frontLeft: 0, frontRight: 0, hindLeft: 0, hindRight: 0 }
    tracks.set(f, track)
  }
  for (const [id, start] of beats) {
    const paw = f.feet[id]
    const front = id === 'frontLeft' || id === 'frontRight'
    const side = id === 'frontLeft' || id === 'hindLeft' ? 1 : -1
    const phase = (1 + f.phase - start) % 1
    const u = Math.min(phase / swing, 1)
    const lift = 16 * u * u * (1 - u) * (1 - u)
    // The swing meets the velocity of the ground at takeoff and landing.
    const advance = MathUtils.smoothstep(u, 0, 1)
    const reach = 2 * (advance - phase) / (1 - swing) - 1
    if (track) {
      // Preserve each touchdown through acceleration. Only a swinging foot
      // chases its new landing point; the others move by exactly -distance.
      const before = MathUtils.smoothstep(phase - step, 0, swing)
      const progress = before < 1 ? (advance - before) / (1 - before) : 0
      const gather = weight < previous ? weight / previous : 1
      const landing = halfStride * weight * (2 * (1 - phase) / (1 - swing) - 1)
      const stride = MathUtils.lerp(track[id] * gather - distance, landing, progress)
      const z = Math.max(-0.30, stride)
      // Lift the outlying toes gently as the feet gather back under the body.
      const adjustment = Math.abs(track[id]) * (1 - gather) + (z - stride)
      const release = MathUtils.smoothstep(adjustment, 0.15 * dt, 1.2 * dt)
      paw.y += 0.035 * release * MathUtils.smoothstep(Math.abs(reach), 0.45, 1) * (1 - lift)
      paw.z += z
      track[id] = z
    } else {
      paw.z += halfStride * reach * weight
    }
    paw.x += side * 0.021 * lift * weight
    paw.y += (front ? 0.095 : 0.079) * (island ? 1.34 : 1) * lift * weight
    paw.pitch = 0.12 * Math.sin(turn * u) * lift * weight
  }
  return distance
}
