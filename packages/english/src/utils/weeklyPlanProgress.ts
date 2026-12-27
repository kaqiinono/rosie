import { exchangeDayCodes, exchangeSessionCodes } from './englishQuizCodec'
import type {
  WeekDayProgress,
  WeekCompletion,
  EnglishWeeklyReport,
  WeeklyPlanSessionStash,
  WeeklyPlan,
} from '@rosie/core'
import { clearLocalPending, businessDate, practicePendingLocalKey, readLocalPending, todayStr, writeLocalPending } from '@rosie/core'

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
    (o.phase === 'study' || o.phase === 'quiz') &&
    typeof o.selectedDate === 'string' &&
    typeof o.subTask === 'string' &&
    typeof o.studyIdx === 'number' &&
    Array.isArray(o.words) &&
    Array.isArray(o.quizQs) &&
    typeof o.curQ === 'number' &&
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

export function pickBestPendingSnapshot(
  userId: string | null | undefined,
  planId: string | undefined,
  cloud?: WeeklyPlanSessionStash | null,
  dailyAssignment?: string,
  allowEarlier = false,
): WeeklyPlanSessionStash | null {
  if (!userId) return null
  const cached = loadLocalSessionSnapshot(userId, planId, allowEarlier)
  const local = cached && matchesAssignment(cached.dailyAssignment, dailyAssignment) ? cached : null
  const cloudValid =
    cloud && isValidSessionStash(cloud) && (allowEarlier || isStashFromToday(cloud)) &&
    matchesAssignment(cloud.dailyAssignment, dailyAssignment) ? cloud : null
  if (!local && !cloudValid) return null
  if (!local) return cloudValid
  if (!cloudValid) return local
  return Date.parse(cloudValid.savedAt) > Date.parse(local.savedAt) ? cloudValid : local
}

// Older adaptive rounds could offer unused A/B questions after dictation.
// Rebuild only untouched rounds. Never change the question indices of an answer.
export function resumablePlanSession(plan: WeeklyPlan, snap: WeeklyPlanSessionStash | null) {
  if (!snap || plan.practice?.mode !== 'adaptive' || snap.phase !== 'quiz' ||
    snap.curQ !== 0 || snap.quizResults.length || snap.starsAwarded) return snap
  const choices = new Set(snap.quizQs
    .filter(q => q.kind === 'consolidate' && (q.type === 'A' || q.type === 'B'))
    .map(q => q.key))
  if (choices.size && Object.values(plan.progress).some(day =>
    day.wordAttempts?.some(a => a.task === 'C' && choices.has(a.key)))) return null
  return snap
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
