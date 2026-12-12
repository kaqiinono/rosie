import { createUserSessionStore, supabase } from '@rosie/core'
import type { CalcAnswer, CalcCategory, CalcMistake, CalcProblemState, ErrorTag } from '@rosie/core'
import { signatureToDisplay } from './calc-ast'
import { restoreInverseDisplay } from './calc-inverse'
import { replayQuestion } from './calc-question-replay'

interface RemediationRow {
  signature: string
  level: number
  block_id: string | null
  mixed_op_id: string | null
  needs_remediation: boolean
  updated_at: string | null
  last_wrong_at: string | null
  last_wrong_session_no: number | null
  last_error_tag: string | null
  last_user_answer: string | null
  last_answer_json: CalcAnswer | null
  remediation_correct_count: number
}

function categoryFromState(r: RemediationRow): CalcCategory {
  if (r.mixed_op_id) return 'mixed'
  return /^(frac:)?(mul|div)\(/.test(r.signature) ? 'muldiv' : 'addsub'
}

function rowToMistake(r: RemediationRow): CalcMistake | null {
  const level = r.level === 99 ? 'C' : r.level
  // Old decimal and remainder questions can share a signature. The original
  // answer format is authoritative even when a later session changed block_id.
  const answer = r.last_answer_json ?? replayQuestion({
    signature: r.signature,
    blockId: r.block_id ?? undefined,
    mixedOpId: r.mixed_op_id ?? undefined,
    level,
  })?.answer
  if (!answer) return null
  const inverse = answer.kind === 'int' ? restoreInverseDisplay(r.signature, answer) : null
  return {
    signature: r.signature,
    display: inverse ?? `${signatureToDisplay(r.signature)} = ?`,
    answer,
    sourceBlockId: r.block_id ?? undefined,
    sourceMixedOpId: r.mixed_op_id ?? undefined,
    updatedAt: r.updated_at ?? r.last_wrong_at ?? '',
    level,
    category: categoryFromState(r),
    lastWrongAt: r.last_wrong_at ?? '',
    consecutiveCorrect: r.remediation_correct_count,
    resolved: !r.needs_remediation,
    sessionNo: r.last_wrong_session_no ?? undefined,
    userAnswer: r.last_user_answer ?? undefined,
    errorTag: (r.last_error_tag as ErrorTag | null) ?? null,
  }
}

export function mistakeFromProblemState(state: CalcProblemState): CalcMistake | null {
  if (!state.lastWrongAt) return null
  return rowToMistake({
    signature: state.signature,
    level: state.level === 'C' ? 99 : state.level,
    block_id: state.blockId ?? null,
    mixed_op_id: state.mixedOpId ?? null,
    needs_remediation: state.needsRemediation ?? false,
    updated_at: state.updatedAt,
    last_wrong_at: state.lastWrongAt,
    last_wrong_session_no: state.lastWrongSessionNo ?? null,
    last_error_tag: state.lastErrorTag ?? null,
    last_user_answer: state.lastUserAnswer ?? null,
    last_answer_json: state.lastAnswerJson ?? null,
    remediation_correct_count: state.remediationCorrectCount ?? 0,
  })
}

async function fetchCalcMistakes(userId: string): Promise<CalcMistake[]> {
  const mistakes: CalcMistake[] = []
  const pageSize = 500
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from('calc_problem_state')
      .select(
        'signature,level,block_id,mixed_op_id,needs_remediation,updated_at,last_wrong_at,last_wrong_session_no,last_error_tag,last_user_answer,last_answer_json,remediation_correct_count',
      )
      .eq('user_id', userId)
      .not('last_wrong_at', 'is', null)
      .order('last_wrong_at', { ascending: false })
      .order('signature')
      .range(offset, offset + pageSize - 1)
    if (error) throw error
    for (const row of data) {
      const mistake = rowToMistake(row as RemediationRow)
      if (mistake) mistakes.push(mistake)
    }
    if (data.length < pageSize) return mistakes
  }
}

export const calcMistakesStore = createUserSessionStore<CalcMistake[]>('calc_remediation_projection', {
  fetch: fetchCalcMistakes,
  empty: [],
})
