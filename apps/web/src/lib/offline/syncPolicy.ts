import type { OfflineOperation } from './store'

export class OfflineConflict extends Error {}

// Preserve order only for operations that share mutable state.
export function operationGroup(item: OfflineOperation): string {
  switch (item.kind) {
    case 'calc': return 'calc' // one running revision per account
    case 'tree': return 'tree:' + item.stepId
    case 'math': return 'math:' + item.planId + ':' + item.day
    case 'english': return 'english:' + item.round.planId + ':' + item.day
  }
}

export const relatedStores: Record<OfflineOperation['kind'], string[]> = {
  calc: [], // settleOfflineCalc refreshes its own projections
  tree: ['time_tree'],
  english: ['weekly_plans', 'word_mastery'],
  math: ['math_weekly_plans', 'math_wrong', 'math_problem_practice_stats', 'math_practice_attempts_today'],
}
