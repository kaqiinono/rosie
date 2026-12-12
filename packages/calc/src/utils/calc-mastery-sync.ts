import { refreshSessionStore, supabase } from '@rosie/core'
import type { CalcLevel, CalcMistake, CalcProblemState, CalcQuestion, ErrorTag } from '@rosie/core'
import { MASTERY_STREAK_K } from './calc-effective-limit'
import { applyAttempt, defaultProblemState } from './calc-apply-attempt'
import { recordRemediationCorrect, recordRemediationWrong } from './calc-remediation'
import { CALC_FEATURES } from './calc-features'
import { calcMistakesStore, mistakeFromProblemState } from './calc-mistakes-store'
import {
  calcProblemStateStore,
  problemStateToRow,
  type ProblemStateRecord,
} from './calc-problem-state-store'

export type { ProblemStateRecord }

/** Unresolved mistakes after reconciling against problem_state (deadlock-safe). */
export function unresolvedMistakes(
  mistakes: CalcMistake[],
  states: Map<string, CalcProblemState> | ProblemStateRecord,
): CalcMistake[] {
  const get = (sig: string) => (states instanceof Map ? states.get(sig) : states[sig])
  return mistakes.filter((m) => {
    if (m.resolved) return false
    const st = get(m.signature)
    if (st?.status === 'mastered' && !st.needsRemediation) return false
    return true
  })
}

/**
 * Pure reconcile: fix hanging !resolved when state is mastered, or demote
 * mastered when a newer wrong exists (lastWrongAt > updatedAt).
 */
export function reconcileMistakesAndStates(
  mistakes: CalcMistake[],
  states: ProblemStateRecord,
): { mistakes: CalcMistake[]; states: ProblemStateRecord; dirtySignatures: string[] } {
  const nextMistakes = mistakes.map((m) => ({ ...m }))
  const nextStates: ProblemStateRecord = { ...states }
  const dirty = new Set<string>()

  for (let i = 0; i < nextMistakes.length; i++) {
    const m = nextMistakes[i]
    if (m.resolved) continue
    const st = nextStates[m.signature]
    if (!st || st.status !== 'mastered') continue

    if (m.lastWrongAt > st.updatedAt) {
      nextStates[m.signature] = demoteFromMastered(st)
      dirty.add(m.signature)
    } else if (!st.needsRemediation) {
      nextMistakes[i] = {
        ...m,
        consecutiveCorrect: Math.max(m.consecutiveCorrect, MASTERY_STREAK_K),
        resolved: true,
      }
      dirty.add(m.signature)
    }
  }

  return { mistakes: nextMistakes, states: nextStates, dirtySignatures: [...dirty] }
}

/** Cross-session repair (reconcile 3b): no applyAttempt runs, so the -2 lives here. */
function demoteFromMastered(prev: CalcProblemState): CalcProblemState {
  return {
    ...prev,
    consecutiveCorrect: 0,
    proficiency: Math.max(0, prev.proficiency - 2),
    status: 'active',
    updatedAt: new Date().toISOString(),
  }
}

/**
 * In-session wrong answer: reset streak / pull out of mastered, but do NOT
 * touch proficiency — the session-finish fold (applyAttempt) is the single
 * owner of the -2 penalty, otherwise one wrong answer costs -4.
 */
export function pullBackFromMastered(prev: CalcProblemState): CalcProblemState {
  return {
    ...prev,
    consecutiveCorrect: 0,
    status: 'active',
    updatedAt: new Date().toISOString(),
  }
}

export type MasteryMutation =
  | {
      kind: 'mistake_added'
      question: CalcQuestion
      sessionNo: number
      userAnswer?: string
      errorTag?: ErrorTag | null
    }
  | {
      kind: 'mistake_correct'
      signature: string
      sessionNo: number
      level: CalcLevel
    }
  | {
      kind: 'main_path_states'
      states: CalcProblemState[]
      sessionNo: number
    }
  | {
      kind: 'reconcile'
    }

type RemoteWrite = () => Promise<unknown>

/**
 * Single side-effect entry: plan → dual patchSessionData (same stack, no await) → remote.
 */
export async function applyMasterySideEffects(
  userId: string,
  mutation: MasteryMutation,
): Promise<void> {
  const prevMistakes = calcMistakesStore.getSessionData(userId) ?? []
  const prevStates = calcProblemStateStore.getSessionData(userId) ?? {}

  let nextMistakes = prevMistakes
  let nextStates: ProblemStateRecord = { ...prevStates }
  const remoteWrites: RemoteWrite[] = []

  if (mutation.kind === 'reconcile') {
    const r = reconcileMistakesAndStates(prevMistakes, prevStates)
    nextMistakes = r.mistakes
    nextStates = r.states
    for (const sig of r.dirtySignatures) {
      const st = nextStates[sig]
      if (st) {
        remoteWrites.push(async () => {
          await supabase
            .from('calc_problem_state')
            .upsert(problemStateToRow(st, userId), { onConflict: 'user_id,signature' })
        })
      }
    }
  } else if (mutation.kind === 'mistake_added') {
    const q = mutation.question
    const now = new Date().toISOString()
    const prev = nextStates[q.signature] ?? defaultProblemState(q.signature, q.level)
    nextStates[q.signature] = recordRemediationWrong(
      {
        ...pullBackFromMastered(prev),
        blockId: q.sourceBlockId ?? prev.blockId,
        mixedOpId: q.sourceMixedOpId ?? prev.mixedOpId,
      },
      {
        at: now,
        sessionNo: mutation.sessionNo,
        userAnswer: mutation.userAnswer,
        answer: q.answer,
        display: q.display,
        errorTag: mutation.errorTag,
      },
    )
    const st = nextStates[q.signature]
    const mistake = mistakeFromProblemState(st)
    if (mistake) {
      nextMistakes = [mistake, ...prevMistakes.filter((m) => m.signature !== q.signature)]
    }
    remoteWrites.push(async () => {
      await supabase
        .from('calc_problem_state')
        .upsert(problemStateToRow(st, userId), { onConflict: 'user_id,signature' })
    })
  } else if (mutation.kind === 'mistake_correct') {
    const existing = prevMistakes.find((m) => m.signature === mutation.signature)
    if (!existing) return
    const prev =
      nextStates[mutation.signature] ?? defaultProblemState(mutation.signature, mutation.level)
    nextStates[mutation.signature] = {
      ...recordRemediationCorrect(prev),
      updatedAt: new Date().toISOString(),
    }
    const st = nextStates[mutation.signature]
    const remediated = mistakeFromProblemState(st)
    if (remediated) {
      nextMistakes = prevMistakes.map((m) => m.signature === mutation.signature ? remediated : m)
    }
    remoteWrites.push(async () => {
      if (st) {
        await supabase
          .from('calc_problem_state')
          .upsert(problemStateToRow(st, userId), { onConflict: 'user_id,signature' })
      }
    })
  } else if (mutation.kind === 'main_path_states') {
    const mistakesBySignature = new Map(nextMistakes.map((mistake) => [mistake.signature, mistake]))
    for (const s of mutation.states) {
      nextStates[s.signature] = s
      const mistake = mistakeFromProblemState(s)
      if (mistake) mistakesBySignature.set(s.signature, mistake)
      else mistakesBySignature.delete(s.signature)
    }
    nextMistakes = [...mistakesBySignature.values()].sort((a, b) =>
      b.lastWrongAt.localeCompare(a.lastWrongAt),
    )
    remoteWrites.push(async () => {
      const rows = mutation.states.map((st) => problemStateToRow(st, userId))
      await supabase.from('calc_problem_state').upsert(rows, { onConflict: 'user_id,signature' })
    })
  }

  // A bounded selection is never a full-store snapshot. patchSessionData would
  // otherwise mark an idle slot ready and hide every formula outside this round.
  const mistakesStatus = calcMistakesStore.getSnapshot(userId).status
  const statesStatus = calcProblemStateStore.getSnapshot(userId).status
  if (mistakesStatus === 'ready') calcMistakesStore.patchSessionData(userId, () => nextMistakes)
  if (statesStatus === 'ready') calcProblemStateStore.patchSessionData(userId, () => nextStates)

  if (!CALC_FEATURES.unifiedSettlement) {
    await Promise.all(remoteWrites.map((w) => w().catch(() => undefined)))
  }
  // An in-flight initial read could still be from before the transaction.
  if (mistakesStatus === 'loading') {
    void refreshSessionStore(calcMistakesStore.storeKey, userId).catch(() => undefined)
  }
  if (statesStatus === 'loading') {
    void refreshSessionStore(calcProblemStateStore.storeKey, userId).catch(() => undefined)
  }
}

export function foldAttempts(
  prev: CalcProblemState,
  attempts: { correct: boolean; timeMs: number; withinLimit: boolean }[],
  sessionNo: number,
  today: string,
): CalcProblemState {
  let state = prev
  for (const a of attempts) {
    state = applyAttempt(state, a, a.withinLimit, sessionNo, today)
  }
  return state
}
