'use client'

/**
 * Mid-session practice pending: localStorage (same device) + optional Supabase
 * (cross-device). Local writes are eager; cloud syncs on exit / background debounce
 * / explicit stash — not every answer.
 */
import { patchWeeklyPlanCloudProgress } from './weeklyPlanCloudProgress'
import { useCallback, useEffect, useRef } from 'react'
import { supabase } from './supabase'
import { businessDate, todayStr } from './constant'
import type { WeeklyPlanSessionStash } from './type'

export type PracticePendingKind =
  | 'calc'
  | 'chinese'
  | 'math'
  | 'english_adaptive'
  | 'english_weekly'

/** Envelope stored locally and in `practice_pending_sessions.stash`. */
export type PracticePendingEnvelope<T = unknown> = {
  version: number
  savedAt: string
  /** todayStr() — stale-day envelopes are discarded on read. */
  date: string
  stash: T
  /**
   * When equal to `savedAt`, this revision was successfully uploaded.
   * Cleared on every new local write so fresh progress shows as unsynced.
   */
  syncedAt?: string
  /** A finished attempt awaiting a server receipt must survive a date rollover. */
  awaitingSettlement?: boolean
}

/** Adaptive plans advance by completed rounds, so unfinished work never expires at midnight. */
function pendingPersistsAcrossDays(kind: PracticePendingKind, envelope: PracticePendingEnvelope): boolean {
  return kind === 'english_adaptive' || envelope.awaitingSettlement === true
}

export function isPendingUnsynced(env: PracticePendingEnvelope): boolean {
  return env.syncedAt !== env.savedAt
}

/** Same-tab + optional cross-listener refresh (homepage button + card badges). */
export const PRACTICE_PENDING_CHANGED_EVENT = 'rosie-practice-pending-changed'

export function notifyPracticePendingChanged(): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(PRACTICE_PENDING_CHANGED_EVENT))
}

export type TodayPlanSubjectKey = 'calc' | 'english' | 'math' | 'chinese'
export type TodayPlanSyncStatus = 'none' | 'synced' | 'unsynced'

export const PLAN_COMPLETION_EVENT = 'rosie-plan-completion'
export type PlanCompletionNotice = { userId: string; subject: TodayPlanSubjectKey; date: string }

/** After persistence only. The web app reconciles homework outside the practice save. */
export function notifyPlanCompletion(userId: string, subject: TodayPlanSubjectKey, date: string) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<PlanCompletionNotice>(PLAN_COMPLETION_EVENT, {
    detail: { userId, subject, date },
  }))
}

function kindToSubject(kind: PracticePendingKind): TodayPlanSubjectKey | null {
  if (kind === 'calc') return 'calc'
  if (kind === 'chinese') return 'chinese'
  if (kind === 'math') return 'math'
  if (kind === 'english_adaptive' || kind === 'english_weekly') return 'english'
  return null
}

/**
 * Chinese free practice scopes end with `|p=free`. Those must not light the
 * today-plan chinese card (continue href is roadmap-plan practice).
 */
export function isChineseFreePracticeScope(scopeKey: string): boolean {
  return /(?:^|\|)p=free(?:\||$)/.test(scopeKey)
}

/**
 * Math mid-exit scopes are per entry (`queue:plan`, `queue:sea`, …).
 * Today-plan card /「清除进度」only care about daily plan practice.
 * `active-queue` is the pre-split legacy slot (treated as plan until migrated).
 */
export function isMathTodayPlanScope(scopeKey: string): boolean {
  return scopeKey === 'queue:plan' || scopeKey === 'active-queue'
}

function emptySubjectSync(): Record<TodayPlanSubjectKey, TodayPlanSyncStatus> {
  return { calc: 'none', english: 'none', math: 'none', chinese: 'none' }
}

function bumpSubjectSync(
  map: Record<TodayPlanSubjectKey, TodayPlanSyncStatus>,
  subject: TodayPlanSubjectKey,
  unsynced: boolean,
): void {
  if (unsynced) {
    map[subject] = 'unsynced'
    return
  }
  if (map[subject] !== 'unsynced') map[subject] = 'synced'
}

type PracticeOwner = string | null | undefined
const LOCAL_PENDING_PREFIX = 'practice-pending:v2:'
const WEEKLY_SESSION_META_KEY = '__rosie_session'

function ownerPrefix(userId: string): string {
  return `${LOCAL_PENDING_PREFIX}${encodeURIComponent(userId)}:`
}

export function practicePendingLocalKey(userId: string, kind: PracticePendingKind, scopeKey: string): string {
  return `${ownerPrefix(userId)}${kind}:${scopeKey}`
}

function parseEnvelope<T>(raw: string | null): PracticePendingEnvelope<T> | null {
  if (!raw) return null
  try {
    const env = JSON.parse(raw) as PracticePendingEnvelope<T>
    return env && typeof env.version === 'number' && typeof env.savedAt === 'string' &&
      Number.isFinite(Date.parse(env.savedAt)) && typeof env.date === 'string' && env.stash != null ? env : null
  } catch {
    return null
  }
}

function storeEnvelope<T>(
  userId: string, kind: PracticePendingKind, scopeKey: string, envelope: PracticePendingEnvelope<T>,
): boolean {
  try {
    const key = practicePendingLocalKey(userId, kind, scopeKey)
    const existing = parseEnvelope(localStorage.getItem(key))
    if (existing && Date.parse(existing.savedAt) > Date.parse(envelope.savedAt)) return false
    localStorage.setItem(key, JSON.stringify(envelope))
    notifyPracticePendingChanged()
    return true
  } catch {
    return false
  }
}

/** Never infer ownership of a legacy draft from the account that happened to sign in.
 * Call only after loading that account's plan IDs from the server. */
export function migrateLegacyPlanPending(
  userId: string, kind: Exclude<PracticePendingKind, 'calc'>, planIds: readonly string[],
): void {
  if (!userId || !planIds.length || typeof window === 'undefined') return
  const plans = new Set(planIds)
  const prefix = `practice-pending:${kind}:`
  try {
    for (const key of Object.keys(localStorage)) {
      const weekly = kind === 'english_weekly' && key.startsWith('weekly_session_') && !key.startsWith('weekly_session_synced_')
      if (!weekly && !key.startsWith(prefix)) continue
      const scope = key.slice(weekly ? 'weekly_session_'.length : prefix.length)
      if (!scope) continue
      const raw = localStorage.getItem(key)
      let envelope: PracticePendingEnvelope | null
      if (weekly) {
        if (!raw || !plans.has(scope)) continue
        let stash: { savedAt?: string }
        try { stash = JSON.parse(raw) } catch { continue }
        const savedAt = stash?.savedAt
        if (!savedAt || !Number.isFinite(Date.parse(savedAt))) continue
        const syncedAt = localStorage.getItem(`weekly_session_synced_${scope}`) === savedAt ? savedAt : undefined
        envelope = { version: 1, savedAt, date: businessDate(new Date(savedAt)), stash, syncedAt }
      } else {
        envelope = parseEnvelope(raw)
      }
      if (!envelope) continue
      const stash = envelope.stash as { planId?: string; items?: { planAssignment?: { planStart?: string } }[] }
      if (kind === 'math') {
        if (!isMathTodayPlanScope(scope) || !Array.isArray(stash.items) || !stash.items.length ||
          !stash.items.every(item => plans.has(item?.planAssignment?.planStart ?? ''))) continue
      } else if (kind === 'chinese') {
        if (!stash.planId || !plans.has(stash.planId) || !scope.split('|').includes(`p=${stash.planId}`)) continue
      } else if (!plans.has(scope) || (kind === 'english_adaptive' && stash.planId !== scope)) continue

      const current = parseEnvelope(localStorage.getItem(practicePendingLocalKey(userId, kind, scope)))
      if ((!current || Date.parse(current.savedAt) < Date.parse(envelope.savedAt)) &&
        !storeEnvelope(userId, kind, scope, envelope)) continue
      if (localStorage.getItem(key) === raw) {
        localStorage.removeItem(key)
        if (weekly) localStorage.removeItem(`weekly_session_synced_${scope}`)
      }
    }
  } catch {
    // Leave legacy keys untouched if storage is unavailable.
  }
}

export function writeLocalPending<T>(
  userId: PracticeOwner, kind: PracticePendingKind, scopeKey: string, envelope: PracticePendingEnvelope<T>,
): void {
  if (!userId || !scopeKey || typeof window === 'undefined') return
  const { syncedAt: _ignored, ...rest } = envelope
  storeEnvelope(userId, kind, scopeKey, rest)
}

export function markLocalPendingSynced(
  userId: PracticeOwner, kind: PracticePendingKind, scopeKey: string, savedAt: string,
): void {
  if (!userId || !scopeKey || typeof window === 'undefined') return
  try {
    const key = practicePendingLocalKey(userId, kind, scopeKey)
    const env = parseEnvelope(localStorage.getItem(key))
    if (env?.savedAt !== savedAt) return
    localStorage.setItem(key, JSON.stringify({ ...env, syncedAt: savedAt }))
    notifyPracticePendingChanged()
  } catch {
    /* noop */
  }
}

export function readLocalPending<T>(
  userId: PracticeOwner, kind: PracticePendingKind, scopeKey: string, today = todayStr(), allowEarlier = false,
): PracticePendingEnvelope<T> | null {
  if (!userId || !scopeKey || typeof window === 'undefined') return null
  try {
    const key = practicePendingLocalKey(userId, kind, scopeKey)
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const env = parseEnvelope<T>(raw)
    if (env && (allowEarlier || pendingPersistsAcrossDays(kind, env) || env.date === today)) return env
    if (localStorage.getItem(key) === raw) clearLocalPending(userId, kind, scopeKey)
  } catch {
    /* noop */
  }
  return null
}

export function clearLocalPending(
  userId: PracticeOwner, kind: PracticePendingKind, scopeKey: string, expectedSavedAt?: string,
): void {
  if (!userId || !scopeKey || typeof window === 'undefined') return
  try {
    const key = practicePendingLocalKey(userId, kind, scopeKey)
    if (expectedSavedAt && parseEnvelope(localStorage.getItem(key))?.savedAt !== expectedSavedAt) return
    localStorage.removeItem(key)
    notifyPracticePendingChanged()
  } catch {
    /* noop */
  }
}

export async function upsertCloudPending<T>(
  userId: string,
  kind: PracticePendingKind,
  scopeKey: string,
  envelope: PracticePendingEnvelope<T>,
): Promise<void> {
  if (!userId || !scopeKey) throw new Error('请先登录。')
  const { error } = await supabase.from('practice_pending_sessions').upsert(
    {
      user_id: userId,
      kind,
      scope_key: scopeKey,
      stash: envelope as unknown as Record<string, unknown>,
      saved_at: envelope.savedAt,
    },
    { onConflict: 'user_id,kind,scope_key' },
  )
  if (error) throw error
}

export async function fetchCloudPending<T>(
  userId: string,
  kind: PracticePendingKind,
  scopeKey: string,
  today = todayStr(),
): Promise<PracticePendingEnvelope<T> | null> {
  if (!scopeKey) return null
  const { data, error } = await supabase
    .from('practice_pending_sessions')
    .select('stash, saved_at')
    .eq('user_id', userId)
    .eq('kind', kind)
    .eq('scope_key', scopeKey)
    .maybeSingle()
  if (error || !data) return null
  const env = data.stash as PracticePendingEnvelope<T> | null
  if (
    !env ||
    typeof env.savedAt !== 'string' ||
    typeof env.version !== 'number' ||
    (!pendingPersistsAcrossDays(kind, env) && env.date !== today) ||
    env.stash == null
  ) {
    // A read must never delete a newer draft that arrived while the request was in flight.
    return null
  }
  // Anything read back from the table is by definition already uploaded.
  return { ...env, syncedAt: env.savedAt }
}

export async function clearCloudPending(
  userId: string,
  kind: PracticePendingKind,
  scopeKey: string,
  through: string,
): Promise<void> {
  if (!userId || !scopeKey) return
  const { error } = await supabase
    .from('practice_pending_sessions')
    .delete()
    .eq('user_id', userId)
    .eq('kind', kind)
    .eq('scope_key', scopeKey)
    .lte('saved_at', through)
  if (error) throw error
}

export function pickBestPending<T>(
  local: PracticePendingEnvelope<T> | null,
  cloud: PracticePendingEnvelope<T> | null,
): PracticePendingEnvelope<T> | null {
  if (!local && !cloud) return null
  if (!local) return cloud
  if (!cloud) return local
  return Date.parse(cloud.savedAt) > Date.parse(local.savedAt) ? cloud : local
}

export async function resolvePending<T>(
  userId: string | null | undefined,
  kind: PracticePendingKind,
  scopeKey: string,
): Promise<PracticePendingEnvelope<T> | null> {
  if (!userId) return null
  const local = readLocalPending<T>(userId, kind, scopeKey)
  try {
    const cloud = await fetchCloudPending<T>(userId, kind, scopeKey)
    const current = readLocalPending<T>(userId, kind, scopeKey)
    if (current?.savedAt !== local?.savedAt) return current
    return pickBestPending(current, cloud)
  } catch {
    return local
  }
}

/**
 * Cache the envelope `resolvePending` picked so the next open is instant.
 *
 * Unlike `writeLocalPending` this keeps the revision marked as synced: it either
 * came from the cloud or was already the local copy, so flagging it unsynced would
 * make the homepage badge cry wolf and re-upload identical data.
 */
export function mirrorResolvedPending<T>(
  userId: PracticeOwner, kind: PracticePendingKind, scopeKey: string, envelope: PracticePendingEnvelope<T>,
): void {
  if (!userId || !scopeKey || typeof window === 'undefined') return
  storeEnvelope(userId, kind, scopeKey, envelope)
}

export async function clearPendingEverywhere(
  userId: PracticeOwner, kind: PracticePendingKind, scopeKey: string, expectedSavedAt?: string,
): Promise<void> {
  if (!userId) return
  const local = readLocalPending(userId, kind, scopeKey, todayStr(), true)
  const through = expectedSavedAt ?? local?.savedAt ?? new Date().toISOString()
  clearLocalPending(userId, kind, scopeKey, through)
  try {
    await clearCloudPending(userId, kind, scopeKey, through)
  } catch {
    /* A finished session should still close on a network failure. */
  }
}

export type SyncLocalPendingResult = {
  synced: number
  failed: number
  /** Distinct kinds that synced at least once */
  kinds: PracticePendingKind[]
}

type PendingRef = {
  kind: PracticePendingKind
  scopeKey: string
  envelope: PracticePendingEnvelope
  weekly?: { day: string; local: PracticePendingEnvelope | null; cloud?: WeeklyPlanSessionStash }
}

/** The weekly plan has a single cloud slot, even when the device has no copy. */
export function weeklyPendingForDay(
  userId: PracticeOwner, planId: string, day: string, stored?: WeeklyPlanSessionStash,
): PendingRef[] {
  if (!userId) return []
  const cached = readLocalPending<WeeklyPlanSessionStash>(userId, 'english_weekly', planId, day, true)
  const local = cached?.stash.selectedDate === day ? cached : null
  const cloud = stored?.selectedDate === day ? stored : undefined
  const envelope = pickBestPending(local, cloud ? {
    version: 1, date: day, savedAt: cloud.savedAt, syncedAt: cloud.savedAt, stash: cloud,
  } : null)
  if (!envelope) return []
  return [{ kind: 'english_weekly', scopeKey: planId, envelope: local?.awaitingSettlement ? local : envelope,
    weekly: { day, local, cloud } }]
}

function activePending(userId: PracticeOwner, today: string): PendingRef[] {
  if (!userId || typeof window === 'undefined') return []
  const prefix = ownerPrefix(userId)
  const entries: PendingRef[] = []
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(prefix)) continue
      const split = key.indexOf(':', prefix.length)
      if (split < 0 || split === key.length - 1) continue
      const kind = key.slice(prefix.length, split) as PracticePendingKind
      if (!kindToSubject(kind)) continue
      const envelope = parseEnvelope(localStorage.getItem(key))
      if (!envelope || (!pendingPersistsAcrossDays(kind, envelope) && envelope.date !== today)) continue
      entries.push({ kind, scopeKey: key.slice(split + 1), envelope })
    }
  } catch {
    /* Storage can be unavailable in private mode. */
  }
  return entries
}

export type LocalPendingCounts = { total: number; unsynced: number }

export function countLocalPendingSessions(userId: PracticeOwner, today = todayStr()): LocalPendingCounts {
  const entries = activePending(userId, today)
  return { total: entries.length, unsynced: entries.filter(item => isPendingUnsynced(item.envelope)).length }
}

function todayPlanEntries(userId: PracticeOwner, today: string) {
  return activePending(userId, today).filter(({ kind, scopeKey }) =>
    !(kind === 'chinese' && isChineseFreePracticeScope(scopeKey)) &&
    !(kind === 'math' && !isMathTodayPlanScope(scopeKey)))
}

export function getTodayPlanSyncStatus(
  userId: PracticeOwner, today = todayStr(),
): Record<TodayPlanSubjectKey, TodayPlanSyncStatus> {
  const map = emptySubjectSync()
  for (const { kind, envelope } of todayPlanEntries(userId, today)) {
    const subject = kindToSubject(kind)
    if (subject) bumpSubjectSync(map, subject, isPendingUnsynced(envelope))
  }
  return map
}

export function listTodayPendingForSubject(
  userId: PracticeOwner, subject: TodayPlanSubjectKey, today = todayStr(),
): PendingRef[] {
  return todayPlanEntries(userId, today).filter(item => kindToSubject(item.kind) === subject)
}

export function listTodayPendingBySubject(
  userId: PracticeOwner, today = todayStr(),
): Record<TodayPlanSubjectKey, PendingRef[]> {
  const grouped: Record<TodayPlanSubjectKey, PendingRef[]> = { calc: [], english: [], math: [], chinese: [] }
  for (const entry of todayPlanEntries(userId, today)) {
    const subject = kindToSubject(entry.kind)
    if (subject) grouped[subject].push(entry)
  }
  return grouped
}

/** Compare the persisted schedule, excluding display-only edits and JSONB key order. */
export function weeklyAssignmentKey(raw: unknown): string {
  const data = (Array.isArray(raw) ? { days: raw } : raw ?? {}) as Record<string, unknown>
  const { days, practice, wordKinds, dailyLessonModes, dailyWordEntryIds, previewLessonKeys } = data
  const lessons = (data.dailySelection as { lessons?: unknown } | undefined)?.lessons
  return JSON.stringify({ days, lessons, practice, wordKinds, dailyLessonModes, dailyWordEntryIds, previewLessonKeys },
    (_key, value: unknown) => value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0))
      : value)
}

/** Backups and explicit stashes both update only the session field. The compare
 * runs again inside every optimistic retry, after reading the latest row. */
export async function patchWeeklyPendingSession(
  userId: string, planId: string, stash: unknown | null, through: string,
): Promise<Record<string, unknown>> {
  const incoming = Date.parse(through)
  if (!Number.isFinite(incoming)) throw new Error('无效的备份时间。')
  const saved = await patchWeeklyPlanCloudProgress(userId, planId, (progress, planData) => {
    const assignment = (stash as WeeklyPlanSessionStash | null)?.dailyAssignment
    if (stash && readLocalPending(userId, 'english_weekly', planId, todayStr(), true)?.savedAt !== through) {
      throw new Error('本机暂存已清除或更新。')
    }
    if (assignment?.startsWith('{') && assignment !== weeklyAssignmentKey(planData)) {
      throw new Error('英语计划已修改，请重新打开练习。')
    }
    const current = progress[WEEKLY_SESSION_META_KEY] as { savedAt?: string } | undefined
    if (current?.savedAt && Date.parse(current.savedAt) > incoming) {
      throw new Error('另一台设备已有更新的练习进度。')
    }
    if (stash) return { ...progress, [WEEKLY_SESSION_META_KEY]: stash }
    if (!current) return null
    const next = { ...progress }
    delete next[WEEKLY_SESSION_META_KEY]
    return next
  })
  if (!saved) throw new Error('找不到这份英语计划。')
  return saved
}

// JSONB can reorder object keys. Equal timestamps alone don't prove the same
// answers are still present, especially after a cross-device restore.
function sameDraftData(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  return Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([key, value]) =>
    Object.prototype.hasOwnProperty.call(b, key) && sameDraftData(value, (b as Record<string, unknown>)[key]))
}

/** Only for explicit resets. Automatic settlement clears the acknowledged draft separately. */
async function clearConfirmedPending(userId: string, { kind, scopeKey, envelope, weekly }: PendingRef) {
  const key = practicePendingLocalKey(userId, kind, scopeKey)
  const changed = new Error('暂存已更新，请重新确认。')
  const checkLocal = () => {
    const local = parseEnvelope(localStorage.getItem(key))
    if (weekly && !weekly.local) {
      if ((local?.stash as WeeklyPlanSessionStash | undefined)?.selectedDate === weekly.day) throw changed
      return
    }
    const expected = weekly?.local ?? envelope
    if (!local || local.awaitingSettlement || expected.awaitingSettlement ||
      local.savedAt !== expected.savedAt || local.version !== expected.version || local.date !== expected.date ||
      !sameDraftData(local.stash, expected.stash)) throw changed
  }
  const through = Date.parse(envelope.savedAt)
  checkLocal()
  if (kind === 'english_weekly') {
    let firstSession: unknown
    const saved = await patchWeeklyPlanCloudProgress(userId, scopeKey, progress => {
      const session = progress[WEEKLY_SESSION_META_KEY] as { savedAt?: string; selectedDate?: string; awaitingSettlement?: boolean } | undefined
      if (!session) return null
      if (weekly && session.selectedDate !== weekly.day) return null
      if (weekly?.cloud && !sameDraftData(weekly.cloud, session)) throw changed
      // Retry unrelated plan edits only. A replacement session needs a fresh confirmation.
      firstSession ??= session
      const at = Date.parse(session.savedAt ?? '')
      if (session.awaitingSettlement || !sameDraftData(firstSession, session) || !Number.isFinite(at) || at > through ||
        (!weekly?.cloud && at === through && !sameDraftData(session, envelope.stash))) throw changed
      checkLocal()
      const next = { ...progress }
      delete next[WEEKLY_SESSION_META_KEY]
      return next
    })
    if (!saved) throw changed
  } else {
    // A missing backup is normal for a local-only draft. A read failure isn't.
    const { data, error } = await supabase.from('practice_pending_sessions').select('stash')
      .eq('user_id', userId).eq('kind', kind).eq('scope_key', scopeKey).maybeSingle()
    if (error) throw error
    if (data) {
      const cloud = data.stash as PracticePendingEnvelope | null
      const at = Date.parse(cloud?.savedAt ?? '')
      if (!cloud || cloud.awaitingSettlement || !Number.isFinite(at) || at > through ||
        (at === through && (cloud.date !== envelope.date || cloud.version !== envelope.version ||
          !sameDraftData(cloud.stash, envelope.stash)))) throw changed
      checkLocal()
      const removed = await supabase.from('practice_pending_sessions').delete()
        .eq('user_id', userId).eq('kind', kind).eq('scope_key', scopeKey)
        .eq('saved_at', cloud.savedAt)
        .or('stash->>awaitingSettlement.is.null,stash->>awaitingSettlement.eq.false')
        .select('scope_key').maybeSingle()
      if (removed.error || !removed.data) throw changed
    }
  }
  checkLocal()
  if (!weekly || weekly.local) localStorage.removeItem(key)
  notifyPracticePendingChanged()
}

export async function clearTodayPlanSubjectPending(
  userId: PracticeOwner, subject: TodayPlanSubjectKey, today = todayStr(), confirmed?: readonly PendingRef[],
): Promise<{ cleared: number; failed: number }> {
  let cleared = 0
  let failed = 0
  if (!userId) return { cleared, failed }
  const eligible = listTodayPendingForSubject(userId, subject, today)
  for (const entry of confirmed ?? eligible) {
    const weekly = subject === 'english' && entry.kind === 'english_weekly' && entry.weekly?.day === today
    if (entry.envelope.awaitingSettlement || (!weekly && !eligible.some(item => item.kind === entry.kind && item.scopeKey === entry.scopeKey))) {
      failed += 1
      continue
    }
    try {
      if (confirmed) {
        await clearConfirmedPending(userId, entry)
      } else {
        const { kind, scopeKey, envelope } = entry
        if (kind === 'english_weekly') {
          await patchWeeklyPendingSession(userId, scopeKey, null, envelope.savedAt)
        } else {
          await clearCloudPending(userId, kind, scopeKey, envelope.savedAt)
        }
        clearLocalPending(userId, kind, scopeKey, envelope.savedAt)
      }
      cleared += 1
    } catch {
      // Retain the local copy so the user can retry a failed reset.
      failed += 1
    }
  }
  return { cleared, failed }
}

export async function syncAllLocalPendingToCloud(userId: string): Promise<SyncLocalPendingResult> {
  let synced = 0
  let failed = 0
  const kinds = new Set<PracticePendingKind>()
  for (const { kind, scopeKey, envelope } of activePending(userId, todayStr())) {
    if (!isPendingUnsynced(envelope)) continue
    const current = readLocalPending(userId, kind, scopeKey)
    if (current?.savedAt !== envelope.savedAt || !isPendingUnsynced(current)) continue
    try {
      if (kind === 'english_weekly') {
        await patchWeeklyPendingSession(userId, scopeKey, envelope.stash, envelope.savedAt)
      } else {
        await upsertCloudPending(userId, kind, scopeKey, envelope)
      }
      markLocalPendingSynced(userId, kind, scopeKey, envelope.savedAt)
      synced += 1
      kinds.add(kind)
    } catch {
      failed += 1
    }
  }
  return { synced, failed, kinds: [...kinds] }
}

/** Local write + optional immediate cloud upsert. */
export async function persistPending<T>(opts: {
  userId?: string | null
  kind: PracticePendingKind
  scopeKey: string
  envelope: PracticePendingEnvelope<T>
  syncCloud?: boolean
}): Promise<void> {
  writeLocalPending(opts.userId, opts.kind, opts.scopeKey, opts.envelope)
  if (opts.syncCloud && opts.userId) {
    if (opts.kind === 'english_weekly') {
      await patchWeeklyPendingSession(opts.userId, opts.scopeKey, opts.envelope.stash, opts.envelope.savedAt)
    } else {
      await upsertCloudPending(opts.userId, opts.kind, opts.scopeKey, opts.envelope)
    }
    markLocalPendingSynced(opts.userId, opts.kind, opts.scopeKey, opts.envelope.savedAt)
  }
}

type LifecycleOpts<T> = {
  enabled: boolean
  userId: string | null | undefined
  kind: PracticePendingKind
  scopeKey: string
  getEnvelope: () => PracticePendingEnvelope<T> | null
  /** Background debounce before cloud sync (ms). Default 3000. */
  backgroundDebounceMs?: number
  /**
   * Custom cloud upsert (e.g. English weekly embeds in progress_data).
   * When set, replaces the default practice_pending_sessions upsert.
   */
  cloudUpsert?: (envelope: PracticePendingEnvelope<T>) => Promise<void>
}

/**
 * While `enabled`, on tab hide / pagehide: write localStorage and debounce cloud sync.
 * Call `flushCloudNow` on explicit exit / stash button.
 *
 * `flushCloudNow` never rejects — callers use it to gate navigation, and a
 * transient cloud failure must not trap the user inside a session. It resolves
 * `false` when the local write succeeded but the cloud copy did not.
 */
export function usePracticePendingLifecycle<T>(opts: LifecycleOpts<T>): {
  flushCloudNow: () => Promise<boolean>
  persistLocalNow: () => void
} {
  const {
    enabled,
    userId,
    kind,
    scopeKey,
    getEnvelope,
    backgroundDebounceMs = 3000,
    cloudUpsert,
  } = opts

  const getEnvelopeRef = useRef(getEnvelope)
  // eslint-disable-next-line react-hooks/refs
  getEnvelopeRef.current = getEnvelope
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const persistLocalNow = useCallback(() => {
    if (!enabled || !scopeKey || !userId) return null
    // Answer changes already persist a revision. Changing tabs must not give
    // an older answer sheet a new timestamp and overwrite a newer device.
    const local = readLocalPending<T>(userId, kind, scopeKey)
    if (local) return local
    const env = getEnvelopeRef.current()
    if (env) writeLocalPending(userId, kind, scopeKey, env)
    return env
  }, [enabled, userId, kind, scopeKey])

  const flushCloudNow = useCallback(async (): Promise<boolean> => {
    if (!enabled || !scopeKey) return true
    if (!userId) return false
    const env = persistLocalNow()
    if (!env || !isPendingUnsynced(env)) return true
    try {
      if (cloudUpsert) {
        await cloudUpsert(env)
      } else {
        await upsertCloudPending(userId, kind, scopeKey, env)
      }
    } catch {
      return false
    }
    markLocalPendingSynced(userId, kind, scopeKey, env.savedAt)
    return true
  }, [enabled, scopeKey, userId, kind, cloudUpsert, persistLocalNow])

  const scheduleBackgroundCloud = useCallback(() => {
    persistLocalNow()
    if (!userId) return
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      void flushCloudNow()
    }, backgroundDebounceMs)
  }, [persistLocalNow, userId, flushCloudNow, backgroundDebounceMs])

  useEffect(() => {
    if (!enabled) return

    const onVis = () => {
      if (document.visibilityState === 'hidden') scheduleBackgroundCloud()
    }
    // A debounced timer would never fire on unload — write locally, then try the
    // cloud immediately and let the browser deliver it if it can.
    const onPageHide = () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
      void flushCloudNow()
    }

    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onPageHide)
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [enabled, scheduleBackgroundCloud, persistLocalNow, flushCloudNow])

  return { flushCloudNow, persistLocalNow }
}
