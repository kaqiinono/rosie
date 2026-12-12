import type { CalcLevel, CalcPresentationKey, CalcProblemState, QuestionAttempt } from '@rosie/core'
import { nextMasteryTransition } from './calc-mastery'
import { CALC_FEATURES } from './calc-features'

const RECENT_CAP = 10

// Keep the last independent evidence available even after many repeated
// corrections or weekly checks. The complete chronology lives in question_log.
function recentWithAttempt(previous: QuestionAttempt[], attempt: QuestionAttempt): QuestionAttempt[] {
  const recent = [...previous, attempt]
  while (recent.length > RECENT_CAP) {
    let discard = recent.findIndex((a) => a.evidenceKind === 'makeup')
    if (discard < 0 && recent.filter((a) => a.evidenceKind === 'recall').length > 5) {
      discard = recent.findIndex((a) => a.evidenceKind === 'recall')
    }
    recent.splice(Math.max(0, discard), 1)
  }
  return recent
}

export function applyAttempt(
  prev: CalcProblemState,
  attempt: QuestionAttempt,
  withinLimit: boolean,
  sessionNo: number,
  today: string,
  /** 作答时的展示模式；记录到证据上，限时放宽已在上游 withinLimit 中体现。 */
  presentationKey?: CalcPresentationKey,
): CalcProblemState {
  const repeated = prev.recentResults.some((a) => a.sessionNo === sessionNo && a.date === today)
  const attemptWithLimit: QuestionAttempt = {
    ...attempt,
    evidenceKind: repeated ? 'makeup' : attempt.evidenceKind,
    withinLimit,
    sessionNo,
    date: today,
    ...(presentationKey ? { presentationKey } : {}),
  }
  const nextRecent = recentWithAttempt(prev.recentResults, attemptWithLimit)
  const nextAttemptCount = prev.attemptCount + 1

  const makeup = attemptWithLimit.evidenceKind === 'makeup'
  const transition = CALC_FEATURES.masteryV2 || makeup
    ? nextMasteryTransition(prev, nextRecent, attemptWithLimit)
    : {
        proficiency: attempt.correct
          ? Math.min(5, prev.proficiency + (withinLimit ? 1 : 0))
          : Math.max(0, prev.proficiency - 2),
        consecutiveCorrect: attempt.correct && withinLimit ? prev.consecutiveCorrect + 1 : 0,
        consecutiveWrong: attempt.correct ? 0 : prev.consecutiveWrong + 1,
        status:
          attempt.correct && withinLimit && prev.consecutiveCorrect >= 2
            ? ('mastered' as const)
            : ('active' as const),
      }

  return {
    ...prev,
    proficiency: transition.proficiency,
    attemptCount: nextAttemptCount,
    appearanceCount: prev.appearanceCount + 1,
    recentResults: nextRecent,
    status: transition.status,
    consecutiveWrong: transition.consecutiveWrong,
    consecutiveCorrect: transition.consecutiveCorrect,
    lastWithinLimit: makeup ? prev.lastWithinLimit : withinLimit,
    updatedAt: new Date().toISOString(),
  }
}

export function defaultProblemState(signature: string, level: CalcLevel): CalcProblemState {
  return {
    signature,
    level,
    proficiency: 0,
    attemptCount: 0,
    needsRemediation: false,
    appearanceCount: 0,
    recentResults: [],
    status: 'active',
    consecutiveWrong: 0,
    consecutiveCorrect: 0,
    lastWithinLimit: null,
    updatedAt: new Date().toISOString(),
  }
}
