import type { CalcTimingMode } from '@rosie/core'
import type { PresentationKey } from './calc-concept-key'
import { presentationCoefficientFor, TIME_TARGETS } from './calc-time-targets'

export type { CalcTimingMode }

/** Fallback when TIME_TARGETS has no entry for the source. */
export function groupDefaultLimitSec(sourceId: string | undefined): number {
  if (!sourceId) return 6
  if (sourceId.startsWith('mul') || sourceId.startsWith('div') || sourceId.startsWith('md')) return 5
  if (sourceId.startsWith('frac') || sourceId.startsWith('dec')) return 12
  if (sourceId.startsWith('as')) return 10
  return 6
}

export function maxRetryCeiling(plannedCount: number): number {
  return Math.max(3, Math.floor(Math.max(0, plannedCount) * 0.15))
}

export const MAX_BONUS_SEC = 120

export function clampBonusSec(n: number): number {
  return Math.min(MAX_BONUS_SEC, Math.max(0, Math.floor(n)))
}

export function resolveTargetSec(args: {
  explicitSeconds: number | null | undefined
  sourceId: string | undefined
  /** 提供时按展示模式系数放宽限时（竖式/逆向填空等更费时）。 */
  presentationKey?: PresentationKey
}): number {
  const { explicitSeconds, sourceId, presentationKey } = args
  if (explicitSeconds != null && explicitSeconds > 0) return explicitSeconds
  const coefficient = presentationCoefficientFor(sourceId, presentationKey)
  if (sourceId && TIME_TARGETS[sourceId]) return TIME_TARGETS[sourceId].fluent[1] * coefficient
  return groupDefaultLimitSec(sourceId) * coefficient
}

export function resolveClockSec(args: {
  mode: CalcTimingMode
  targetSec: number
  bonusSec: number
  /** Kept for call-site compatibility; relaxed no longer gates the soft clock on this. */
  timedAnswerEnabled: boolean
  /** Kept for call-site compatibility; prefer resolving into `targetSec` upstream. */
  explicitSeconds: number | null | undefined
}): number | null {
  const { mode, targetSec, bonusSec } = args
  if (mode === 'strict') return targetSec
  if (mode === 'bonus') return targetSec + clampBonusSec(bonusSec)
  // relaxed: always show soft clock at T_target (no auto-advance at 0)
  return targetSec
}

export function tryEnqueueRetry<T>(pool: T[], item: T, maxRetry: number): { pool: T[]; enqueued: boolean } {
  if (pool.length >= maxRetry) return { pool, enqueued: false }
  return { pool: [...pool, item], enqueued: true }
}

export function isInMakeupPhase(idx: number, plannedCount: number): boolean {
  return idx >= plannedCount
}

export function sessionStarMultiplier(mode: CalcTimingMode, bonusSec: number): number {
  if (mode === 'relaxed') return 1
  if (mode === 'strict') return 1.2
  return Math.max(1, 1.2 - 0.05 * clampBonusSec(bonusSec))
}

export function applySessionStarMultiplier(
  rawStars: number,
  mode: CalcTimingMode,
  bonusSec: number,
): number {
  return Math.round(rawStars * sessionStarMultiplier(mode, bonusSec))
}
