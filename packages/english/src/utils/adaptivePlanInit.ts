import type { AdaptivePlanWordProgress } from './adaptivePlanTypes'
import { adaptiveBoxStage } from './adaptivePlanStages'
import { initialPlanProgress, type WordProgress } from './planQuestionPairs'

export function adaptiveLevel(row?: AdaptivePlanWordProgress): WordProgress {
  // Legacy snapshots carry only the one-based scheduling box.
  return row?.levelState ?? { ...initialPlanProgress(), level: adaptiveBoxStage(row?.boxIndex).level }
}

/** Project the shared level without spending a new-word slot or changing a completed plan. */
export function withAdaptiveLevel(
  row: AdaptivePlanWordProgress, state = adaptiveLevel(), frozen = false,
): AdaptivePlanWordProgress {
  if (row.archivedAt || row.status === 'MASTERED') return row
  const current = { ...row, levelState: state, targetBox: null }
  if (frozen || state.level === 5) {
    return { ...current, status: 'LEARNING_PENDING', boxIndex: 5, activationPending: false }
  }
  if (row.status === 'LEARNING' || (row.status === 'LEARNING_PENDING' && row.boxIndex === 5)) {
    return { ...current, status: 'LEARNING', boxIndex: state.level + 1 }
  }
  // Old target boxes can still order the intake queue. activateWord uses
  // levelState for placement, regardless of that legacy scheduling priority.
  if (row.status === 'LEARNING_PENDING' && row.targetBox) return { ...row, levelState: state }
  return { ...current, status: 'NOT_STARTED', boxIndex: null }
}
