import { exchangeDayCodes, exchangePracticeCodes, exchangeSessionCodes } from './englishQuizCodec'
import { serializePlanDataForSupabase } from './weeklyPlanPayload'
import { configuredDayWords } from './english-helpers'
import { configuredQuestionStage } from './configuredEnglishPlan'
import type {
  WeekDayProgress,
  WeekCompletion,
  EnglishWeeklyReport,
  WeeklyPlanSessionStash,
  WeeklyPlan,
} from '@rosie/core'
import { clearLocalPending, businessDate, practicePendingLocalKey, readLocalPending, todayStr, weeklyAssignmentKey, writeLocalPending } from '@rosie/core'

/** Embedded in `weekly_plans.progress_data` JSON; never a valid YYYY-MM-DD date. */
export const WEEKLY_PLAN_STORAGE_META_KEY = '__rosie_wk' as const
export const WEEKLY_PLAN_SESSION_META_KEY = '__rosie_session' as const

type StoredMetaV1 = { v: 1; completedAt: string; report: EnglishWeeklyReport }

function isStoredMetaV1(x: unknown): x is StoredMetaV1 {
  if (x === null || typeof x !== 'object' || Array.isArray(x)) return false
  const o = x as Record<string, unknown>
  return (
    o.v === 1 &&
    typeof o.completedAt === 'string' &&
    o.report !== null &&
    typeof o.report === 'object' &&
    !Array.isArray(o.report)
  )
}

export function isValidSessionStash(x: unknown): x is WeeklyPlanSessionStash {
  if (x === null || typeof x !== 'object' || Array.isArray(x)) return false
  const o = x as Partial<WeeklyPlanSessionStash>
  return (
    o.version === 3 &&
    typeof o.savedAt === 'string' &&
    Number.isFinite(Date.parse(o.savedAt)) &&
    (o.dailyAssignment === undefined || typeof o.dailyAssignment === 'string') &&
    (o.phase === 'study' || o.phase === 'quiz') &&
    typeof o.selectedDate === 'string' &&
    typeof o.subTask === 'string' &&
    typeof o.studyIdx === 'number' &&
    Array.isArray(o.words) &&
    Array.isArray(o.quizQs) &&
    typeof o.curQ === 'number' &&
    (o.completedSpelling === undefined || typeof o.completedSpelling === 'string') &&
    (o.completedAnswer === undefined || typeof o.completedAnswer === 'boolean') &&
    Array.isArray(o.quizResults)
  )
}

export function weeklySessionStorageKey(userId: string, planId: string): string {
  return practicePendingLocalKey(userId, 'english_weekly', planId)
}

/**
 * Stashes only resume on the day they were saved. These used to live in sessionStorage,
 * where the tab lifetime was an implicit TTL; in localStorage a Thursday session would
 * otherwise auto-restore days later and complete Thursday's day with today's score.
 */
function isStashFromToday(stash: WeeklyPlanSessionStash, today = todayStr()): boolean {
  const saved = new Date(stash.savedAt)
  if (Number.isNaN(saved.getTime())) return false
  return businessDate(saved) === today
}

export function loadLocalSessionSnapshot(
  userId: string | null | undefined, planId: string | undefined, allowEarlier = false,
): WeeklyPlanSessionStash | null {
  if (!userId || !planId) return null
  const env = readLocalPending<WeeklyPlanSessionStash>(userId, 'english_weekly', planId, todayStr(), allowEarlier)
  if (!env || !isValidSessionStash(env.stash)) return null
  if (!allowEarlier && !isStashFromToday(env.stash)) {
    clearLocalPending(userId, 'english_weekly', planId, env.savedAt)
    return null
  }
  return exchangeSessionCodes(env.stash)
}

/** Resume and the homepage backup now share a single account-owned copy. */
export function writeLocalSessionSnapshot(
  userId: string | null | undefined, planId: string, stash: WeeklyPlanSessionStash,
): void {
  if (!userId || !planId) return
  writeLocalPending(userId, 'english_weekly', planId, {
    version: 1,
    savedAt: stash.savedAt,
    date: businessDate(new Date(stash.savedAt)),
    stash: exchangeSessionCodes(stash),
  })
}

export function clearLocalSessionSnapshot(
  userId: string | null | undefined, planId: string | undefined, expectedSavedAt?: string,
): void {
  if (planId) clearLocalPending(userId, 'english_weekly', planId, expectedSavedAt)
}

export function planAssignmentKey(plan: WeeklyPlan) {
  return weeklyAssignmentKey(serializePlanDataForSupabase(plan))
}

export function planSessionKeys(plan: WeeklyPlan, date: string) {
  const index = plan.days.findIndex(day => day.date === date)
  if (index < 0) return new Set<string>()
  if (!plan.practice) return new Set(plan.days.slice(0, index + 1).flatMap(day => day.newWordKeys))
  const { required, preview } = configuredDayWords(plan, date)
  return new Set([...required, ...preview])
}

/** Older configured rounds recorded only the preview schedule. Check their actual slots too. */
export function sessionMatchesPlan(plan: WeeklyPlan, snap: WeeklyPlanSessionStash) {
  const keys = planSessionKeys(plan, snap.selectedDate)
  if (!keys.size || [...snap.words, ...snap.quizQs, ...snap.quizResults].some(item => !keys.has(item?.key))) return false
  if (snap.dailyAssignment?.startsWith('{')) return snap.dailyAssignment === planAssignmentKey(plan)
  const ids = plan.dailyWordEntryIds ? [plan.dailyWordEntryIds] : []
  if (plan.practice) return matchesAssignment(snap.dailyAssignment, JSON.stringify([
    plan.days.map(day => [day.date, day.newWordKeys.filter(key => plan.wordKinds?.[key] === 'preview')]),
    exchangePracticeCodes(plan.practice), plan.wordKinds, plan.dailyLessonModes, ...ids,
  ]))
  if (plan.planKind === 'daily') return matchesAssignment(snap.dailyAssignment, JSON.stringify([
    plan.weekStart, [...keys].sort(),
    Object.entries(plan.dailyLessonModes ?? {}).sort(([a], [b]) => a.localeCompare(b)), ...ids,
  ]))
  return !snap.dailyAssignment
}

export function discardChangedPlanDraft(userId: string, plan: WeeklyPlan, readStarted = Date.now()) {
  if (!plan.id) return
  const local = readLocalPending(userId, 'english_weekly', plan.id, todayStr(), true)
  if (!local || local.awaitingSettlement || Date.parse(local.savedAt) > readStarted || !isValidSessionStash(local.stash)) return
  // A previously acknowledged copy can have been cleared or settled on another device.
  if ((!plan.pendingSession && local.syncedAt === local.savedAt) || !sessionMatchesPlan(plan, local.stash)) {
    clearLocalSessionSnapshot(userId, plan.id, local.savedAt)
  }
}

// JSONB may reorder wordKinds and dailyWordEntryIds after a correction.
// Keep the order of days and questions, but compare lookup maps by content.
function matchesAssignment(saved: string | undefined, current: string | undefined) {
  if (!current || saved === current) return true
  if (!saved) return false
  function normalized(raw: string) {
    const parts: unknown = JSON.parse(raw)
    if (!Array.isArray(parts)) return null
    // A daily plan stores its word keys as a sorted set.
    if (typeof parts[0] === 'string' && Array.isArray(parts[1])) parts[1].sort()
    return JSON.stringify(parts, (_key, value: unknown) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
        : value,
    )
  }
  try {
    const expected = normalized(current)
    return expected !== null && normalized(saved) === expected
  } catch {
    return false
  }
}

/** Configured rounds commit exactly one attempt per slot, in question order. */
export function matchesPlanAnswers(
  questions: WeeklyPlanSessionStash['quizQs'],
  results: WeeklyPlanSessionStash['quizResults'],
  expected = questions.length,
) {
  if (!questions.length || results.length !== expected || expected > questions.length) return false
  const ids = new Set<string>()
  return results.every(({ key, correct, planAttempt }, index) => {
    const slot = questions[index]
    if (!planAttempt?.id || ids.has(planAttempt.id) || typeof correct !== 'boolean') return false
    ids.add(planAttempt.id)
    return key === slot.key && planAttempt.key === key && planAttempt.correct === correct &&
      planAttempt.task === configuredQuestionStage(slot) &&
      planAttempt.pair?.id === slot.pair?.id && planAttempt.pair?.position === slot.pair?.position
  })
}

export function incompletePlanDraft(plan: WeeklyPlan, snap: WeeklyPlanSessionStash | null) {
  if (!plan.practice || snap?.phase !== 'quiz') return false
  const committed = Boolean(snap.completedSpelling) || snap.completedAnswer !== undefined
  return !Number.isInteger(snap.curQ) || snap.curQ < 0 || snap.curQ >= snap.quizQs.length ||
    !matchesPlanAnswers(snap.quizQs, snap.quizResults, snap.curQ + (committed ? 1 : 0))
}

export function pickBestPendingSnapshot(
  userId: string | null | undefined,
  planId: string | undefined,
  cloud?: WeeklyPlanSessionStash | null,
  plan?: WeeklyPlan | string,
  allowEarlier = typeof plan === 'object' && Boolean(plan.practice),
): WeeklyPlanSessionStash | null {
  if (!userId) return null
  const cached = loadLocalSessionSnapshot(userId, planId, allowEarlier)
  const valid = (snap: WeeklyPlanSessionStash) => typeof plan === 'object'
    ? sessionMatchesPlan(plan, snap) : matchesAssignment(snap.dailyAssignment, plan)
  const local = cached && valid(cached) ? cached : null
  const cloudValid =
    cloud && isValidSessionStash(cloud) && (allowEarlier || isStashFromToday(cloud)) &&
    valid(cloud) ? cloud : null
  if (!local && !cloudValid) return null
  if (!local) return cloudValid
  if (!cloudValid) return local
  // An older client could save the cursor before restoring its answers.
  // Never resurrect another round or a deliberate return to study.
  if (typeof plan === 'object' && local.rewardRoundId && local.rewardRoundId === cloudValid.rewardRoundId &&
    local.selectedDate === cloudValid.selectedDate && local.phase === 'quiz' && cloudValid.phase === 'quiz') {
    const localBroken = incompletePlanDraft(plan, local)
    if (localBroken !== incompletePlanDraft(plan, cloudValid)) return localBroken ? cloudValid : local
  }
  return Date.parse(cloudValid.savedAt) > Date.parse(local.savedAt) ? cloudValid : local
}

// Already answered rounds retain their question order, results and reward IDs.
export function resumablePlanSession(plan: WeeklyPlan, snap: WeeklyPlanSessionStash | null) {
  if (plan.practice && snap?.phase === 'study' && !snap.dailyAssignment?.startsWith('{') &&
    !snap.studyIdx && !snap.quizResults.length && !snap.starsAwarded) return null
  if (!snap || plan.practice?.mode !== 'adaptive' || snap.phase !== 'quiz' ||
    snap.curQ !== 0 || snap.quizResults.length || snap.starsAwarded) return snap
  return snap.quizQs.every(question => question.pair) ? snap : null
}

function exchangeProgress(progress: Record<string, WeekDayProgress>) {
  return Object.fromEntries(Object.entries(progress).map(([date, day]) => [date, exchangeDayCodes(day)]))
}

export function decodeWeeklyPlanProgress(
  raw: unknown,
): {
  progress: Record<string, WeekDayProgress>
  weekCompletion: WeekCompletion | undefined
  pendingSession: WeeklyPlanSessionStash | undefined
} {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return { progress: {}, weekCompletion: undefined, pendingSession: undefined }
  }
  const o = raw as Record<string, unknown>
  const metaRaw = o[WEEKLY_PLAN_STORAGE_META_KEY]
  const sessionRaw = o[WEEKLY_PLAN_SESSION_META_KEY]
  const {
    [WEEKLY_PLAN_STORAGE_META_KEY]: _m,
    [WEEKLY_PLAN_SESSION_META_KEY]: _s,
    ...rest
  } = o
  const pendingSession = isValidSessionStash(sessionRaw) ? exchangeSessionCodes(sessionRaw) : undefined
  const progress = exchangeProgress(rest as Record<string, WeekDayProgress>)
  if (isStoredMetaV1(metaRaw)) {
    return {
      progress,
      weekCompletion: { completedAt: metaRaw.completedAt, report: metaRaw.report },
      pendingSession,
    }
  }
  return {
    progress,
    weekCompletion: undefined,
    pendingSession,
  }
}

export function encodeWeeklyPlanProgress(
  progress: Record<string, WeekDayProgress>,
  weekCompletion: WeekCompletion | undefined,
  pendingSession?: WeeklyPlanSessionStash | null,
): Record<string, unknown> {
  const out: Record<string, unknown> = exchangeProgress(progress)
  if (weekCompletion) {
    out[WEEKLY_PLAN_STORAGE_META_KEY] = { v: 1, ...weekCompletion } satisfies StoredMetaV1
  }
  if (pendingSession && isValidSessionStash(pendingSession)) {
    out[WEEKLY_PLAN_SESSION_META_KEY] = exchangeSessionCodes(pendingSession)
  }
  return out
}
