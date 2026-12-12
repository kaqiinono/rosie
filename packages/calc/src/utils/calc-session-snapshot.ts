/**
 * Calc mid-session pending via @rosie/core practicePending (localStorage + cloud).
 */
import type {
  CalcLevel,
  CalcMode,
  CalcPresentationKey,
  CalcQuestion,
  CalcTimingMode,
  QuestionLogEntry,
} from '@rosie/core'
import {
  clearLocalPending,
  clearPendingEverywhere,
  mirrorResolvedPending,
  readLocalPending,
  resolvePending,
  writeLocalPending,
  type PracticePendingEnvelope,
} from '@rosie/core'
import { todayStr } from '@rosie/core'
import { diagnose } from './calc-diagnose'

export const CALC_SESSION_SNAPSHOT_VERSION = 1
export const CALC_PENDING_KIND = 'calc' as const

export type CalcAttemptStatSnapshot = {
  signature: string
  level: CalcLevel
  isChallenge: boolean
  firstTryCorrect: boolean
  finallyCorrect: boolean
  wasMistake: boolean
  timeMs: number
  withinLimit: boolean
  evidenceKind?: 'independent' | 'makeup' | 'recall'
  sourceBlockId?: string
  sourceMixedOpId?: string
  display?: string
  presentationKey?: CalcPresentationKey
}

export type CalcSessionSnapshot = {
  version: number
  date: string
  mode: CalcMode
  /** Stable key for drill / mistakes sessions; task scope for embedded homework; null for standalone daily. */
  drillKey: string | null
  questions: CalcQuestion[]
  idx: number
  wrongQueue: CalcQuestion[]
  plannedCount: number
  maxRetry: number
  coinsTotal: number
  streak: number
  maxStreak: number
  /** Legacy v1 fields; new snapshots derive both from questionLog. */
  attemptsLog?: CalcAttemptStatSnapshot[]
  questionTimesMs?: number[]
  questionLog: QuestionLogEntry[]
  startedAtIso: string
  startedTsMs: number
  /**
   * Active practice time accumulated before the current run. `startedTsMs` restarts
   * on resume, so the hours a stashed session spends idle are not billed as practice.
   */
  carriedElapsedMs?: number
  timingMode: CalcTimingMode
  bonusSec: number
  drillTargetSignatures: string[]
  /** Stable across local/cloud resume and future settlement retries. */
  idempotencyKey?: string
}

function newIdempotencyKey(): string {
  return crypto.randomUUID()
}

export function ensureCalcSettlementIdentity(snap: CalcSessionSnapshot): CalcSessionSnapshot {
  return snap.idempotencyKey ? snap : { ...snap, idempotencyKey: newIdempotencyKey() }
}

/** Upgrade in-flight v1 snapshots without discarding a child's unfinished round. */
export function settlementLogFromSnapshot(snap: CalcSessionSnapshot): QuestionLogEntry[] {
  let settledIndex = 0
  return snap.questionLog.flatMap((entry, questionIndex) => {
    // The pending first miss, if any, is restored separately as a retry.
    if (entry.finallyOk === undefined) return []
    const legacy = snap.attemptsLog?.[settledIndex++]
    const question = snap.questions[questionIndex]
    return [
      {
        ...entry,
        level: entry.level ?? legacy?.level ?? question?.level,
        isChallenge: entry.isChallenge ?? legacy?.isChallenge ?? question?.isChallenge,
        finalMs: entry.finalMs ?? legacy?.timeMs ?? entry.ms,
        errorTag:
          entry.errorTag ??
          (entry.finallyOk === false && question
            ? diagnose(question, entry.finalAnswer ?? '')
            : undefined),
      },
    ]
  })
}

/** A child may exit during the retry prompt or the final answer banner.
 * Retain the first miss once and never ask for an already settled answer. */
export function resumeCalcRound(snap: CalcSessionSnapshot) {
  const log = settlementLogFromSnapshot(snap)
  const pending = snap.questionLog.at(-1)
  const retry = !!pending && pending.finallyOk === undefined && !pending.ok &&
    pending.signature === snap.questions[snap.idx]?.signature && pending.level !== undefined &&
    !!pending.evidenceKind && !!pending.presentationKey
  const next = Math.max(snap.idx, log.length)
  const drain = next === snap.questions.length && snap.wrongQueue.length > 0
  const questions = drain ? [...snap.questions, ...snap.wrongQueue] : snap.questions
  return {
    questions,
    log: retry ? [...log, pending] : log,
    retry,
    idx: Math.min(next, questions.length - 1),
    completed: next >= questions.length,
    wrongQueue: drain ? [] : snap.wrongQueue,
  }
}

function drillKeyFromParams(
  drill: string | null,
  blockId: string | null,
  mode: CalcMode,
): string | null {
  if (mode === 'mistakes') return 'mistakes'
  if (!drill) return null
  if (drill === 'weak-formulas') return 'weak-formulas'
  if ((drill === 'breakthrough' || drill === 'coverage') && blockId) return `${drill}:${blockId}`
  return drill
}

export function calcSessionDrillKey(
  mode: CalcMode,
  drill: string | null,
  blockId: string | null,
): string | null {
  return drillKeyFromParams(drill, blockId, mode)
}

export function calcPendingScopeKey(mode: CalcMode, drillKey: string | null): string {
  return drillKey ? `${mode}:${drillKey}` : mode
}

function isValidCalcSnap(snap: unknown): snap is CalcSessionSnapshot {
  if (!snap || typeof snap !== 'object') return false
  const s = snap as CalcSessionSnapshot
  return (
    s.version === CALC_SESSION_SNAPSHOT_VERSION &&
    Array.isArray(s.questions) &&
    Array.isArray(s.questionLog) &&
    s.questions.length > 0 &&
    typeof s.idx === 'number' &&
    s.idx >= 0 &&
    s.idx < s.questions.length &&
    // A task can resume at its first question without bypassing standalone prep.
    ((typeof s.drillKey === 'string' && s.drillKey.startsWith('task:')) || s.idx > 0 ||
      s.questionLog.length > 0 ||
      (Array.isArray(s.attemptsLog) && s.attemptsLog.length > 0))
  )
}

export function wrapCalcEnvelope(
  snap: CalcSessionSnapshot,
): PracticePendingEnvelope<CalcSessionSnapshot> {
  const identified = ensureCalcSettlementIdentity(snap)
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    date: todayStr(),
    stash: { ...identified, date: todayStr() },
  }
}

export function writeCalcSessionSnapshot(userId: string | null | undefined, snap: CalcSessionSnapshot): void {
  const scope = calcPendingScopeKey(snap.mode, snap.drillKey)
  writeLocalPending(userId, CALC_PENDING_KIND, scope, wrapCalcEnvelope(snap))
}

export function clearCalcSessionSnapshot(userId: string | null | undefined, mode: CalcMode, drillKey: string | null): void {
  clearLocalPending(userId, CALC_PENDING_KIND, calcPendingScopeKey(mode, drillKey))
}

export async function clearCalcPendingEverywhere(
  userId: string | null | undefined,
  mode: CalcMode,
  drillKey: string | null,
  sessionId?: string,
): Promise<void> {
  const scope = calcPendingScopeKey(mode, drillKey)
  const local = readLocalPending<CalcSessionSnapshot>(userId, CALC_PENDING_KIND, scope, todayStr(), true)
  if (sessionId && local?.stash.idempotencyKey && local.stash.idempotencyKey !== sessionId) return
  await clearPendingEverywhere(userId, CALC_PENDING_KIND, scope, local?.savedAt)
}

/** Local-only read (sync). Prefer resolveCalcSessionSnapshot when user is known. */
export function readCalcSessionSnapshot(
  userId: string | null | undefined,
  mode: CalcMode,
  drillKey: string | null,
  today = todayStr(),
): CalcSessionSnapshot | null {
  const env = readLocalPending<CalcSessionSnapshot>(
    userId,
    CALC_PENDING_KIND,
    calcPendingScopeKey(mode, drillKey),
    today,
  )
  if (!env || !isValidCalcSnap(env.stash)) {
    if (env) clearCalcSessionSnapshot(userId, mode, drillKey)
    return null
  }
  if (env.stash.mode !== mode || (env.stash.drillKey ?? null) !== (drillKey ?? null)) {
    clearCalcSessionSnapshot(userId, mode, drillKey)
    return null
  }
  const identified = ensureCalcSettlementIdentity(env.stash)
  if (identified !== env.stash) writeCalcSessionSnapshot(userId, identified)
  return identified
}

export async function resolveCalcSessionSnapshot(
  userId: string | null | undefined,
  mode: CalcMode,
  drillKey: string | null,
): Promise<CalcSessionSnapshot | null> {
  const env = await resolvePending<CalcSessionSnapshot>(
    userId,
    CALC_PENDING_KIND,
    calcPendingScopeKey(mode, drillKey),
  )
  if (!env || !isValidCalcSnap(env.stash)) return null
  if (env.stash.mode !== mode || (env.stash.drillKey ?? null) !== (drillKey ?? null)) return null
  // Mirror winning snapshot to local for fast next open.
  const identified = ensureCalcSettlementIdentity(env.stash)
  const identifiedEnv = { ...env, stash: identified }
  mirrorResolvedPending(userId, CALC_PENDING_KIND, calcPendingScopeKey(mode, drillKey), identifiedEnv)
  return identified
}
