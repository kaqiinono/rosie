import { businessDate, calendarDayDiff } from '@rosie/core/calendar'
import type { CalcProblemState, CalcProblemStatus, QuestionAttempt } from '@rosie/core'
import type { LearningStatus } from './calc-coverage'
import { isIndependentEvidence, isMasteryEvidence } from './calc-evidence'

export interface MasteryTransition {
  proficiency: number
  consecutiveCorrect: number
  consecutiveWrong: number
  status: CalcProblemStatus
  learningStatus: LearningStatus
}

// Old strategy counters could reuse an ordinal on another day.
function sessionKey(attempt: QuestionAttempt): string | undefined {
  return attempt.sessionNo === undefined ? undefined : `${attempt.date ?? ''}/${attempt.sessionNo}`
}

function isFluent(independent: QuestionAttempt[]): boolean {
  const latestFour = independent.slice(-4)
  const latestTwo = independent.slice(-2)
  const correctInFour = latestFour.filter((attempt) => attempt.correct).length
  const sessions = new Set(
    latestFour.map(sessionKey).filter((value) => value !== undefined),
  )
  return (
    latestFour.length >= 3 &&
    correctInFour >= 3 &&
    latestTwo.length === 2 &&
    latestTwo.every((attempt) => attempt.correct && attempt.withinLimit === true) &&
    sessions.size >= 2
  )
}

/** Only independent first attempts establish fluency. A failed check starts a new cycle. */
function milestones(attempts: QuestionAttempt[]) {
  const independent: QuestionAttempt[] = []
  const seenSessions = new Set<string>()
  let fluent = false
  let mastered = false
  let recovering = false
  let lastPracticeDay: string | undefined
  for (const attempt of attempts) {
    if (!isMasteryEvidence(attempt)) continue
    const key = sessionKey(attempt)
    if (key !== undefined) {
      if (seenSessions.has(key)) continue
      seenSessions.add(key)
    }
    const recall = attempt.evidenceKind === 'recall'
    if ((!attempt.correct || attempt.withinLimit !== true) && (fluent || recall)) {
      independent.length = 0
      fluent = false
      mastered = false
      recovering = true
      continue
    }
    if (isIndependentEvidence(attempt)) {
      independent.push(attempt)
      lastPracticeDay = attempt.date
      fluent = isFluent(independent)
      if (fluent) recovering = false
    } else if (fluent && lastPracticeDay && attempt.date && attempt.date > lastPracticeDay) {
      mastered = true
    }
  }
  return { fluent, mastered, recovering }
}

export function learningStatusFromEvidence(
  state: Pick<
    CalcProblemState,
    'appearanceCount' | 'recentResults' | 'status' | 'proficiency' | 'consecutiveWrong'
  >,
): LearningStatus {
  if (state.appearanceCount <= 0) return 'unseen'
  const recent = state.recentResults
  const latest = recent.findLast(isMasteryEvidence)
  const hasV2 = recent.some(
    (attempt) => attempt.sessionNo !== undefined || attempt.date !== undefined,
  )
  const { fluent, mastered, recovering } = milestones(recent)
  if (recovering || (state.status === 'review' && !fluent)) return 'review-due'
  const regressed =
    state.status === 'lagging' || state.consecutiveWrong > 0 || latest?.correct === false
  if (regressed) {
    return fluent || state.proficiency >= 3 || state.status === 'mastered'
      ? 'review-due'
      : 'learning'
  }
  if (mastered || state.status === 'mastered') return 'mastered'
  if (fluent) return 'fluent'
  if (!hasV2 && state.proficiency >= 4 && recent.length >= 3) return 'fluent'
  return 'learning'
}

/** YYYY-MM-DD values represent calendar days, independent of DST or the local time of day. */
export function isRecallDue(state: CalcProblemState, today: string): boolean {
  if (state.needsRemediation) return false
  const status = learningStatusFromEvidence(state)
  if (status !== 'fluent' && status !== 'mastered') return false
  const lastDay = state.recentResults.findLast(isMasteryEvidence)?.date ?? businessDate(state.updatedAt)
  const days = calendarDayDiff(lastDay, today)
  return days >= (status === 'mastered' ? 7 : 1)
}

export function nextMasteryTransition(
  previous: CalcProblemState,
  recentResults: QuestionAttempt[],
  attempt: QuestionAttempt,
): MasteryTransition {
  if (!isMasteryEvidence(attempt)) {
    return {
      proficiency: previous.proficiency,
      consecutiveCorrect: previous.consecutiveCorrect,
      consecutiveWrong: previous.consecutiveWrong,
      status: previous.status,
      learningStatus: learningStatusFromEvidence(previous),
    }
  }
  let proficiency = previous.proficiency
  let consecutiveCorrect = previous.consecutiveCorrect ?? 0
  let consecutiveWrong = previous.consecutiveWrong
  let status: CalcProblemStatus = previous.status === 'forced' ? 'forced' : 'active'

  if (attempt.correct && attempt.withinLimit) {
    consecutiveWrong = 0
    proficiency = Math.min(5, proficiency + 1)
    consecutiveCorrect += 1
    // Keep an existing verified mastery after its early evidence ages out of the window.
    if (previous.status === 'mastered') status = 'mastered'
  } else if (attempt.correct) {
    consecutiveWrong = 0
    consecutiveCorrect = 0
    proficiency = Math.max(0, proficiency - 1)
    status = 'lagging'
  } else {
    proficiency = Math.max(0, proficiency - 2)
    consecutiveWrong += 1
    consecutiveCorrect = 0
    if (previous.status === 'mastered' || previous.status === 'review') status = 'review'
  }

  const provisional = {
    ...previous,
    appearanceCount: previous.appearanceCount + 1,
    recentResults,
    proficiency,
    consecutiveWrong,
    status,
  }
  const learningStatus = learningStatusFromEvidence(provisional)
  if (learningStatus === 'mastered') status = 'mastered'
  else if (learningStatus === 'review-due' && status !== 'lagging') status = 'review'

  return { proficiency, consecutiveCorrect, consecutiveWrong, status, learningStatus }
}
