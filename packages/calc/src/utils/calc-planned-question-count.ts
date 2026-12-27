import type { CalcSettings } from '@rosie/core'
import { blockById, constrainedSignatures } from './calc-blocks'
import { isMixedOpValid } from './calc-mixed'
import { enumerateFinite } from './calc-finite'
import { CALC_FEATURES } from './calc-features'

const DEFAULT_QUESTION_COUNT = 20
export const MAX_SESSION_QUESTION_COUNT = 200

export function clampSessionQuestionCount(count: number): number {
  if (!Number.isFinite(count)) return DEFAULT_QUESTION_COUNT
  return Math.min(MAX_SESSION_QUESTION_COUNT, Math.max(1, Math.floor(count)))
}

/**
 * The number of questions a daily session will generate from the persisted
 * settings. Keep every UI target/progress display aligned with this function.
 */
export function calcPlannedQuestionCount(settings: Pick<CalcSettings, 'lastCount' | 'countMode' | 'selectedBlocks' | 'mixedOps'>): number {
  const requested =
    settings.lastCount > 0 ? clampSessionQuestionCount(settings.lastCount) : DEFAULT_QUESTION_COUNT
  if (settings.countMode === 'auto') return requested
  return calcExpandedQuestionCount(settings, requested)
}

/** Actual base-session estimate after enforcing one question per configured source. */
export function calcExpandedQuestionCount(settings: Pick<CalcSettings, 'selectedBlocks' | 'mixedOps'>, targetCount: number): number {
  const sourceCount =
    settings.selectedBlocks.filter((block) => blockById(block.id) != null).length +
    settings.mixedOps.filter((operation) => operation.enabled && isMixedOpValid(operation)).length
  return Math.max(clampSessionQuestionCount(targetCount), sourceCount || 1)
}

/**
 * Allocate a session total from percentage weights. Every configured source is
 * guaranteed at least one question; when the requested total is smaller than
 * the source count, the returned sum intentionally exceeds the request.
 */
export function allocatePercentages(count: number, percentages: number[]): number[] {
  const sourceCount = percentages.length
  if (sourceCount === 0) return []

  const requested = Math.max(1, Math.floor(count))
  if (requested <= sourceCount) return new Array<number>(sourceCount).fill(1)
  const weights = percentages.map((value) =>
    Number.isFinite(value) && value > 0 ? value : 1,
  )
  const weightTotal = weights.reduce((sum, value) => sum + value, 0)
  const ideals = weights.map((weight) => (requested * weight) / weightTotal)
  const allocation = ideals.map((ideal) => Math.max(1, Math.floor(ideal)))
  let allocated = allocation.reduce((sum, value) => sum + value, 0)

  if (allocated < requested) {
    const order = ideals
      .map((ideal, index) => ({ index, remainder: ideal - Math.floor(ideal) }))
      .sort((a, b) => b.remainder - a.remainder)
    let cursor = 0
    while (allocated < requested) {
      allocation[order[cursor % sourceCount].index] += 1
      allocated += 1
      cursor += 1
    }
  } else if (allocated > requested) {
    const order = ideals
      .map((ideal, index) => ({ index, excess: allocation[index] - ideal }))
      .sort((a, b) => b.excess - a.excess)
    let cursor = 0
    while (allocated > requested) {
      const candidate = order[cursor % sourceCount].index
      if (allocation[candidate] > 1) {
        allocation[candidate] -= 1
        allocated -= 1
      }
      cursor += 1
    }
  }

  return allocation
}

/** Estimate before loading history. Manual percentages cannot transfer unused
 * slots. In auto mode only a fully finite selection has a fixed upper bound. */
export function calcPreviewQuestionCount(settings: CalcSettings, requested: number): number {
  const target = calcExpandedQuestionCount(settings, requested)
  if (!CALC_FEATURES.sessionDedupe) return target
  const blocks = settings.selectedBlocks.filter((item) => blockById(item.id))
  const mixed = settings.mixedOps.filter((op) => op.enabled && isMixedOpValid(op))
  if (!blocks.length) return target
  const pools = blocks.map(({ id }) => constrainedSignatures(blockById(id)!) ?? enumerateFinite(id))
  const auto = settings.countMode === 'auto'
  if (auto && (mixed.length || pools.some((pool) => !pool.length) ||
      (settings.adaptiveExpansionEnabled && CALC_FEATURES.adaptiveProgression))) return target
  const quotas = allocatePercentages(target, [...blocks, ...mixed].map((item) => item.count))
  const unique = new Set<string>()
  let finite = 0
  let open = 0
  for (const [i, quota] of quotas.entries()) {
    const pool = pools[i]
    if (!pool?.length) open += quota
    else {
      finite += Math.min(quota, pool.length)
      for (const signature of pool) unique.add(signature)
    }
  }
  return auto ? Math.min(target, unique.size) : open + Math.min(finite, unique.size)
}
