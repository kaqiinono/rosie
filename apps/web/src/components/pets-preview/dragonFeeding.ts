import { MathUtils } from 'three'
import type { DragonFamily } from './dragonDesign'
import type { stillFace } from './dragonExpressions'
import type { resting } from './useDragonTouch'

// The fruit, jaw, eyes and wings share this clock. The slower wish dragon
// takes a little longer to finish the same sequence.
export const biteAt = 1.04
export const swallowedAt = 1.29
export const mealDuration = 3.24
type Pose = typeof resting & typeof stillFace & { blink: number; idleSmile: number; nibble: number }

export function tasteBerry(m: Pose, t: number, family: DragonFamily) {
  const sky = family === 'sky'
  const { smoothstep, lerp } = MathUtils
  const look = smoothstep(t, 0, 0.32) * (1 - smoothstep(t, 0.52, biteAt))
  const bow = smoothstep(t, 0.08, 0.8) * (1 - smoothstep(t, 1.22, 1.9))
  const bite = smoothstep(t, 0.62, biteAt) * (1 - smoothstep(t, 1.17, swallowedAt))
  const chew = Math.sin(Math.PI * 3 * MathUtils.clamp((t - swallowedAt) / 0.91, 0, 1)) ** 2
  const savour = smoothstep(t, 1.17, 1.41) * (1 - smoothstep(t, 2.05, 2.34))
  const joy = smoothstep(t, 2, 2.42) * (1 - smoothstep(t, 2.73, mealDuration))
  const flutter = Math.sin(2 * Math.PI * MathUtils.clamp((t - 2.1) / 0.85, 0, 1)) ** 2

  m.gazeX = lerp(m.gazeX, 0.134, look)
  m.gazeY = lerp(m.gazeY, -0.117, Math.max(look, bow))
  m.yaw += 0.37 * look + (sky ? 0.105 : 0.05) * bow
  m.pitch += (sky ? 0.35 : 0.29) * bow + 0.052 * chew - 0.136 * joy
  m.bounce += (sky ? -0.083 : -0.163) * bow - 0.022 * chew + 0.07 * joy
  m.roll += (sky ? -0.12 : 0.095) * joy
  m.lean = Math.max(m.lean, 0.63 * bow)
  m.ear += 0.15 * look + 0.205 * joy
  m.open = Math.max(m.open, bite, 0.17 * chew, 0.53 * joy)
  m.nibble = 0.56 * bite + chew
  m.idleSmile = 0
  m.cheek = lerp(m.cheek, 0.77 + 0.22 * chew, savour)
  m.cheek = lerp(m.cheek, 1, joy)
  m.corners = lerp(m.corners, 0.48, Math.max(joy, savour))
  m.blink = Math.max(m.blink, savour * (0.83 + 0.15 * chew))
  m.lids = lerp(m.lids, 0.87, joy)
  m.wag += 0.84 * Math.sin(10 * t) * joy
  m.flutter = Math.max(m.flutter, flutter * (sky ? 0.73 : 0.54))
}
