import { createUserSessionStore, supabase } from '@rosie/core'
import type { CalcLevel, CalcProblemState, CalcProblemStatus, QuestionAttempt } from '@rosie/core'
import { defaultProblemState } from './calc-apply-attempt'
import { MASTERY_STREAK_K } from './calc-effective-limit'
import { reportFieldsOf } from './calc-report-facets'

export type ProblemStateRecord = Record<string, CalcProblemState>

export interface ProblemStateRow {
  signature: string
  level: number
  proficiency: number
  attempt_count: number
  appearance_count: number
  recent_results: QuestionAttempt[]
  status: CalcProblemStatus
  consecutive_wrong: number
  consecutive_correct?: number | null
  last_within_limit?: boolean | null
  updated_at: string
  block_id?: string | null
  mixed_op_id?: string | null
  needs_remediation?: boolean | null
  last_wrong_at?: string | null
  last_wrong_session_no?: number | null
  last_error_tag?: CalcProblemState['lastErrorTag']
  last_user_answer?: string | null
  last_answer_json?: CalcProblemState['lastAnswerJson']
  remediation_correct_count?: number | null
  applied_revision?: number | null
}

export const PROBLEM_STATE_SELECT_COLS =
  'signature,level,proficiency,attempt_count,appearance_count,recent_results,status,consecutive_wrong,consecutive_correct,last_within_limit,updated_at,block_id,mixed_op_id,needs_remediation,last_wrong_at,last_wrong_session_no,last_error_tag,last_user_answer,last_answer_json,remediation_correct_count,applied_revision'

/** On-load lazy grandfather — memory only; upsert on next settle. */
export function grandfatherInMemory(s: CalcProblemState): CalcProblemState {
  const needs =
    !s.needsRemediation &&
    !s.recentResults.some((a) => a.sessionNo !== undefined || a.date || a.evidenceKind) &&
    s.proficiency >= 4 &&
    s.attemptCount >= 3 &&
    (s.consecutiveCorrect ?? 0) === 0 &&
    s.status !== 'lagging'
  if (!needs) return s
  return {
    ...s,
    status: 'mastered',
    consecutiveCorrect: MASTERY_STREAK_K,
  }
}

export function rowToProblemState(r: ProblemStateRow): CalcProblemState {
  return grandfatherInMemory({
    signature: r.signature,
    level: r.level === 99 ? 'C' : r.level,
    proficiency: r.proficiency,
    attemptCount: r.attempt_count,
    appearanceCount: r.appearance_count,
    recentResults: Array.isArray(r.recent_results) ? r.recent_results : [],
    status: r.status,
    consecutiveWrong: r.consecutive_wrong,
    consecutiveCorrect: r.consecutive_correct ?? 0,
    lastWithinLimit: r.last_within_limit ?? null,
    updatedAt: r.updated_at,
    blockId: r.block_id ?? undefined,
    mixedOpId: r.mixed_op_id ?? undefined,
    needsRemediation: r.needs_remediation ?? false,
    lastWrongAt: r.last_wrong_at ?? null,
    lastWrongSessionNo: r.last_wrong_session_no ?? null,
    lastErrorTag: r.last_error_tag ?? null,
    lastUserAnswer: r.last_user_answer ?? null,
    lastAnswerJson: r.last_answer_json ?? null,
    remediationCorrectCount: r.remediation_correct_count ?? 0,
    appliedRevision: r.applied_revision ?? 0,
  })
}

export function levelToInt(level: CalcLevel): number {
  return level === 'C' ? 99 : level
}

export function problemStateToRow(s: CalcProblemState, userId: string) {
  return {
    user_id: userId,
    signature: s.signature,
    level: levelToInt(s.level),
    proficiency: s.proficiency,
    attempt_count: s.attemptCount,
    appearance_count: s.appearanceCount,
    recent_results: s.recentResults,
    status: s.status,
    consecutive_wrong: s.consecutiveWrong,
    consecutive_correct: s.consecutiveCorrect,
    last_within_limit: s.lastWithinLimit ?? null,
    updated_at: new Date().toISOString(),
    block_id: s.blockId ?? null,
    mixed_op_id: s.mixedOpId ?? null,
    needs_remediation: s.needsRemediation ?? false,
    last_wrong_at: s.lastWrongAt ?? null,
    last_wrong_session_no: s.lastWrongSessionNo ?? null,
    last_error_tag: s.lastErrorTag ?? null,
    last_user_answer: s.lastUserAnswer ?? null,
    last_answer_json: s.lastAnswerJson ?? null,
    remediation_correct_count: s.remediationCorrectCount ?? 0,
    applied_revision: s.appliedRevision ?? 0,
    ...reportFieldsOf(s),
  }
}

/** Read the actual formulas before settlement even if selection only saw a small candidate window. */
export async function fetchProblemStatesBySignatures(
  userId: string,
  signatures: string[],
): Promise<Map<string, CalcProblemState>> {
  const states = new Map<string, CalcProblemState>()
  const unique = [...new Set(signatures)]
  // PostgREST encodes the IN filter in the URL, including nested mixed-operation signatures.
  const batchSize = 40
  async function loadBatch(offset: number) {
    const { data, error } = await supabase
      .from('calc_problem_state')
      .select(PROBLEM_STATE_SELECT_COLS)
      .eq('user_id', userId)
      .in('signature', unique.slice(offset, offset + batchSize))
    if (error) throw error
    for (const row of data as ProblemStateRow[]) {
      states.set(row.signature, rowToProblemState(row))
    }
  }
  for (let offset = 0; offset < unique.length; offset += 3 * batchSize) {
    await Promise.all([offset, offset + batchSize, offset + 2 * batchSize]
      .filter((start) => start < unique.length).map(loadBatch))
  }
  return states
}

/** Weak-formula drills run across strategies and rotate least recently practised first. */
export async function fetchWeakFormulas(userId: string): Promise<Map<string, CalcProblemState>> {
  const { data, error } = await supabase
    .from('calc_problem_state')
    .select(PROBLEM_STATE_SELECT_COLS)
    .eq('user_id', userId)
    .or('needs_remediation.eq.true,status.in.(lagging,review,forced),consecutive_wrong.gt.0,and(proficiency.lte.2,attempt_count.gte.3)')
    .order('updated_at')
    .order('signature')
    .limit(200)
  if (error) throw error
  return new Map((data as ProblemStateRow[]).map((row) => [row.signature, rowToProblemState(row)]))
}

async function fetchAllProblemStates(userId: string): Promise<ProblemStateRecord> {
  const record: ProblemStateRecord = {}
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('calc_problem_state')
      .select(PROBLEM_STATE_SELECT_COLS)
      .eq('user_id', userId)
      .order('signature')
      .range(offset, offset + pageSize - 1)
    if (error) throw error
    for (const row of data as ProblemStateRow[]) {
      record[row.signature] = rowToProblemState(row)
    }
    if (data.length < pageSize) return record
  }
}

export const calcProblemStateStore = createUserSessionStore<ProblemStateRecord>(
  'calc_problem_states',
  {
    fetch: fetchAllProblemStates,
    empty: {},
  },
)

/** A separate bounded window lets fluent formulas get their first cross-day recall. */
export async function fetchRecallCandidates(
  userId: string,
  blockIds: string[],
  mixedOpIds: string[],
): Promise<CalcProblemState[]> {
  const limit = blockIds.length && mixedOpIds.length ? 100 : 200
  async function fetchScope(column: 'block_id' | 'mixed_op_id', ids: string[]) {
    if (!ids.length) return []
    const { data, error } = await supabase
      .from('calc_problem_state')
      .select(PROBLEM_STATE_SELECT_COLS)
      .eq('user_id', userId)
      .eq('needs_remediation', false)
      .or('report_fluent.eq.true,status.eq.mastered')
      .in(column, ids)
      .order('updated_at')
      .order('signature')
      .limit(limit)
    if (error) throw error
    return (data as ProblemStateRow[]).map(rowToProblemState)
  }
  const rows = await Promise.all([
    fetchScope('block_id', blockIds),
    fetchScope('mixed_op_id', mixedOpIds),
  ])
  const unique = new Map(rows.flat().map((state) => [state.signature, state] as const))
  return [...unique.values()].sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
}

export { defaultProblemState }
