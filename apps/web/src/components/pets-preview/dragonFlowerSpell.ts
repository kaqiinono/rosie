import { MathUtils } from 'three'
import type { DragonFamily } from './dragonDesign'
import type { stillFace } from './dragonExpressions'
import type { resting } from './useDragonTouch'

export const spellDuration = 3.2

// Look across to the flowers first, then release the gust or raise the
// forehead star. Settle back into the live idle pose as the egg rocks.
export function castFlowerSpell(pose: typeof resting & typeof stillFace & { blink: number }, t: number, family: DragonFamily) {
  const { smoothstep, lerp } = MathUtils
  const sky = family === 'sky'
  const look = smoothstep(t, 0, 0.39) * (1 - smoothstep(t, 2.45, spellDuration))
  const gather = smoothstep(t, 0, 0.33) * (1 - smoothstep(t, 0.33, 0.63))
  const lift = smoothstep(t, 0.29, 0.72) * (1 - smoothstep(t, 1.07, 1.66))
  const delight = smoothstep(t, 1.37, 2.05) * (1 - smoothstep(t, 2.42, spellDuration))
  const beat = Math.sin(Math.PI * 2 * MathUtils.clamp((t - 0.14) / 1.2, 0, 1)) ** 2
  pose.gazeX = lerp(pose.gazeX, 0.13, look)
  pose.gazeY = lerp(pose.gazeY, -0.105 + 0.09 * lift, look)
  pose.yaw += (sky ? 0.53 : 0.39) * look
  pose.pitch += 0.19 * look + 0.09 * gather - (sky ? 0.16 : 0.4) * lift
  pose.roll += (sky ? -0.11 : 0.15) * delight
  pose.blink = Math.max(pose.blink, gather * (sky ? 0.75 : 0.99))
  pose.bounce += -0.06 * gather + (sky ? 0.055 * beat : 0.07 * lift)
  pose.flutter = Math.max(pose.flutter, sky ? beat : 0.53 * lift)
  pose.ear += 0.15 * lift + 0.11 * delight
  pose.wag += 0.8 * Math.sin(10 * t) * delight
  pose.cheek = lerp(pose.cheek, 1, delight)
  pose.corners = lerp(pose.corners, 0.53, delight)
  pose.lids = lerp(pose.lids, 0.85, delight)
  pose.open = Math.max(pose.open, 0.42 * lift, 0.36 * delight)
}
