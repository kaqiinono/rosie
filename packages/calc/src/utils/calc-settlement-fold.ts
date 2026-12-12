import type { CalcProblemState, QuestionLogEntry } from '@rosie/core'
import { applyAttempt, defaultProblemState } from './calc-apply-attempt'
import { recordRemediationCorrect, recordRemediationWrong } from './calc-remediation'

/** Fold the immutable answer log once; only the touched signatures are submitted. */
export function foldCalcSettlement(
  log: QuestionLogEntry[],
  previous: Map<string, CalcProblemState>,
  sessionNo: number,
  today: string,
  recordMistakes: boolean,
): CalcProblemState[] {
  const changed = new Map<string, CalcProblemState>()
  const corrected = new Set<string>()

  for (const entry of log) {
    if (!entry.signature || entry.level === undefined || entry.finallyOk === undefined) {
      throw new Error('incomplete calc settlement log')
    }
    const prior =
      changed.get(entry.signature) ??
      previous.get(entry.signature) ??
      defaultProblemState(entry.signature, entry.level)
    // A retry can fix the final answer, but cannot turn a missed first attempt
    // into independent success. Repeated formulas only count as practice.
    const firstCorrect = entry.ok && entry.finallyOk
    const withinLimit = firstCorrect && entry.withinLimit === true
    let state = applyAttempt(
      prior,
      {
        correct: firstCorrect,
        timeMs: entry.ms,
        withinLimit,
        evidenceKind: changed.has(entry.signature) ? 'makeup' : entry.evidenceKind,
      },
      withinLimit,
      sessionNo,
      today,
      entry.presentationKey,
    )

    if (!entry.finallyOk && recordMistakes) {
      state = recordRemediationWrong(state, {
        at: state.updatedAt,
        sessionNo,
        userAnswer: entry.finalAnswer,
        answer: entry.answerJson,
        display: entry.display,
        errorTag: entry.errorTag,
      })
    } else if (!firstCorrect && state.needsRemediation) {
      state = { ...state, remediationCorrectCount: 0 }
    } else if (firstCorrect && state.needsRemediation && !corrected.has(entry.signature)) {
      corrected.add(entry.signature)
      state = recordRemediationCorrect(state)
    }

    if (entry.sourceBlockId || entry.sourceMixedOpId) {
      state.blockId = entry.sourceBlockId
      state.mixedOpId = entry.sourceMixedOpId
    }
    changed.set(entry.signature, state)
  }

  return [...changed.values()]
}
