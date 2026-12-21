import type { RefObject } from 'react'
import { MathUtils } from 'three'
import type { DragonFamily } from './dragonDesign'
import type { stillFace } from './dragonExpressions'
import type { resting } from './useDragonTouch'

export const knocks = [0.62, 1.07]
export const eggDuration = { reply: 3.6, carry: 2.36 }
export type EggMotion = { kind: keyof typeof eggDuration; time: RefObject<number> }
type Pose = typeof resting & typeof stillFace & { blink: number; reach: number }

// Both poses lean from the neck and stay planted on the doorstep. The
// controller samples them over the live breathing pose, like the meal.
export function tendEgg(pose: Pose, motion: EggMotion, family: DragonFamily) {
  const { smoothstep, lerp, clamp } = MathUtils
  const t = motion.time.current
  const sky = family === 'sky'
  const carrying = motion.kind === 'carry'
  const end = eggDuration[motion.kind]
  const look = smoothstep(t, 0, 0.44) * (1 - smoothstep(t, end - 0.56, end))
  const pulse = (start: number, length: number) => Math.sin(Math.PI * clamp((t - start) / length, 0, 1)) ** 2
  const listen = carrying ? 0 : pulse(knocks[0], 0.36) + pulse(knocks[1], 0.4)
  const lift = carrying ? pulse(0.09, 1.84) : 0
  const answer = carrying ? 0 : smoothstep(t, 1.31, 1.73) * (1 - smoothstep(t, 2.65, 3.37))
  const flap = carrying ? 0.64 * pulse(0.01, 0.98)
    : sky ? 0.82 * pulse(1.4, 0.56) + 0.73 * pulse(1.96, 0.56) : 0.23 * answer
  pose.gazeX = lerp(pose.gazeX, 0.13, look)
  pose.gazeY = lerp(pose.gazeY, -0.12 + 0.11 * lift, look)
  pose.yaw += (sky ? 0.8 : 0.66) * look + 0.11 * lift
  pose.pitch += 0.31 * look - 0.18 * lift - 0.06 * listen + (sky ? 0.024 : 0.13) * answer
  pose.roll += 0.15 * listen - 0.08 * answer
  pose.reach = 0.115 * look + 0.042 * answer
  pose.bounce += -0.087 * look + 0.06 * listen + 0.04 * flap - (sky ? 0 : 0.046) * answer
  pose.ear += 0.16 * listen + 0.09 * answer
  pose.flutter = Math.max(pose.flutter, flap)
  pose.blink = Math.max(pose.blink, 0.88 * pulse(carrying ? 1.69 : 1.24, 0.32))
  pose.cheek = lerp(pose.cheek, 1, answer)
  pose.corners = lerp(pose.corners, 0.48, answer)
  pose.open = Math.max(pose.open, 0.24 * answer, 0.13 * listen)
  pose.wag += 0.54 * Math.sin(8 * t) * (answer + lift)
}
