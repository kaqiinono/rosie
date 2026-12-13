import type { CalcSessionSummaryRow } from '../hooks/useCalcDaily'
import { calcPlannedQuestionCount } from './calc-planned-question-count'
import { normalizeMixedOps, normalizeSelectedBlocks, storedCalcSources, type StoredCalcSources } from './calc-settings-normalize'

export function storedCalcTarget(row: (StoredCalcSources & { count_mode: 'auto' | 'manual' | null; last_count: number }) | null) {
  const sources = storedCalcSources(row ?? { selected_blocks: null, mixed_ops: null })
  return calcPlannedQuestionCount({
    lastCount: row?.last_count ?? 0,
    countMode: row?.count_mode ?? 'auto',
    selectedBlocks: normalizeSelectedBlocks(sources.selectedBlocks),
    mixedOps: normalizeMixedOps(sources.mixedOps),
  })
}

export function todayProgressFromSummaries(
  sessions: CalcSessionSummaryRow[],
  today: string,
): { todayProblems: number; todayCorrect: number } {
  let todayProblems = 0
  let todayCorrect = 0
  for (const s of sessions) {
    if (s.date !== today) continue
    todayProblems += (s.correct_count ?? 0) + (s.retry_count ?? 0) + (s.wrong_count ?? 0)
    todayCorrect += (s.correct_count ?? 0) + (s.retry_count ?? 0)
  }
  return { todayProblems, todayCorrect }
}
