/**
 * Adaptive-plan mid-session pending via @rosie/core practicePending.
 */
import {
  clearLocalPending,
  clearPendingEverywhere,
  mirrorResolvedPending,
  readLocalPending,
  resolvePending,
  writeLocalPending,
  type PracticePendingEnvelope,
} from '@rosie/core'
import type { SessionOutcome } from './adaptivePlanSettle'
import type { AdaptiveQuizSlot } from './adaptivePlanQuestions'
import { fromStoredQuizType } from './englishQuizCodec'
import { isPlanQuizType } from './englishQuestionTypes'

export const ADAPTIVE_SESSION_SNAPSHOT_VERSION = 2
export const ADAPTIVE_PENDING_KIND = 'english_adaptive' as const

export type AdaptiveSnapshotPhase = 'review' | 'study' | 'final' | 'boss' | 'boss_sink'

export type AdaptiveQuizSlotSnapshot = AdaptiveQuizSlot

export interface AdaptiveSessionSnapshot {
  version: number
  planId: string
  date: string
  logSessionId?: string
  rewardPass?: number
  startedAt?: string
  phase: AdaptiveSnapshotPhase
  mode?: 'normal' | 'boss'
  quizSlots: AdaptiveQuizSlotSnapshot[]
  /** Assisted words in the current pass; optional for older snapshots. */
  helpClicks?: Record<string, number>
  /** An interrupted correction must not turn into an independent first try. */
  miss?: { answer: string; final: boolean }
  completedSpelling?: string
  curQ: number
  score: number
  reviewCursor: number
  reviewDoneKeys: string[]
  studyIdx: number
  activationApplied: boolean
  newStudyDone: number
  starsAwarded: number
  roundActivateKeys: string[]
  roundReviewKeys: string[]
  reviewOutcomes: SessionOutcome[]
  finalOutcomes: SessionOutcome[]
  bossFirstPassOutcomes: SessionOutcome[]
  bossSinkOutcomes: SessionOutcome[]
  finalPassWrongKeys: string[]
  bossPassWrongKeys: string[]
  bossSinkWrongKeys: string[]
}

// Adaptive v1 had no letter gaps and stored textbook passages as D. V2
// keeps the runtime format, including generated masks, prompts and choices.
function upgradeSnapshotV1(snap: AdaptiveSessionSnapshot): AdaptiveSessionSnapshot {
  const upgradeOutcomes = (outcomes: SessionOutcome[]) =>
    outcomes.map(outcome => outcome.quizType == null
      ? outcome : { ...outcome, quizType: fromStoredQuizType(outcome.quizType) })
  return {
    ...snap,
    version: ADAPTIVE_SESSION_SNAPSHOT_VERSION,
    quizSlots: snap.quizSlots.map(slot => ({ ...slot, type: fromStoredQuizType(slot.type) })),
    reviewOutcomes: upgradeOutcomes(snap.reviewOutcomes),
    finalOutcomes: upgradeOutcomes(snap.finalOutcomes),
    bossFirstPassOutcomes: upgradeOutcomes(snap.bossFirstPassOutcomes),
    bossSinkOutcomes: upgradeOutcomes(snap.bossSinkOutcomes),
  }
}

function validSlot(slot: AdaptiveQuizSlot) {
  if (!slot || typeof slot.key !== 'string' || !isPlanQuizType(slot.type)) return false
  if (slot.spellingLevel != null && (!Number.isInteger(slot.spellingLevel) ||
      slot.spellingLevel < 1 || slot.spellingLevel > 6)) return false
  if (slot.type === 'E') return slot.passageSentence == null || typeof slot.passageSentence === 'string'
  if (slot.type !== 'D' && slot.type !== 'F') return true
  if (typeof slot.answer !== 'string' || !slot.answer || !Array.isArray(slot.options) ||
      !slot.options.length || !slot.options.every(option => typeof option === 'string')) return false
  return slot.type === 'D'
    ? typeof slot.mask === 'string' && slot.mask.length === slot.answer.length && slot.mask.includes('_')
    : typeof slot.prompt === 'string' && !!slot.prompt.trim() && slot.options.includes(slot.answer)
}

const PHASES: readonly AdaptiveSnapshotPhase[] = [
  'review',
  'study',
  'final',
  'boss',
  'boss_sink',
]

function decodeSnapshot(snap: unknown, planId: string): AdaptiveSessionSnapshot | null {
  if (!snap || typeof snap !== 'object') return null
  const s = snap as AdaptiveSessionSnapshot
  if (
    (s.version !== 1 && s.version !== ADAPTIVE_SESSION_SNAPSHOT_VERSION) ||
    s.planId !== planId ||
    !PHASES.includes(s.phase) ||
    (s.completedSpelling != null && typeof s.completedSpelling !== 'string') ||
    (s.miss != null && (typeof s.miss.answer !== 'string' || typeof s.miss.final !== 'boolean')) ||
    !Array.isArray(s.quizSlots) ||
    !Array.isArray(s.reviewOutcomes) ||
    !Array.isArray(s.finalOutcomes) ||
    !Array.isArray(s.bossFirstPassOutcomes) ||
    !Array.isArray(s.bossSinkOutcomes)
  ) return null
  try {
    const current = s.version === 1 ? upgradeSnapshotV1(s) : s
    if (!current.quizSlots.every(validSlot)) return null
    const lists = [current.reviewOutcomes, current.finalOutcomes, current.bossFirstPassOutcomes, current.bossSinkOutcomes]
    if (!lists.every(list => list.every(outcome => outcome &&
        (outcome.quizType == null || isPlanQuizType(outcome.quizType))))) return null
    return current
  } catch {
    // A corrupted slot or unknown quiz code must not block a new round.
    return null
  }
}

export function wrapAdaptiveEnvelope(
  snap: AdaptiveSessionSnapshot,
): PracticePendingEnvelope<AdaptiveSessionSnapshot> {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    date: snap.date,
    stash: snap,
  }
}

export function writeAdaptiveSessionSnapshot(userId: string | null | undefined, snap: AdaptiveSessionSnapshot): void {
  writeLocalPending(userId, ADAPTIVE_PENDING_KIND, snap.planId, wrapAdaptiveEnvelope(snap))
}

export function clearAdaptiveSessionSnapshot(userId: string | null | undefined, planId: string): void {
  clearLocalPending(userId, ADAPTIVE_PENDING_KIND, planId)
}

export async function clearAdaptivePendingEverywhere(
  userId: string | null | undefined,
  planId: string,
): Promise<void> {
  await clearPendingEverywhere(userId, ADAPTIVE_PENDING_KIND, planId)
}

export function readAdaptiveSessionSnapshot(
  userId: string | null | undefined,
  planId: string,
): AdaptiveSessionSnapshot | null {
  const env = readLocalPending<unknown>(userId, ADAPTIVE_PENDING_KIND, planId)
  const snapshot = decodeSnapshot(env?.stash, planId)
  if (env && !snapshot) clearAdaptiveSessionSnapshot(userId, planId)
  return snapshot
}

export async function resolveAdaptiveSessionSnapshot(
  userId: string | null | undefined,
  planId: string,
  options?: { readOnly?: boolean },
): Promise<AdaptiveSessionSnapshot | null> {
  const env = await resolvePending<unknown>(userId, ADAPTIVE_PENDING_KIND, planId)
  const snapshot = decodeSnapshot(env?.stash, planId)
  if (!options?.readOnly && env && snapshot) mirrorResolvedPending(userId, ADAPTIVE_PENDING_KIND, planId, env)
  return snapshot
}
