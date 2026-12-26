/**
 * Chinese chars practice pending via @rosie/core practicePending.
 */
import type {
  CharPracticeFocus,
  PassageStep,
  PracticePhase,
  PracticeSessionPlan,
} from './chinese-chars-session-helpers'
import type { ChineseAnswerCounts } from './chineseRoadmapPlanTypes'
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

/** v5: drop snaps that baked MCQ options with the pre-hashSeed overflow bug (always-D). */
export const CHINESE_PRACTICE_SNAPSHOT_VERSION = 5
export const CHINESE_PENDING_KIND = 'chinese' as const

export type LessonTypeStats = Record<string, ChineseAnswerCounts>

export type ChinesePracticeSnapshot = {
  version: number
  date: string
  bookSlug: string
  scopeKey: string
  phase: PracticePhase
  cardIdx: number
  charQIdx: number
  phraseIdx: number
  poemIdx: number
  accIdx: number
  blankIdx: number
  passageLessonIdx: number
  passageStep: PassageStep
  passageBlankIdx: number
  pinyinWriteIdx: number
  /** v5 暂存的未结算数量沿用旧字段名，实际币种以结算回执为准。 */
  earnedMoons: number
  cloudKeys?: string[]
  legacyClouds?: number
  correctCounts: ChineseAnswerCounts
  plan: PracticeSessionPlan
  /** 记录存档时已暂停的内容，恢复时仅处理新增暂停。 */
  reviewHolds?: string[]
  /** Roadmap plan id when launched with ?planId= */
  planId?: string | null
  /** Per-lesson per-phase answer tallies for plan settle */
  byLessonStats?: Record<string, LessonTypeStats>
  sessionStartedAt?: string
  settlementFinishedAt?: string
}

type ChinesePracticeScopeArgs = {
  bookSlug: string
  units: string
  lessons: string
  types: string
  cardPreview: string
  /** 仅练老师词语表（看拼写字）；隔离快照，避免与普通练习混用 */
  teacherOnly?: boolean
}

/** 勘误后题数或顺序可能改变。沿用进度和奖励，只用旧题定位到新版题库。 */
export function resumeChinesePositions(snap: ChinesePracticeSnapshot, plan: PracticeSessionPlan, reviewChanged = false) {
  let activeItemRemoved = false
  let activePhaseExhausted = false
  function resume<T>(previous: T[], next: T[], index: number, identity: (item: T) => string, phase?: PracticePhase) {
    if (previous?.[index] && next[index] && identity(previous[index]) === identity(next[index])) return index
    const keys = new Map(next.map((item, i) => [identity(item), i] as const))
    const active = reviewChanged && phase === snap.phase && !!previous?.[index]
    if (active && !keys.has(identity(previous[index]))) activeItemRemoved = true
    for (const old of previous?.slice(index) ?? []) {
      const position = keys.get(identity(old))
      if (position != null) return position
    }
    // 暂停的末题没有后继题时，不能重新判已经作答的上一题。
    if (active) activePhaseExhausted = true
    return Math.max(0, Math.min(next.length - 1, index))
  }
  const old = snap.plan
  let passageLessonIdx = resume(old.readingLessons, plan.readingLessons, snap.passageLessonIdx, l => l.lessonKey)
  const blanks = plan.readingLessons[passageLessonIdx]?.blankItems ?? []
  let passageBlankIdx = resume(old.readingLessons?.[snap.passageLessonIdx]?.blankItems ?? [],
    blanks, snap.passageBlankIdx, b => b.prompt, snap.passageStep === 'blank' ? 'passage' : undefined)
  let passageStep: PassageStep = blanks.length ? snap.passageStep : 'read'
  if (activePhaseExhausted && passageLessonIdx + 1 < plan.readingLessons.length) {
    passageLessonIdx += 1
    passageBlankIdx = 0
    passageStep = 'read'
    activePhaseExhausted = false
  }
  const positions = {
    cardIdx: resume(old.cards, plan.cards, snap.cardIdx, c =>
      [c.lessonKey, c.charKey, c.isRecognize ? 'recognize' : 'write'].join('|'), 'cards'),
    charQIdx: resume(old.charQuestions, plan.charQuestions, snap.charQIdx, q =>
      q.kind === 'phrase-char' ? [q.item.lessonKey, q.item.phrase].join('|')
        : [q.lessonTitle, q.kind, q.charKey, q.kind === 'recognize' && q.readingSource === '写字表'].join('|'), 'chars'),
    phraseIdx: resume(old.phraseItems, plan.phraseItems, snap.phraseIdx, p => [p.lessonKey, p.phrase].join('|'), 'phrases'),
    accIdx: resume(old.accumulationItems, plan.accumulationItems, snap.accIdx, a => a.id, 'accumulation'),
    blankIdx: resume(old.blankItems, plan.blankItems, snap.blankIdx, b => [b.lessonKey, b.prompt].join('|'), 'blank'),
    passageLessonIdx,
    passageBlankIdx,
    passageStep,
    pinyinWriteIdx: resume(old.pinyinWriteItems, plan.pinyinWriteItems, snap.pinyinWriteIdx,
      w => [w.lessonKey, w.word].join('|'), 'pinyin-write'),
  }
  const poemIdx = reviewChanged ? resume(old.poems, plan.poems, snap.poemIdx, p => p.id, 'poems') : snap.poemIdx
  return { ...positions, ...(reviewChanged ? { poemIdx, activeItemRemoved, activePhaseExhausted } : {}) }
}

/** Pre-|p= format — used only to migrate same-day mid-session restores. */
export function chinesePracticeLegacyScopeKey(args: ChinesePracticeScopeArgs): string {
  return `${args.bookSlug}|u=${args.units}|l=${args.lessons}|t=${args.types}|c=${args.cardPreview}`
}

/**
 * Pending bucket key. `planId` isolates roadmap-plan runs from free practice
 * (`/chinese/.../chars` → practice) that may share the same lessons/types.
 */
export function chinesePracticeScopeKey(
  args: ChinesePracticeScopeArgs & { planId?: string | null; focus?: CharPracticeFocus },
): string {
  const planSeg = args.planId && args.planId.length > 0 ? args.planId : 'free'
  const teacherSeg = args.teacherOnly ? '|tw=1' : ''
  const focusSeg = args.focus ? `|track=${args.focus.track}|chars=${args.focus.chars ?? '*'}` : ''
  return `${chinesePracticeLegacyScopeKey(args)}|p=${planSeg}${teacherSeg}${focusSeg}`
}

function isValidSnap(snap: unknown): snap is ChinesePracticeSnapshot {
  if (!snap || typeof snap !== 'object') return false
  const s = snap as ChinesePracticeSnapshot
  return (
    s.version === CHINESE_PRACTICE_SNAPSHOT_VERSION &&
    !!s.plan &&
    Array.isArray(s.plan.charQuestions) &&
    (s.cloudKeys === undefined || (Array.isArray(s.cloudKeys) &&
      s.cloudKeys.every(key => typeof key === 'string' && key.length <= 480))) &&
    (s.phase !== 'done' || (!!s.sessionStartedAt && !!s.settlementFinishedAt))
  )
}

export function wrapChineseEnvelope(
  snap: ChinesePracticeSnapshot,
): PracticePendingEnvelope<ChinesePracticeSnapshot> {
  return {
    version: 1,
    savedAt: new Date().toISOString(),
    date: todayStr(),
    stash: { ...snap, date: todayStr() },
    ...(snap.phase === 'done' && snap.settlementFinishedAt ? { awaitingSettlement: true } : {}),
  }
}

export function writeChinesePracticeSnapshot(userId: string | null | undefined, snap: ChinesePracticeSnapshot): void {
  writeLocalPending(userId, CHINESE_PENDING_KIND, snap.scopeKey, wrapChineseEnvelope(snap))
}

export function clearChinesePracticeSnapshot(userId: string | null | undefined, scopeKey: string): void {
  clearLocalPending(userId, CHINESE_PENDING_KIND, scopeKey)
}

export async function clearChinesePendingEverywhere(
  userId: string | null | undefined,
  scopeKey: string,
  expectedSavedAt?: string,
): Promise<void> {
  await clearPendingEverywhere(userId, CHINESE_PENDING_KIND, scopeKey, expectedSavedAt)
}

export function readChinesePracticeSnapshot(
  userId: string | null | undefined,
  bookSlug: string,
  scopeKey: string,
  today = todayStr(),
): ChinesePracticeSnapshot | null {
  const env = readLocalPending<ChinesePracticeSnapshot>(userId, CHINESE_PENDING_KIND, scopeKey, today)
  if (!env || !isValidSnap(env.stash) || env.stash.bookSlug !== bookSlug) {
    if (env) clearChinesePracticeSnapshot(userId, scopeKey)
    return null
  }
  return env.stash
}

export async function resolveChinesePracticeSnapshot(
  userId: string | null | undefined,
  bookSlug: string,
  scopeKey: string,
  legacyScopeKey?: string,
  wantedPlanId?: string | null,
): Promise<ChinesePracticeSnapshot | null> {
  const env = await resolvePending<ChinesePracticeSnapshot>(userId, CHINESE_PENDING_KIND, scopeKey)
  if (env && isValidSnap(env.stash) && env.stash.bookSlug === bookSlug) {
    mirrorResolvedPending(userId, CHINESE_PENDING_KIND, scopeKey, env)
    return env.stash
  }

  // Same-day migrate: pre-|p= keys shared free + plan; only claim matching planId.
  if (legacyScopeKey && legacyScopeKey !== scopeKey) {
    const legacyEnv = await resolvePending<ChinesePracticeSnapshot>(
      userId,
      CHINESE_PENDING_KIND,
      legacyScopeKey,
    )
    if (
      legacyEnv &&
      isValidSnap(legacyEnv.stash) &&
      legacyEnv.stash.bookSlug === bookSlug
    ) {
      const stashPlan = legacyEnv.stash.planId ?? null
      const wantPlan = wantedPlanId && wantedPlanId.length > 0 ? wantedPlanId : null
      if (stashPlan !== wantPlan) return null

      const migrated: ChinesePracticeSnapshot = {
        ...legacyEnv.stash,
        scopeKey,
        planId: wantPlan,
      }
      writeLocalPending(userId, CHINESE_PENDING_KIND, scopeKey, { ...legacyEnv, stash: migrated })
      await clearChinesePendingEverywhere(userId, legacyScopeKey)
      return migrated
    }
  }

  return null
}
