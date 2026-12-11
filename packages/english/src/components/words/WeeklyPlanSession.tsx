'use client'

import { useState, useMemo, useCallback, useRef, useEffect, type MutableRefObject } from 'react'
import type {
  WordEntry,
  WordPracticeResult,
  EnglishPlanAttempt,
  EnglishPlanQuestionFormat,
  WeeklyPlan,
  WeekDayProgress,
  RescueRole,
  WeeklyPlanSessionStash,
} from '@rosie/core'
import {
  clearLocalSessionSnapshot,
  decodeWeeklyPlanProgress,
  encodeWeeklyPlanProgress,
  WEEKLY_PLAN_SESSION_META_KEY,
  pickBestPendingSnapshot,
  writeLocalSessionSnapshot,
} from '../../utils/weeklyPlanProgress'
import {
  buildQuizOptions,
  buildReinforcementQuestions,
  classifyPlanWords,
  getDailySessionWords,
  interleaveOrderedQuizSlots,
  normalizeQuizTypes,
  planLessonMode,
  planWordIndex,
  planWordKey,
  planWordLegacyKey,
  shuffle,
  wordKey,
  ALL_CN_DAYS,
  fmtDate,
  fmtWeekRange,
  englishPlanDisplayName,
  lessonChipTag,
} from '../../utils/english-helpers'
import { getWordMasteryLevel, MASTERY_ICON } from '@rosie/core'
import { findPassage, findSentenceForWord } from '../../utils/reading-data'
import QuizQuestionBody from './QuizQuestionBody'
import PlanExtraQuestionView from './PlanExtraQuestionView'
import SessionLoadingState from './SessionLoadingState'
import { useQuizRunner } from './useQuizRunner'
import { vocabularyEvidence, type QuizCommitInfo } from './useQuizRunner'
import { useRescueQueue } from '../../hooks/useRescueQueue'
import MonsterEatScene from './MonsterEatScene'
import RescueReviewCarousel from './RescueReviewCarousel'
import RescueCompletionView from './RescueCompletionView'
import MasteryStatusPanel from './MasteryStatusPanel'
import StudyPhase from './StudyPhase'
import DoneSummary from './DoneSummary'
import EnglishPlanProgressHelp from './EnglishPlanProgressHelp'
import { useAuth } from '@rosie/core'
import { useWordsContext } from '../../WordsContext'
import { useImmersive } from '@rosie/core'
import { usePracticePendingLifecycle, type PracticePendingEnvelope } from '@rosie/core'
import { useStarHud } from '@rosie/rewards'
import { StarProgressBar } from '@rosie/rewards'
import { patchWeeklyPlanCloudProgress, supabase } from '@rosie/core'
import {
  buildConfiguredPlanQuestions, configuredDayWords, configuredPlanProgress, configuredQuestionStage, readSharedPlanSkills,
} from '../../utils/configuredEnglishPlan'
import { englishPlanToday } from '../../utils/englishPlanDate'
import { saveConfiguredPlanProgress } from '../../utils/saveConfiguredPlanProgress'
import { todayStr } from '@rosie/core'
import { Button, Flex, Text } from '@rosie/ui/themes'
import { englishWeeklyPlansStore } from '../../hooks/useWeeklyPlan'
import { wordEntriesStore } from '../../hooks/useWordData'

interface WeeklyPlanSessionProps {
  initialPlan: WeeklyPlan
  vocab: WordEntry[]
  onBack: () => void
  /** Practice route (`/weekly/[id]/practice`): enter and start today's study immediately */
  autoStart?: boolean
  /** Homework opens one planned day. Absent keeps today's session. */
  startDate?: string | null
  /** Homework renders one bound date inside its own full-width drawer. */
  embedded?: boolean
}

type Phase = 'week-view' | 'study' | 'quiz' | 'done'

type WordKind = 'consolidate' | 'preview'
type PlanPracticeResult = WordPracticeResult & { planAttempt?: EnglishPlanAttempt }

type DpQuizQ = EnglishPlanQuestionFormat & {
  word: WordEntry
  kind: WordKind
  revealedHalf?: number
  rescueRole?: RescueRole
}
type PlanSlot = EnglishPlanQuestionFormat & { key: string; kind: WordKind; revealedHalf?: number; rescueRole?: RescueRole }

function getWeekDayLabels(startDay: number): string[] {
  return Array.from({ length: 7 }, (_, i) => ALL_CN_DAYS[(startDay + i) % 7])
}

function applySnapshotToState(
  snap: WeeklyPlanSessionStash,
  entriesByKey: ReadonlyMap<string, WordEntry>,
  handlers: {
    setSelectedDate: (d: string | null) => void
    setCurrentSubTask: (t: 'all' | 'consolidate' | 'preview') => void
    setWordKeys: (w: { key: string; kind: WordKind }[]) => void
    setStudyIdx: (n: number) => void
    setQuizQKeys: (q: PlanSlot[]) => void
    setCurQ: (n: number) => void
    setScore: (n: number) => void
    setPhase: (p: Phase) => void
    quizResultBuffer: MutableRefObject<PlanPracticeResult[]>
  },
): void {
  handlers.setSelectedDate(snap.selectedDate || null)
  handlers.setCurrentSubTask(snap.subTask)
  handlers.setWordKeys(snap.words)
  handlers.setStudyIdx(snap.studyIdx)
  handlers.setQuizQKeys(
    snap.quizQs.map((q) => ({
      ...q,
      rescueRole: q.rescueRole as RescueRole | undefined,
    })),
  )
  handlers.setCurQ(snap.curQ)
  handlers.setScore(snap.quizResults.filter((r) => r.correct).length)
  handlers.quizResultBuffer.current = snap.quizResults
    .map<PlanPracticeResult | null>(({ key, correct, evidence, planAttempt }) => {
      const entry = entriesByKey.get(key)
      return entry ? { entry, correct, evidence, planAttempt } : null
    })
    .filter((r): r is PlanPracticeResult => r !== null)
  handlers.setPhase(snap.phase)
}

/**
 * Returns false when the write did not land. supabase-js resolves with `{ error }`
 * instead of throwing, so callers that care about durability must check the result
 * rather than rely on a try/catch.
 */
async function saveProgressToCloud(
  userId: string,
  plan: WeeklyPlan,
  pendingSession?: WeeklyPlanSessionStash | null,
): Promise<boolean> {
  if (!plan.id) return false
  const savedSession = pendingSession === undefined ? plan.pendingSession : pendingSession
  try {
    if (plan.practice) {
      const result = await patchWeeklyPlanCloudProgress(userId, plan.id, current => {
        const next = { ...current }
        if (savedSession) next[WEEKLY_PLAN_SESSION_META_KEY] = savedSession
        else delete next[WEEKLY_PLAN_SESSION_META_KEY]
        return next
      })
      if (!result) return false
      const { pendingSession: saved } = decodeWeeklyPlanProgress(result)
      englishWeeklyPlansStore.patchSessionData(userId, plans =>
        plans.map(item => item.id === plan.id ? { ...item, pendingSession: saved } : item))
      return true
    }
    const { error } = await supabase
      .from('weekly_plans')
      .update({
        progress_data: encodeWeeklyPlanProgress(
          plan.progress,
          plan.weekCompletion,
          savedSession ?? null,
        ),
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      .eq('id', plan.id)
    if (error) {
      console.error('[weekly-plan] progress save failed', error)
      return false
    }
    englishWeeklyPlansStore.patchSessionData(userId, plans => plans.map(item => item.id === plan.id
      ? { ...item, progress: plan.progress, weekCompletion: plan.weekCompletion, pendingSession: savedSession ?? undefined }
      : item))
    return true
  } catch (err) {
    console.error('[weekly-plan] progress save threw', err)
    return false
  }
}

export default function WeeklyPlanSession({
  initialPlan,
  vocab: suppliedVocab,
  onBack,
  autoStart = false,
  startDate = null,
  embedded = false,
}: WeeklyPlanSessionProps) {
  const { user } = useAuth()
  const isDailyPlan = initialPlan.planKind === 'daily'
  const usesFullVocabulary = isDailyPlan || Boolean(initialPlan.practice)
  const fullVocabulary = wordEntriesStore.useSessionData(usesFullVocabulary ? user : null)
  const vocab = usesFullVocabulary ? fullVocabulary.data : suppliedVocab
  const { dailyWordEntryIds } = initialPlan
  const assignmentKey = useCallback((entry: WordEntry) => planWordKey({ dailyWordEntryIds }, entry), [dailyWordEntryIds])
  const entriesByKey = useMemo(() => planWordIndex({ dailyWordEntryIds }, vocab), [dailyWordEntryIds, vocab])
  const dailyAssignment = useMemo(() => {
    if (initialPlan.practice) return JSON.stringify([
      initialPlan.days.map(day => [day.date, day.newWordKeys.filter(key => initialPlan.wordKinds?.[key] === 'preview')]),
      initialPlan.practice, initialPlan.wordKinds, initialPlan.dailyLessonModes,
      ...(initialPlan.dailyWordEntryIds ? [initialPlan.dailyWordEntryIds] : []),
    ])
    if (isDailyPlan) return JSON.stringify([
      initialPlan.weekStart,
      [...(initialPlan.days[0]?.newWordKeys ?? [])].sort(),
      Object.entries(initialPlan.dailyLessonModes ?? {}).sort(([a], [b]) => a.localeCompare(b)),
      ...(initialPlan.dailyWordEntryIds ? [initialPlan.dailyWordEntryIds] : []),
    ])
    return undefined
  }, [initialPlan, isDailyPlan])
  const { masteryMap, recordBatch, practiceButtonStyle, setPracticeButtonStyle } = useWordsContext()
  const { isImmersive, setIsImmersive } = useImmersive()
  const { awardStars } = useStarHud()
  const exitImmersive = useCallback(() => setIsImmersive(false), [setIsImmersive])

  const [plan, setPlan] = useState<WeeklyPlan>(initialPlan)
  const planRef = useRef<WeeklyPlan>(initialPlan)
  useEffect(() => {
    planRef.current = plan
  }, [plan])

  // Read localStorage exactly once via a lazy-init state (immutable after mount, not a ref)
  const [initialSnapshot] = useState(() =>
    pickBestPendingSnapshot(initialPlan.id, initialPlan.pendingSession, dailyAssignment, Boolean(initialPlan.practice)),
  )
  const requestedDate = startDate ?? (initialPlan.practice && autoStart
    ? (isDailyPlan ? initialPlan.weekStart : englishPlanToday()) : null)
  const otherDatePending = (embedded || (initialPlan.practice && autoStart)) && requestedDate &&
    initialSnapshot && initialSnapshot.selectedDate !== requestedDate
    ? initialSnapshot : null
  const snap0 = otherDatePending ? null : initialSnapshot
  const hydrationDone = useRef(false)
  const [isStashing, setIsStashing] = useState(false)
  const [sessionError, setSessionError] = useState('')
  const [isSettling, setIsSettling] = useState(false)
  const sessionStarting = useRef(false)
  const sessionSettling = useRef(false)
  const [stashToast, setStashToast] = useState<string | null>(null)

  const [phase, setPhase] = useState<Phase>(() => snap0?.phase ?? 'week-view')
  const [selectedDate, setSelectedDate] = useState<string | null>(() => snap0?.selectedDate ?? null)
  // When restoring a session, skip the "first unfinished day" defaulting by pre-seeding syncedPlanId
  const [syncedPlanId, setSyncedPlanId] = useState<string | undefined>(() =>
    snap0 ? initialPlan.id : undefined,
  )
  if (plan.id !== syncedPlanId) {
    setSyncedPlanId(plan.id)
    // When restoring an in-progress session, keep the snapshotted day — don't
    // overwrite with "today / first unfinished".
    if (!snap0) {
      const today = todayStr()
      const todayDay = plan.days.find((d) => d.date === today)
      const firstUnfinished = plan.days.find((d) => !plan.progress[d.date]?.quizDone)
      setSelectedDate(
        (embedded || (plan.practice && autoStart) ? startDate : null) ??
        todayDay?.date ?? firstUnfinished?.date ?? plan.days[plan.days.length - 1]?.date ?? null,
      )
    }
  }

  const [consolidateTypes, setConsolidateTypes] = useState<Set<'A' | 'B' | 'C' | 'D'>>(
    new Set(['A', 'C', 'D']),
  )
  const [previewTypes, setPreviewTypes] = useState<Set<'A' | 'B' | 'C' | 'D'>>(new Set(['A', 'B']))

  // Type D is enabled per-word based on whether the word's own lesson has a
  // passage sentence — completely decoupled from the plan's ⭐ focus marker
  // (which is a plan-level annotation, not a feature gate).
  const isEligibleForTypeD = useCallback((entry: WordEntry) => {
    const p = findPassage(entry.stage, entry.unit, entry.lesson)
    return p !== undefined && findSentenceForWord(p, entry) !== null
  }, [])

  // Words and quiz questions are stored as key arrays; actual WordEntry objects are derived via useMemo
  // so they hydrate automatically when vocab loads — no setState-in-effect required
  const [wordKeys, setWordKeys] = useState<{ key: string; kind: WordKind }[]>(
    () => snap0?.words ?? [],
  )
  const words = useMemo(
    () =>
      wordKeys
        .map(({ key, kind }) => {
          const entry = entriesByKey.get(key)
          return entry ? { entry, kind } : null
        })
        .filter((w): w is { entry: WordEntry; kind: WordKind } => w !== null),
    [wordKeys, entriesByKey],
  )

  const [studyIdx, setStudyIdx] = useState(() => snap0?.studyIdx ?? 0)
  const [studyDefOnly, setStudyDefOnly] = useState(false)
  const [currentSubTask, setCurrentSubTask] = useState<'all' | 'consolidate' | 'preview'>(
    () => snap0?.subTask ?? 'all',
  )

  const [quizQKeys, setQuizQKeys] = useState<PlanSlot[]>(
    () =>
      snap0?.quizQs.map((q) => ({
        ...q,
        rescueRole: q.rescueRole as RescueRole | undefined,
      })) ?? [],
  )
  const quizQs = useMemo(
    () =>
      quizQKeys
        .map(({ key, ...slot }): DpQuizQ | null => {
          const entry = entriesByKey.get(key)
          return entry ? { ...slot, word: entry } : null
        })
        .filter((q): q is DpQuizQ => q !== null),
    [quizQKeys, entriesByKey],
  )

  const [curQ, setCurQ] = useState(() => snap0?.curQ ?? 0)
  const [score, setScore] = useState(() => snap0?.quizResults.filter((r) => r.correct).length ?? 0)
  const [lastStarsEarned, setLastStarsEarned] = useState(0)
  // Actual ⭐ awarded during the current quiz run (main pass + reinforcement/rescue + 连对加成).
  // The done-screen "获得 N 颗星星" must equal this, NOT a base-point recompute — otherwise it
  // is silently capped at the main-round target and never reflects the bonus rounds.
  const starsAwardedThisRunRef = useRef(0)
  const quizResultBuffer = useRef<PlanPracticeResult[]>([])
  // 🎈 帮助按钮：每揭一个字母 helpClicks[wordKey] += 1；练习结束后按计数追加 Type-C 巩固题。
  const [helpClicks, setHelpClicks] = useState<Record<string, number>>({})
  const [reinforcementAppended, setReinforcementAppended] = useState(false)
  const [mainPassSnapshot, setMainPassSnapshot] = useState<{ score: number; total: number } | null>(
    null,
  )

  const rescue = useRescueQueue({ planId: plan.id ?? '', dateKey: selectedDate ?? 'none' })
  const [eatenScene, setEatenScene] = useState<{
    entry: WordEntry
    monsterIdx: number
    isAbbreviated: boolean
  } | null>(null)
  // Eaten words to review in the manual carousel before the practice round begins.
  const [rescueReview, setRescueReview] = useState<WordEntry[] | null>(null)
  const eatenShownCountRef = useRef(0)

  // One-time: hydrate quizResultBuffer (ref write — no setState) and activate immersive mode
  useEffect(() => {
    if (hydrationDone.current || !snap0 || !entriesByKey.size) return
    hydrationDone.current = true
    quizResultBuffer.current = snap0.quizResults
      .map<PlanPracticeResult | null>(({ key, correct, evidence, planAttempt }) => {
        const entry = entriesByKey.get(key)
        return entry ? { entry, correct, evidence, planAttempt } : null
      })
      .filter((r): r is PlanPracticeResult => r !== null)
    setIsImmersive(true)
  }, [snap0, entriesByKey, setIsImmersive])

  const buildCurrentStash = useCallback((): WeeklyPlanSessionStash | null => {
    if (phase !== 'study' && phase !== 'quiz') return null
    return {
      version: 3,
      savedAt: new Date().toISOString(),
      ...(dailyAssignment !== undefined ? { dailyAssignment } : {}),
      phase,
      selectedDate: selectedDate ?? '',
      subTask: currentSubTask,
      studyIdx,
      words: wordKeys,
      quizQs: quizQKeys,
      curQ,
      quizResults: quizResultBuffer.current
        .slice(0, curQ)
        .map(({ entry, correct, evidence, planAttempt }) => ({ key: assignmentKey(entry), correct, evidence, planAttempt })),
    }
  }, [phase, selectedDate, currentSubTask, studyIdx, wordKeys, quizQKeys, curQ, dailyAssignment, assignmentKey])

  const cloudUpsertWeekly = useCallback(
    async (env: PracticePendingEnvelope<WeeklyPlanSessionStash>) => {
      if (!user || !plan.id) return
      const stash = env.stash
      const updated: WeeklyPlan = { ...planRef.current, pendingSession: stash }
      planRef.current = updated
      setPlan(updated)
      // Throwing here is how flushCloudNow learns the upload failed and leaves the
      // revision marked unsynced so the homepage「备份进度」button can retry it.
      if (!(await saveProgressToCloud(user.id, updated, stash))) {
        throw new Error('weekly plan progress save failed')
      }
    },
    [user, plan.id],
  )

  const { flushCloudNow } = usePracticePendingLifecycle({
    enabled: (phase === 'study' || phase === 'quiz') && Boolean(plan.id),
    userId: user?.id,
    kind: 'english_weekly',
    scopeKey: plan.id ?? '',
    getEnvelope: () => {
      const stash = buildCurrentStash()
      if (!stash) return null
      // Keep the legacy stash key on the same revision as the envelope the flush
      // is about to upload, so a later resume can't pick up an older local copy.
      if (plan.id) writeLocalSessionSnapshot(plan.id, stash)
      return {
        version: 1,
        savedAt: stash.savedAt,
        date: todayStr(),
        stash,
      }
    },
    cloudUpsert: cloudUpsertWeekly,
  })

  const exitMidSession = useCallback(async () => {
    await flushCloudNow()
    exitImmersive()
  }, [flushCloudNow, exitImmersive])

  const backToWeekView = useCallback(async () => {
    await flushCloudNow()
    setPhase('week-view')
  }, [flushCloudNow])

  // Persist active session to localStorage on every relevant state change.
  // Only clear on completion — returning to week-view (e.g. study ← 返回) must
  // keep the snapshot so leaving the page and coming back resumes progress.
  useEffect(() => {
    if (!plan.id) return
    if (phase === 'done') {
      clearLocalSessionSnapshot(plan.id)
      return
    }
    if (phase === 'week-view') return
    if (phase !== 'study' && phase !== 'quiz') return
    const stash = buildCurrentStash()
    if (stash) writeLocalSessionSnapshot(plan.id, stash)
  }, [plan.id, phase, buildCurrentStash])

  const cnDays = useMemo(() => getWeekDayLabels(plan.weekStartDay), [plan.weekStartDay])

  /** Unique plan words in calendar order (Thu→Wed), for mastery panel scope. */
  const planOrderedVocab = useMemo(() => {
    const out: WordEntry[] = []
    const seen = new Set<string>()
    for (const d of plan.days) {
      for (const k of d.newWordKeys) {
        if (seen.has(k)) continue
        seen.add(k)
        const e = entriesByKey.get(k)
        if (e) out.push(e)
      }
    }
    return out
  }, [plan.days, entriesByKey])

  const updateDayProgress = useCallback(
    async (date: string, progress: WeekDayProgress) => {
      const current = planRef.current
      const updated: WeeklyPlan = {
        ...current,
        progress: { ...current.progress, [date]: progress },
      }
      planRef.current = updated
      setPlan(updated)
      if (user) void saveProgressToCloud(user.id, updated)
    },
    [user],
  )

  const buildSessionWords = useCallback(
    (dateStr: string) => {
      const dayIndex = plan.days.findIndex((d) => d.date === dateStr)
      if (dayIndex === -1) return []
      return getDailySessionWords(plan, vocab, masteryMap, dayIndex)
    },
    [plan, vocab, masteryMap],
  )

  const clearPendingSession = useCallback(async () => {
    if (!plan.id) return
    clearLocalSessionSnapshot(plan.id)
    if (!planRef.current.pendingSession) return
    const updated: WeeklyPlan = { ...planRef.current, pendingSession: undefined }
    planRef.current = updated
    setPlan(updated)
    if (user) await saveProgressToCloud(user.id, updated, null)
  }, [user, plan.id])

  const stashSession = useCallback(async () => {
    if (!user || !plan.id) return
    const stash = buildCurrentStash()
    if (!stash) return
    setIsStashing(true)
    try {
      writeLocalSessionSnapshot(plan.id, stash)
      const synced = await flushCloudNow()
      setStashToast(
        synced ? '已暂存到云端，换设备也可继续' : '已暂存在本机，云端备份失败，可稍后在首页重试',
      )
      setPhase('week-view')
      exitImmersive()
    } finally {
      setIsStashing(false)
    }
  }, [user, plan.id, buildCurrentStash, flushCloudNow, exitImmersive])

  useEffect(() => {
    if (!stashToast) return
    const timer = window.setTimeout(() => setStashToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [stashToast])

  // Clear the cloud stash unconditionally: another tab/device or the homepage bulk
  // sync can have written `progress_data.__rosie_session` without this component's
  // `pendingSession` ever being set, and leaving it behind would restore a finished
  // day and re-award its stars on the next open.
  useEffect(() => {
    if (phase !== 'done' || !plan.id || plan.practice) return
    const updated: WeeklyPlan = { ...planRef.current, pendingSession: undefined }
    planRef.current = updated
    setPlan(updated)
    if (user) void saveProgressToCloud(user.id, updated, null)
  }, [phase, plan.id, plan.practice, user])

  const beginConfiguredQuiz = useCallback(async (date: string, subTask: 'all' | WordKind, advance = false) => {
    if (sessionStarting.current || !user) return
    const session = buildSessionWords(date)
    const words = subTask === 'all' ? session : session.filter(word => word.kind === subTask)
    const scheduled = configuredDayWords(planRef.current, date)
    const expected = subTask === 'all' ? scheduled.required.length + scheduled.preview.length
      : subTask === 'consolidate' ? scheduled.required.length : scheduled.preview.length
    if (words.length !== expected) {
      setSessionError('词库里缺少计划安排的单词，请修改课程或重新读取词库。')
      return
    }
    if (!words.length) return
    sessionStarting.current = true
    setSessionError('')
    try {
      const shared = planRef.current.practice?.mode === 'adaptive'
        ? await readSharedPlanSkills(user.id, words.map(word => word.entry)).catch(() => undefined)
        : undefined
      const slots = buildConfiguredPlanQuestions(planRef.current, words, Date.now(), isEligibleForTypeD, shared,
        advance ? englishPlanToday() : undefined, vocab, user.id)
      if (!slots.length) {
        setSessionError('这轮已完成，可以下次再练。')
        return
      }
      await clearPendingSession()
      setSelectedDate(date)
      setCurrentSubTask(subTask)
      const included = new Set(slots.map(slot => slot.key))
      setWordKeys(words.filter(word => included.has(assignmentKey(word.entry)))
        .map(({ entry, kind }) => ({ key: assignmentKey(entry), kind })))
      setQuizQKeys(slots)
      quizResultBuffer.current = []
      setCurQ(0)
      setScore(0)
      setLastStarsEarned(0)
      starsAwardedThisRunRef.current = 0
      setHelpClicks({})
      setReinforcementAppended(false)
      setMainPassSnapshot(null)
      setPhase('quiz')
      setIsImmersive(true)
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : '暂时无法开始练习，请重试。')
    } finally {
      sessionStarting.current = false
    }
  }, [user, vocab, buildSessionWords, isEligibleForTypeD, clearPendingSession, setIsImmersive, assignmentKey])

  const startStudy = useCallback(
    (dateStr: string, subTask: 'all' | 'consolidate' | 'preview' = 'all') => {
      if (plan.practice) {
        void beginConfiguredQuiz(dateStr, subTask)
        return
      }
      const relevantTypes = subTask === 'preview' ? previewTypes : consolidateTypes
      const anyTypeSelected =
        subTask === 'all' ? consolidateTypes.size + previewTypes.size > 0 : relevantTypes.size > 0
      if (!anyTypeSelected) {
        alert('请至少选择一种题型！')
        return
      }
      const session = buildSessionWords(dateStr)
      const filtered = subTask === 'all' ? session : session.filter((s) => s.kind === subTask)
      if (filtered.length === 0) return
      void clearPendingSession()
      setCurrentSubTask(subTask)
      setWordKeys(filtered.map(({ entry, kind }) => ({ key: assignmentKey(entry), kind })))
      setStudyIdx(0)
      setStudyDefOnly(false)
      setSelectedDate(dateStr)
      setPhase('study')
      setIsImmersive(true)
      setQuizQKeys([])
      setCurQ(0)
      setScore(0)
      quizResultBuffer.current = []
    },
    [consolidateTypes, previewTypes, buildSessionWords, setIsImmersive, clearPendingSession, plan.practice, beginConfiguredQuiz, assignmentKey],
  )

  // Homepage today-plan card: jump straight into today's study (unless a pending session is restoring).
  const autoStartDoneRef = useRef(false)
  useEffect(() => {
    if (!autoStart || autoStartDoneRef.current || snap0 || otherDatePending) return
    if (phase !== 'week-view') return
    const target = startDate ?? (plan.planKind === 'daily' ? plan.weekStart : todayStr())
    if (!plan.days.some((d) => d.date === target)) return
    const words = buildSessionWords(target)
    if (!words.length || (plan.practice && !user)) return
    if (plan.practice && plan.progress[target]?.consolidateDone && words.some(word => word.kind === 'consolidate')) return
    autoStartDoneRef.current = true
    startStudy(target, plan.practice && words.some(word => word.kind === 'consolidate') ? 'consolidate' : 'all')
  }, [autoStart, startDate, snap0, otherDatePending, phase, plan.days, plan.planKind, plan.weekStart,
    plan.practice, plan.progress, user, buildSessionWords, startStudy])

  const resumePendingSession = useCallback(() => {
    const snap = pickBestPendingSnapshot(plan.id, plan.pendingSession, dailyAssignment, Boolean(plan.practice))
    if (!snap || (embedded && startDate && snap.selectedDate !== startDate)) return
    applySnapshotToState(snap, entriesByKey, {
      setSelectedDate,
      setCurrentSubTask,
      setWordKeys,
      setStudyIdx,
      setQuizQKeys,
      setCurQ,
      setScore,
      setPhase,
      quizResultBuffer,
    })
    setIsImmersive(true)
  }, [plan.id, plan.pendingSession, plan.practice, entriesByKey, setIsImmersive, embedded, startDate, dailyAssignment])

  const startQuiz = useCallback(() => {
    const seed = Date.now()
    const shuffled = shuffle(words, seed)
    const groups = shuffled.map((w) => {
      const mixed = planLessonMode(plan, w.entry) === 'both'
      const typesForWord = w.kind === 'consolidate' ? consolidateTypes : previewTypes
      let types = normalizeQuizTypes(mixed ? [...consolidateTypes, ...previewTypes] : [...typesForWord])
      // Type D requires the word to be in the focus lesson AND have a passage sentence.
      // Filter out D for ineligible words rather than skipping the whole word.
      if (types.includes('D') && !isEligibleForTypeD(w.entry)) {
        types = types.filter((t) => t !== 'D')
      }
      return types.map((t) => ({ key: assignmentKey(w.entry), type: t, kind: w.kind }))
    })
    const qs = interleaveOrderedQuizSlots(groups, seed + 1)
    rescue.clear()
    quizResultBuffer.current = []
    setQuizQKeys(qs)
    setCurQ(0)
    setScore(0)
    setLastStarsEarned(0)
    starsAwardedThisRunRef.current = 0
    setHelpClicks({})
    setReinforcementAppended(false)
    setMainPassSnapshot(null)
    setPhase('quiz')
  }, [words, plan, consolidateTypes, previewTypes, isEligibleForTypeD, rescue, assignmentKey])

  const handleAnswer = useCallback(
    (info: QuizCommitInfo) => {
      const q = quizQs[curQ]
      if (!q) return
      const k = assignmentKey(q.word)
      if (info.finalCorrect) setScore((s) => s + 1)

      if (plan.practice) {
        const task = configuredQuestionStage(q)
        const usedHelp = (helpClicks[k] ?? 0) > 0
        const planAttempt: EnglishPlanAttempt = {
          id: crypto.randomUUID(), key: k, wordEntryId: q.word.id, task, day: englishPlanToday(), at: new Date().toISOString(),
          correct: info.finalCorrect && !info.usedRetry, independent: !usedHelp && !info.usedContextHint,
        }
        quizResultBuffer.current.push({
          entry: q.word,
          correct: planAttempt.correct,
          planAttempt,
          evidence: task === 'cloze' ? undefined : vocabularyEvidence(q, info, usedHelp),
        })
      } else if (!q.rescueRole && q.type !== 'E' && q.type !== 'F') {
        // main-round original question
        if (info.finalCorrect && info.usedRetry) {
          rescue.enqueueHalf(q.word, q.type, k)
        } else if (!info.finalCorrect) {
          const { monsterIdx } = rescue.enqueueEaten(q.word, q.type, k)
          const isAbbreviated = eatenShownCountRef.current > 0
          eatenShownCountRef.current += 1
          setEatenScene({ entry: q.word, monsterIdx, isAbbreviated })
        }
        quizResultBuffer.current.push({
          entry: q.word,
          correct: info.finalCorrect,
          evidence: vocabularyEvidence(q, info, (helpClicks[k] ?? 0) > 0),
        })
      } else {
        // reinforcement/rescue-ladder question: advance its queue stage
        rescue.advance(k, info.finalCorrect ? 'correct' : 'wrong')
      }
      if (info.finalCorrect) {
        const amount = q.type === 'C' || q.type === 'D' ? 2 : 1
        starsAwardedThisRunRef.current += amount
        void awardStars('red', amount, { soundOnly: true })
      }
    },
    [quizQs, curQ, awardStars, rescue, helpClicks, plan.practice, assignmentKey],
  )

  const finishConfiguredQuiz = useCallback(async () => {
    const current = planRef.current
    if (!user || !current.id || !selectedDate || sessionSettling.current) return
    const results = [...quizResultBuffer.current]
    const answers = results.flatMap(result => result.planAttempt ? [result.planAttempt] : [])
    if (!answers.length) return
    sessionSettling.current = true
    setSessionError('')
    setIsSettling(true)
    try {
      const percent = Math.round(100 * answers.filter(answer => answer.correct).length / answers.length)
      const saved = await saveConfiguredPlanProgress(user.id, current.id, selectedDate, answers, percent, true)
      const updated = { ...current, ...saved }
      planRef.current = updated
      setPlan(updated)
      recordBatch(results.filter(result => result.planAttempt?.task !== 'cloze' && result.planAttempt?.task !== 'E'))
      setLastStarsEarned(starsAwardedThisRunRef.current)
      quizResultBuffer.current = []
      clearLocalSessionSnapshot(current.id)
      setPhase('done')
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : '练习进度暂时无法保存，请重试。')
    } finally {
      sessionSettling.current = false
      setIsSettling(false)
    }
  }, [user, selectedDate, recordBatch])

  const nextQ = useCallback(() => {
    const next = curQ + 1
    if (next < quizQs.length) {
      setCurQ(next)
      return
    }

    if (plan.practice) {
      void finishConfiguredQuiz()
      return
    }

    // Rescue is generated once; each later pass can add one spelling per assisted word.
    if (!reinforcementAppended || Object.values(helpClicks).some((count) => count > 0)) {
      const { reviewWords, practice } = reinforcementAppended
        ? { reviewWords: [], practice: [] }
        : rescue.buildBatches(Date.now())
      const helpExtras = Object.values(helpClicks).some((c) => c > 0)
        ? buildReinforcementQuestions(helpClicks, planOrderedVocab, assignmentKey, Date.now() + 1)
        : []
      // Rescue ladder steps retain their own progression; help adds one full spelling.
      const extras = [...practice, ...helpExtras]
      if (extras.length > 0) {
        const mainScore = quizResultBuffer.current.filter((r) => r.correct).length
        if (!reinforcementAppended) setMainPassSnapshot({ score: mainScore, total: quizQs.length })
        const kindByKey = new Map<string, WordKind>()
        for (const q of quizQs) kindByKey.set(assignmentKey(q.word), q.kind)
        const newKeys = extras.map((q) => ({
          key: assignmentKey(q.word),
          type: q.type,
          kind: kindByKey.get(assignmentKey(q.word)) ?? ('consolidate' as WordKind),
          revealedHalf: q.revealedHalf,
          // help-reinforcement questions have no rescueRole; tag them so they are treated as
          // reinforcement (no buffer row, no monster) rather than main-round originals.
          rescueRole: q.rescueRole ?? ('reinforce-half' as RescueRole),
        }))
        setQuizQKeys((prev) => [...prev, ...newKeys])
        setHelpClicks({})
        setReinforcementAppended(true)
        // Eaten words get a manual review carousel (回看) before practice begins.
        if (reviewWords.length > 0) setRescueReview(reviewWords)
        setCurQ(next)
        return
      }
    }

    // Truly done — day progress reflects main-pass score (snapshot if reinforcement ran).
    const baseScore =
      mainPassSnapshot?.score ?? quizResultBuffer.current.filter((r) => r.correct).length
    const baseTotal = mainPassSnapshot?.total ?? quizQs.length
    const pct = baseTotal > 0 ? Math.round((baseScore / baseTotal) * 100) : 0
    if (selectedDate) {
      const existing = planRef.current.progress[selectedDate] ?? {}

      if (currentSubTask === 'all') {
        // Original behavior: mark the whole day done
        void updateDayProgress(selectedDate, {
          quizDone: true,
          lastScore: pct,
          completedAt: todayStr(),
        })
      } else {
        // Sub-task behavior: only mark the sub-task done
        const consolidateDone = currentSubTask === 'consolidate' ? true : existing.consolidateDone
        const previewDone = currentSubTask === 'preview' ? true : existing.previewDone

        const dayIndex = planRef.current.days.findIndex((d) => d.date === selectedDate)
        const session = getDailySessionWords(planRef.current, vocab, masteryMap, dayIndex)
        const hasPreview = session.some((s) => s.kind === 'preview')
        const quizDone = consolidateDone === true && (!hasPreview || previewDone === true)

        void updateDayProgress(selectedDate, {
          ...existing,
          quizDone,
          lastScore: pct,
          completedAt: existing.completedAt ?? todayStr(),
          consolidateDone,
          previewDone,
          ...(currentSubTask === 'consolidate' ? { consolidateScore: pct } : { previewScore: pct }),
        })
      }
    }
    const allRescue = [...rescue.retryList, ...rescue.eatenList]
    const masteryBatch: WordPracticeResult[] = []
    for (const r of quizResultBuffer.current) {
      const k = assignmentKey(r.entry)
      const queueItem = allRescue.find((i) => i.wordKey === k)
      if (queueItem) {
        // Record each rescued/half word's FINAL demonstrated outcome as one result.
        // recordBatch aggregates per word: all-correct advances the stage, majority-wrong
        // regresses it. A {true,false} pair counts as majority-wrong (1 of 2) and would
        // REGRESS — so we never mix; we record the single honest final verdict instead.
        if (queueItem.stage === 'consolidated' || queueItem.stage === 'saved') {
          // half word recovered, or eaten word climbed the rescue ladder → reward (advance)
          masteryBatch.push({ ...r, correct: true })
        } else if (queueItem.stage === 'still_half' || queueItem.stage === 'lost') {
          // reinforcement / rescue ladder ultimately failed → one gentle regress
          masteryBatch.push({ ...r, correct: false })
        } else {
          // unexpected intermediate stage at completion — fall back to the actual main result
          masteryBatch.push({ ...r, correct: r.correct })
        }
      } else {
        // plain main-round word that was never enqueued (answered cleanly or wrong-without-rescue)
        masteryBatch.push({ ...r, correct: r.correct })
      }
    }
    recordBatch(masteryBatch)
    // Stars are already awarded per-question via handleAnswer above. Surface the REAL running
    // total here (main pass + reinforcement/rescue + 连对加成) so "获得 N 颗星星" matches
    // "本次已得". A base-point recompute would miss the bonus rounds and cap at the target.
    setLastStarsEarned(starsAwardedThisRunRef.current)
    quizResultBuffer.current = []
    setPhase('done')
  }, [
    curQ,
    quizQs,
    plan.practice,
    finishConfiguredQuiz,
    assignmentKey,
    planOrderedVocab,
    helpClicks,
    reinforcementAppended,
    mainPassSnapshot,
    selectedDate,
    currentSubTask,
    vocab,
    masteryMap,
    updateDayProgress,
    recordBatch,
    rescue,
  ])

  const currentQuestion = quizQs[curQ] ?? null

  const quizOptions = useMemo(() => {
    if (!currentQuestion || currentQuestion.type === 'E' || currentQuestion.type === 'F') return []
    const seed = curQ * 997 + quizQs.length
    return buildQuizOptions(currentQuestion.word, vocab, seed)
  }, [currentQuestion, curQ, quizQs.length, vocab])

  const runner = useQuizRunner({
    question: currentQuestion,
    onCommit: handleAnswer,
    onAdvance: nextQ,
  })

  const handleHelpReveal = useCallback(() => {
    if (!currentQuestion) return
    const k = assignmentKey(currentQuestion.word)
    setHelpClicks((prev) => ({ ...prev, [k]: 1 }))
  }, [currentQuestion, assignmentKey])

  const inReinforcement =
    reinforcementAppended && mainPassSnapshot !== null && curQ >= mainPassSnapshot.total

  const planClassification = useMemo(() => classifyPlanWords(plan, vocab), [plan, vocab])

  const configuredProgress = plan.practice && selectedDate ? configuredPlanProgress(plan, selectedDate) : null

  const { consolidateTotal, consolidateMet } = useMemo(() => {
    if (configuredProgress) {
      return { consolidateTotal: configuredProgress.requiredTotal,
        consolidateMet: isDailyPlan ? configuredProgress.requiredSpelled : configuredProgress.requiredMastered }
    }
    const keys: string[] = []
    for (const [k, kind] of planClassification) if (kind === 'consolidate') keys.push(k)
    const met = keys.filter((k) => (masteryMap[planWordLegacyKey(k)]?.stage ?? 0) >= 2).length
    return { consolidateTotal: keys.length, consolidateMet: met }
  }, [planClassification, masteryMap, configuredProgress, isDailyPlan])

  const isLastDayToday = plan.days[plan.days.length - 1]?.date === todayStr()
  const showSundayBanner = !plan.practice && !isDailyPlan && isLastDayToday && consolidateTotal - consolidateMet > 0

  if (usesFullVocabulary && (fullVocabulary.isLoading || fullVocabulary.error)) {
    return (
      <SessionLoadingState
        error={Boolean(fullVocabulary.error)}
        title={fullVocabulary.error ? '词库读取失败' : '正在读取计划单词…'}
        hint={fullVocabulary.error ? '请检查网络后刷新页面重试。' : '正在准备今天的单词和进度，马上就好。'}
      />
    )
  }

  // ── WEEK VIEW ────────────────────────────────────────────────────────────
  if (phase === 'week-view') {
    if (embedded && startDate) {
      const pending = pickBestPendingSnapshot(plan.id, plan.pendingSession, dailyAssignment, Boolean(plan.practice))
      const resume = pending?.selectedDate === startDate
      const available = buildSessionWords(startDate).length > 0
      const summary = plan.practice ? configuredPlanProgress(plan, startDate) : null
      return <Flex direction="column" gap="3" p="4" width="100%">
        <Text size="4" weight="bold">{englishPlanDisplayName(plan)} · {fmtDate(startDate)}</Text>
        {stashToast && <Text role="status">{stashToast}</Text>}
        {pending && !resume && <Text>该计划还有 {fmtDate(pending.selectedDate)} 的未完成练习。开始本次练习会替换那次暂存进度。</Text>}
        {!available && <Text>这一天暂无可练习的单词，请检查计划及词库。</Text>}
        {sessionError && <Text role="alert">{sessionError}</Text>}
        {summary && <Flex align="center" gap="2" wrap="wrap">
          <Text size="2">必做 {summary.requiredPractised}/{summary.requiredToday} 已练 · 预习 {summary.previewCovered}/{summary.previewTotal} 已覆盖</Text>
          <EnglishPlanProgressHelp daily={isDailyPlan} />
        </Flex>}
        <Flex gap="2" wrap="wrap">
          <Button disabled={!available} onClick={() => resume ? resumePendingSession()
            : startStudy(startDate, summary?.requiredToday ? 'consolidate' : 'all')}>
            {resume ? '继续本次练习' : summary?.requiredToday ? '开始必做' : '开始本次练习'}
          </Button>
          {!resume && Boolean(summary?.requiredToday && summary?.previewToday) &&
            <Button color="orange" variant="soft" onClick={() => startStudy(startDate, 'preview')}>练习预习词</Button>}
        </Flex>
      </Flex>
    }
    const today = todayStr()
    const kindMap = classifyPlanWords(plan, vocab)

    // Progress bar data
    const allConsolidateKeys = [...kindMap.entries()]
      .filter(([, k]) => k === 'consolidate')
      .map(([key]) => key)
    const consolidateTotal = allConsolidateKeys.length
    const pendingSessionSnap = pickBestPendingSnapshot(plan.id, plan.pendingSession, dailyAssignment, Boolean(plan.practice))
    const hasPendingResume = pendingSessionSnap !== null && !otherDatePending
    const pendingDate = pendingSessionSnap?.selectedDate ?? selectedDate
    const pendingDayIndex = pendingDate ? plan.days.findIndex((d) => d.date === pendingDate) : -1
    const pendingProgressLine = (() => {
      if (pendingSessionSnap?.phase === 'quiz') {
        const total = pendingSessionSnap.quizQs.length
        return `测试阶段 · 第 ${pendingSessionSnap.curQ + 1}/${total} 题`
      }
      if (pendingSessionSnap?.phase === 'study') {
        const total = pendingSessionSnap.words.length
        return `记忆阶段 · 第 ${pendingSessionSnap.studyIdx + 1}/${total} 个词`
      }
      if (quizQKeys.length > 0) {
        return `测试阶段 · 第 ${curQ + 1}/${quizQKeys.length} 题`
      }
      if (wordKeys.length > 0) {
        return `记忆阶段 · 第 ${studyIdx + 1}/${wordKeys.length} 个词`
      }
      return ''
    })()

    return (
      <>
        <div className="mx-auto max-w-[1280px] px-4 py-5">
          <div className="rounded-[20px] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-7">
            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="font-fredoka text-2xl text-[#f59e0b]">
                  {englishPlanDisplayName(plan)}
                </div>
                <div className="mt-1 text-[.75rem] font-bold text-[var(--wm-text-dim)]">
                  {fmtWeekRange(plan.weekStart, plan.weekStartDay)}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button onClick={onBack} variant="outline" color="gray" size="2">
                  ← 返回列表
                </Button>
                {isImmersive && (
                  <Button
                    onClick={() => void exitMidSession()}
                    variant="outline"
                    color="gray"
                    size="2"
                  >
                    ✕ 退出沉浸
                  </Button>
                )}
              </div>
            </div>

            {stashToast && (
              <div className="mt-4 rounded-[12px] border border-[rgba(74,222,128,.45)] bg-[rgba(74,222,128,.1)] px-4 py-2.5 text-[.8rem] font-bold text-[#86efac]">
                ✓ {stashToast}
              </div>
            )}

            {hasPendingResume && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[14px] border border-[rgba(245,158,11,.45)] bg-[rgba(245,158,11,.1)] px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[.85rem] font-extrabold text-[#fbbf24]">
                    你有未完成的练习
                  </div>
                  <div className="mt-0.5 text-[.72rem] font-bold text-[var(--wm-text-dim)]">
                    {pendingDate && pendingDayIndex >= 0
                      ? `${fmtDate(pendingDate)} ${cnDays[pendingDayIndex]}`
                      : pendingDate
                        ? fmtDate(pendingDate)
                        : isDailyPlan ? '日计划练习' : '本周练习'}
                    {pendingProgressLine ? ` · ${pendingProgressLine}` : ''}
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={resumePendingSession}
                  variant="solid"
                  color="amber"
                  size="2"
                  className="shrink-0"
                >
                  ▶ 继续练习
                </Button>
              </div>
            )}

            {consolidateTotal > 0 && (
              <div className="mt-3 rounded-[12px] border border-[var(--wm-border)] bg-[var(--wm-surface2)] px-4 py-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[.7rem] font-bold">
                  <span className="text-[#93c5fd]">{plan.practice
                    ? (isDailyPlan ? '当天独立默写' : '必做词默写达标')
                    : isDailyPlan ? '日计划必记达标' : '本周必记达标'}</span>
                  <span className="text-[var(--wm-text-dim)]">
                    {consolidateMet} / {consolidateTotal}
                  </span>
                </div>
                <div className="h-[6px] w-full rounded-full bg-white/[.06]">
                  <div
                    className="h-full rounded-full bg-[#60a5fa] transition-[width] duration-400"
                    style={{
                      width: `${consolidateTotal === 0 ? 0 : Math.round((consolidateMet / consolidateTotal) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* 7-day grid */}
            <div className="scrollbar-none mt-3 flex gap-2 overflow-x-auto px-7 py-2 sm:grid sm:grid-cols-7 sm:overflow-visible sm:px-0 sm:py-0">
              {plan.days.map((day, i) => {
                const isDone = plan.progress[day.date]?.quizDone === true
                const isToday = day.date === today
                const isPast = day.date < today && !isDone
                const introducedUpTo = new Set<string>()
                for (let j = 0; j <= i; j++)
                  plan.days[j].newWordKeys.forEach((k) => introducedUpTo.add(k))
                let consolidateCount = 0
                let previewCount = 0
                for (const k of introducedUpTo) {
                  const kind = planClassification.get(k)
                  if (kind === 'preview') previewCount += 1
                  else consolidateCount += 1
                }
                const isSelected = selectedDate === day.date

                let borderColor = 'rgba(255,255,255,.07)'
                let textColor = 'rgba(255,255,255,.35)'
                let bgColor = 'rgba(255,255,255,.03)'
                if (isDone) {
                  borderColor = '#4ade80'
                  textColor = '#4ade80'
                  bgColor = 'rgba(74,222,128,.08)'
                } else if (isToday) {
                  borderColor = '#f59e0b'
                  textColor = '#fbbf24'
                  bgColor = 'rgba(245,158,11,.1)'
                } else if (isPast) {
                  borderColor = 'rgba(248,113,113,.3)'
                  textColor = 'rgba(248,113,113,.6)'
                }
                let boxShadow: string | undefined
                if (isSelected) {
                  if (isDone) {
                    bgColor = 'rgba(74,222,128,.25)'
                    borderColor = '#4ade80'
                    textColor = '#6ee7a0'
                    boxShadow = '0 3px 0 rgba(74,222,128,.3)'
                  } else if (isToday) {
                    bgColor = 'rgba(245,158,11,.25)'
                    borderColor = '#f59e0b'
                    textColor = '#fcd34d'
                    boxShadow = '0 3px 0 rgba(245,158,11,.3)'
                  } else if (isPast) {
                    bgColor = 'rgba(248,113,113,.18)'
                    borderColor = 'rgba(248,113,113,.8)'
                    textColor = 'rgba(248,113,113,1)'
                    boxShadow = '0 3px 0 rgba(248,113,113,.3)'
                  } else {
                    bgColor = 'rgba(255,255,255,.14)'
                    borderColor = 'rgba(255,255,255,.7)'
                    textColor = 'rgba(255,255,255,.9)'
                    boxShadow = '0 3px 0 rgba(255,255,255,.3)'
                  }
                }

                return (
                  // native-ok: 周计划日期卡片，多行块状内容（星期/日期/必记预习数），颜色由完成/今天/过期状态动态内联计算
                  <button
                    key={day.date}
                    onClick={() => setSelectedDate(isSelected ? null : day.date)}
                    className="flex min-w-[3.6rem] shrink-0 cursor-pointer flex-col items-center gap-1 rounded-[12px] border-[1.5px] px-2 py-3 transition-all select-none sm:min-w-0 sm:px-1"
                    style={{
                      borderColor,
                      background: bgColor,
                      color: textColor,
                      boxShadow,
                      transform: isSelected ? 'translateY(-2px) scale(1.05)' : undefined,
                    }}
                  >
                    <div className="text-[.6rem] font-extrabold opacity-70">{cnDays[i]}</div>
                    <div className="font-fredoka text-[1.05rem] leading-none">
                      {fmtDate(day.date)}
                    </div>
                    <div className="text-center text-[.58rem] leading-tight font-bold opacity-60">
                      {isDone
                        ? '✓ 完成'
                        : isToday
                          ? '今天'
                          : `必记 ${consolidateCount} · 预习 ${previewCount}`}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>
          {showSundayBanner && (
            <div className="mt-4 rounded-[14px] border border-[rgba(248,113,113,.5)] bg-[rgba(248,113,113,.1)] px-4 py-3 text-[.82rem] font-extrabold text-[#f87171]">
              ⚠️ 今日兜底：还有 {consolidateTotal - consolidateMet} 个必记词未达标，今天务必攻克。
            </div>
          )}

          {/* Selected day detail */}
          {selectedDate &&
            (() => {
              const dayIndex = plan.days.findIndex((d) => d.date === selectedDate)
              const dayPlan = plan.days[dayIndex]
              if (!dayPlan) return null
              const isDone = plan.progress[selectedDate]?.quizDone === true
              const session = getDailySessionWords(plan, vocab, masteryMap, dayIndex)
              const progress = plan.practice ? configuredPlanProgress(plan, selectedDate) : null
              const consolidateList = session.filter((s) => s.kind === 'consolidate').map(word => progress
                ? { ...word, met: progress.requiredMasteredKeys.has(assignmentKey(word.entry)) }
                : word)
              const previewList = session.filter((s) => s.kind === 'preview')
              const metCount = progress?.requiredMastered ?? consolidateList.filter((s) => s.met).length
              const total = session.length
              const consolidateDoneToday = plan.progress[selectedDate]?.consolidateDone === true
              const previewDoneToday = plan.progress[selectedDate]?.previewDone === true
              const consolidateScore = plan.progress[selectedDate]?.consolidateScore
              const previewScore = plan.progress[selectedDate]?.previewScore
              const hasBothKinds = consolidateList.length > 0 && previewList.length > 0
              // Type D 题型的可用性按当日必记词列表来判（之前用 session 级 words，
              // 冷启动时为空导致 D 永远隐藏）
              const dayHasTypeDEligible = consolidateList.some((s) => isEligibleForTypeD(s.entry))
              return (
                <div className="border-t border-[var(--wm-border)] pt-4">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="text-[.72rem] font-extrabold text-[var(--wm-text-dim)]">
                      {fmtDate(selectedDate)} {cnDays[dayIndex]}
                    </span>
                    <span className="rounded-full border border-[rgba(96,165,250,.3)] bg-[rgba(96,165,250,.15)] px-2 py-0.5 text-[.65rem] font-bold text-[#93c5fd]">
                      {progress ? `必做已练 ${progress.requiredPractised}/${progress.requiredToday}` : `必记 ${consolidateList.length}（已达标 ${metCount}）`}
                    </span>
                    {previewList.length > 0 && (
                      <span className="rounded-full border border-[rgba(249,115,22,.3)] bg-[rgba(249,115,22,.15)] px-2 py-0.5 text-[.65rem] font-bold text-[#fb923c]">
                        {progress ? `预习已覆盖 ${progress.previewCovered}/${progress.previewTotal}` : `预习 ${previewList.length}`}
                      </span>
                    )}
                    <span className="text-[.68rem] text-[var(--wm-text-dim)]">共 {total} 词</span>
                    {isDone && plan.progress[selectedDate]?.lastScore !== undefined && (
                      <span className="ml-auto text-[.72rem] font-bold text-[#4ade80]">
                        上次 {plan.progress[selectedDate].lastScore}%
                      </span>
                    )}
                  </div>

                  {consolidateList.length > 0 && (
                    <div className="mb-3">
                      <div className="mb-1.5 text-[.6rem] font-extrabold tracking-widest text-[#93c5fd] uppercase">
                        必记（{consolidateList.length} 个，已达标 {metCount}）
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {consolidateList.map((s) => {
                          const level = getWordMasteryLevel(
                            masteryMap[wordKey(s.entry)]?.correct ?? 0,
                          )
                          return (
                            <span
                              key={assignmentKey(s.entry)}
                              className={`inline-flex flex-col items-center rounded-2xl border-[1.5px] px-2.5 py-1 ${
                                s.met
                                  ? 'border-[rgba(74,222,128,.4)] bg-[rgba(74,222,128,.1)] text-[#86efac]'
                                  : 'border-[rgba(96,165,250,.35)] bg-[rgba(96,165,250,.08)] text-[#93c5fd]'
                              }`}
                            >
                              <span className="inline-flex items-center text-[0.875rem] leading-tight font-bold">
                                {level > 0 && (
                                  <span className="mr-1 text-[.65rem]">{MASTERY_ICON[level]}</span>
                                )}
                                {s.entry.word}
                              </span>
                              <span className="text-[.5rem] leading-none font-extrabold tracking-tight opacity-55">
                                {lessonChipTag(s.entry.unit, s.entry.lesson)}
                              </span>
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {previewList.length > 0 && (
                    <div className="mb-3">
                      <div className="mb-1.5 text-[.6rem] font-extrabold tracking-widest text-[#fb923c] uppercase">
                        预习（{previewList.length} 个）
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {previewList.map((s) => {
                          const level = getWordMasteryLevel(
                            masteryMap[wordKey(s.entry)]?.correct ?? 0,
                          )
                          return (
                            <span
                              key={assignmentKey(s.entry)}
                              className="inline-flex flex-col items-center rounded-2xl border-[1.5px] border-[rgba(249,115,22,.4)] bg-[rgba(249,115,22,.08)] px-2.5 py-1 text-[#fb923c]"
                            >
                              <span className="inline-flex items-center text-[0.875rem] leading-tight font-bold">
                                {level > 0 && (
                                  <span className="mr-1 text-[.65rem]">{MASTERY_ICON[level]}</span>
                                )}
                                {s.entry.word}
                              </span>
                              <span className="text-[.5rem] leading-none font-extrabold tracking-tight opacity-55">
                                {lessonChipTag(s.entry.unit, s.entry.lesson)}
                              </span>
                            </span>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  {total === 0 && (
                    <div className="mb-4 text-[1.125rem] text-[var(--wm-text-dim)]">暂无单词</div>
                  )}

                  {plan.practice ? (
                    <Flex direction="column" gap="1" mb="4">
                      <Flex align="center" gap="2" wrap="wrap">
                        <Text size="2">{plan.practice.mode === 'adaptive' ? '按掌握度进阶' : plan.practice.mode === 'all' ? '全覆盖题型' : '每词随机出一种题型'}</Text>
                        <EnglishPlanProgressHelp daily={isDailyPlan} />
                      </Flex>
                      {progress && <Text size="2">
                        {isDailyPlan ? `独立默写正确 ${progress.requiredSpelled}/${progress.requiredToday}`
                          : `必做默写达标 ${progress.requiredMastered}/${progress.requiredTotal}`}
                      </Text>}
                      {sessionError && <Text role="alert" size="2">{sessionError}</Text>}
                    </Flex>
                  ) : <div className="mb-4 space-y-2">
                    <div className="mb-2.5 text-[.68rem] font-extrabold tracking-widest text-[var(--wm-text-dim)] uppercase">
                      题型选择
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="min-w-[5.5rem] text-[.72rem] font-bold text-[#93c5fd]">
                        必记词题型
                      </span>
                      {(
                        (dayHasTypeDEligible ? ['A', 'B', 'C', 'D'] : ['A', 'B', 'C']) as (
                          | 'A'
                          | 'B'
                          | 'C'
                          | 'D'
                        )[]
                      ).map((t) => {
                        const labels = {
                          A: '释义 → 选单词',
                          B: '单词 → 选释义',
                          C: '释义 → 默写',
                          D: '📖 课文填空',
                        }
                        const on = consolidateTypes.has(t)
                        return (
                          <Button
                            key={`c-${t}`}
                            type="button"
                            onClick={() =>
                              setConsolidateTypes((prev) => {
                                const n = new Set(prev)
                                if (n.has(t)) n.delete(t)
                                else n.add(t)
                                return n
                              })
                            }
                            variant={on ? 'soft' : 'outline'}
                            color={on ? (t === 'D' ? 'amber' : 'violet') : 'gray'}
                            size="2"
                          >
                            <span
                              className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-[5px] text-[.6rem] font-black ${
                                t === 'A'
                                  ? 'bg-[rgba(96,165,250,.15)] text-[#60a5fa]'
                                  : t === 'B'
                                    ? 'bg-[rgba(167,139,250,.15)] text-[#a78bfa]'
                                    : t === 'C'
                                      ? 'bg-[rgba(74,222,128,.12)] text-[#4ade80]'
                                      : 'bg-[rgba(245,158,11,.18)] text-[#fbbf24]'
                              }`}
                            >
                              {t}
                            </span>
                            {labels[t]}
                          </Button>
                        )
                      })}
                    </div>
                    {previewList.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="min-w-[5.5rem] text-[.72rem] font-bold text-[#fb923c]">
                          预习词题型
                        </span>
                        {(['A', 'B', 'C'] as const).map((t) => {
                          // Preview lessons never use Type D — only consolidate/focus lesson uses passage context.
                          const labels = {
                            A: '释义 → 选单词',
                            B: '单词 → 选释义',
                            C: '释义 → 默写',
                          }
                          const on = previewTypes.has(t)
                          return (
                            <Button
                              key={`p-${t}`}
                              onClick={() =>
                                setPreviewTypes((prev) => {
                                  const n = new Set(prev)
                                  if (n.has(t)) n.delete(t)
                                  else n.add(t)
                                  return n
                                })
                              }
                              variant={on ? 'soft' : 'outline'}
                              color={on ? 'violet' : 'gray'}
                              size="2"
                            >
                              <span
                                className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-[5px] text-[.6rem] font-black ${
                                  t === 'A'
                                    ? 'bg-[rgba(96,165,250,.15)] text-[#60a5fa]'
                                    : t === 'B'
                                      ? 'bg-[rgba(167,139,250,.15)] text-[#a78bfa]'
                                      : 'bg-[rgba(74,222,128,.12)] text-[#4ade80]'
                                }`}
                              >
                                {t}
                              </span>
                              {labels[t]}
                            </Button>
                          )
                        })}
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="min-w-[5.5rem] text-[.72rem] font-bold text-[#e879f9]"
                        title="默写题字母池按钮样式（candy = 水果造型，jelly = 果冻砖）"
                      >
                        字母砖样式
                      </span>
                      <Button
                        onClick={() => setPracticeButtonStyle('candy')}
                        title="SVG 水果造型（草莓 / 蓝莓 / 爱心 / 糖果 / 棉花糖）"
                        variant={practiceButtonStyle === 'candy' ? 'soft' : 'outline'}
                        color={practiceButtonStyle === 'candy' ? 'pink' : 'gray'}
                        size="2"
                      >
                        🍓 糖果造型
                      </Button>
                      <Button
                        onClick={() => setPracticeButtonStyle('jelly')}
                        title="圆角果冻砖（5 色彩虹）"
                        variant={practiceButtonStyle === 'jelly' ? 'soft' : 'outline'}
                        color={practiceButtonStyle === 'jelly' ? 'violet' : 'gray'}
                        size="2"
                      >
                        💎 果冻砖
                      </Button>
                    </div>
                  </div>}

                  {/* 练习按钮区：全部练习 + 可选分开练习（同一行） */}
                  <div className="flex flex-wrap items-center gap-2.5">
                    <Button
                      onClick={() => startStudy(selectedDate, plan.practice && consolidateList.length ? 'consolidate' : 'all')}
                      variant="solid"
                      color="amber"
                      size="2"
                    >
                      {plan.practice && consolidateList.length ? (isDone ? '重练必做' : '开始必做') : isDone ? '🔄 重新练习' : '🚀 开始练习'}
                    </Button>

                    {plan.practice && hasBothKinds && (
                      <Button color="orange" variant="soft" size="2" onClick={() => startStudy(selectedDate, 'preview')}>
                        练习预习词
                      </Button>
                    )}
                    {hasBothKinds && !plan.practice && plan.planKind !== 'daily' && (
                      <>
                        <span className="text-[.7rem] font-bold text-[var(--wm-text-dim)] opacity-30 select-none">
                          |
                        </span>
                        <Button
                          onClick={() => startStudy(selectedDate, 'consolidate')}
                          variant="soft"
                          color={consolidateDoneToday ? 'green' : 'blue'}
                          size="1"
                        >
                          {consolidateDoneToday
                            ? `✓ 必记${consolidateScore !== undefined ? ' ' + consolidateScore + '%' : ''}`
                            : `📘 必记 (${consolidateList.length})`}
                        </Button>
                        <Button
                          onClick={() => startStudy(selectedDate, 'preview')}
                          variant="soft"
                          color={previewDoneToday ? 'green' : 'orange'}
                          size="1"
                        >
                          {previewDoneToday
                            ? `✓ 预习${previewScore !== undefined ? ' ' + previewScore + '%' : ''}`
                            : `🔖 预习 (${previewList.length})`}
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              )
            })()}

          {!selectedDate &&
            (() => {
              const today2 = todayStr()
              const todayInPlan = plan.days.find((d) => d.date === today2)
              if (!todayInPlan) return null
              return (
                <Button onClick={() => startStudy(today2)} variant="outline" color="gray" size="1">
                  ⚡ 开始今天的练习
                </Button>
              )
            })()}
        </div>
        <MasteryStatusPanel
          vocab={vocab}
          masteryMap={masteryMap}
          orderedWordsInScope={planOrderedVocab}
          panelTitle={isDailyPlan ? '日计划词汇学习状态' : '本周词汇学习状态'}
        />
      </>
    )
  }

  // ── STUDY ────────────────────────────────────────────────────────────────
  if (phase === 'study' && words[studyIdx]) {
    const w = words[studyIdx]
    const total = words.length
    return (
      <StudyPhase
        embedded={embedded}
        compactImmersiveControls={embedded}
        entry={w.entry}
        currentIdx={studyIdx}
        totalCount={total}
        title="📖 记忆单词"
        studyDefOnly={studyDefOnly}
        onStudyDefOnlyChange={setStudyDefOnly}
        isImmersive={isImmersive}
        onExitImmersive={() => void exitMidSession()}
        progressColorClass="bg-[#f59e0b]"
        nextButtonColor="amber"
        wordBadge={
          <span
            className={`rounded-full border px-2 py-0.5 text-[.6rem] font-extrabold tracking-wider uppercase ${
              w.kind === 'consolidate'
                ? 'border-[rgba(96,165,250,.3)] bg-[rgba(96,165,250,.2)] text-[#93c5fd]'
                : 'border-[rgba(249,115,22,.3)] bg-[rgba(249,115,22,.2)] text-[#fb923c]'
            }`}
          >
            {w.kind === 'consolidate' ? '必记' : '预习'}
          </span>
        }
        onBack={() => void backToWeekView()}
        onStash={() => void stashSession()}
        isStashing={isStashing}
        onPrev={() => setStudyIdx(studyIdx - 1)}
        onNext={() => setStudyIdx(studyIdx + 1)}
        onComplete={startQuiz}
        showExitPreview
        completeButtonText="✅ 开始测试 →"
      />
    )
  }

  // ── QUIZ ─────────────────────────────────────────────────────────────────
  if (phase === 'quiz' && currentQuestion) {
    // Stars available this run: A/B = 1, C/D = 2 per question
    const possibleStars = quizQs.reduce(
      (sum, qq) => sum + (qq.type === 'C' || qq.type === 'D' ? 2 : 1),
      0,
    )
    return (
      <div className={`px-4 py-5 ${embedded ? 'w-full min-w-0' : 'mx-auto max-w-[1280px]'}`}>
        <div className="mb-2 flex items-center gap-3 py-3">
          <Button
            onClick={() => {
              setQuizQKeys([])
              setCurQ(0)
              setScore(0)
              quizResultBuffer.current = []
              setStudyIdx(0)
              setPhase('study')
            }}
            variant="outline"
            color="gray"
            size="2"
            className="shrink-0"
          >
            ← 回到记忆
          </Button>
          <Button
            type="button"
            onClick={() => void stashSession()}
            disabled={isStashing}
            variant="soft"
            color="amber"
            size="2"
            className="shrink-0"
          >
            {isStashing ? '暂存中…' : '💾 暂存'}
          </Button>
          <div className="font-fredoka text-[1.1rem] text-[var(--wm-text)]">✏️ 单词测试</div>
          {inReinforcement && (
            <span className="font-fredoka inline-flex items-center gap-1 rounded-full bg-teal-600 px-2.5 py-1 text-[10px] font-black tracking-wide text-white shadow-[0_2px_0_rgba(0,0,0,.15)]">
              🌱 巩固阶段
            </span>
          )}
          {/* A–D 的题型与奖励信息在题卡 badge 里已有；这里只为无 badge 的 E/F 题型保留 */}
          {!/^[A-D]$/.test(currentQuestion.type) && (
            <div className="ml-auto hidden text-[11px] font-bold text-[var(--wm-text-dim)] sm:block">
              题型 {currentQuestion.type} ·{' '}
              {currentQuestion.type === 'C' || currentQuestion.type === 'D' ? '+2⭐/题' : '+1⭐/题'}
            </div>
          )}
        </div>

        {/* Live red star progress for this quiz */}
        <div className="mb-3 rounded-2xl border border-[rgba(244,63,94,.28)] bg-[rgba(244,63,94,.08)] px-4 py-2.5">
          <StarProgressBar
            color="red"
            target={Math.max(1, possibleStars)}
            label="本次练习红月亮"
            compact
            appearance="dark"
            layout="inline"
          />
        </div>

        {/*<RescueListBadge items={[...rescue.retryList, ...rescue.eatenList]} />*/}

        {rescueReview ? (
          <RescueReviewCarousel
            words={rescueReview}
            onStartPractice={() => {
              // Mark every reviewed word as seen (flashcard_done) before practice starts.
              rescueReview.forEach((w) => rescue.advance(assignmentKey(w), 'correct'))
              setRescueReview(null)
            }}
          />
        ) : currentQuestion.type === 'E' || currentQuestion.type === 'F' ? (
          <Flex direction="column" gap="2" key={curQ}>
            <PlanExtraQuestionView question={currentQuestion} word={currentQuestion.word} owner={user?.id}
              disabled={runner.answered} buttonStyle={practiceButtonStyle} wrongChoices={runner.wrongChoices}
              onAnswer={value => runner.handleMCAnswer(value, currentQuestion.answer)} />
            {runner.attempt === 'retry' && <Text role="status">再试一次。</Text>}
            {runner.answered && <Text role="status">{runner.wasCorrect ? '答对了！' : `正确答案是 ${currentQuestion.answer}。`}</Text>}
            {runner.answered && !runner.wasCorrect && <Button onClick={runner.requestAdvance}>下一题</Button>}
          </Flex>
        ) : (
          <QuizQuestionBody
            fullWidth={embedded}
            question={currentQuestion}
            options={quizOptions}
            score={score}
            total={quizQs.length}
            runner={runner}
            questionKey={curQ}
            onHelpReveal={handleHelpReveal}
            onMagicReveal={handleHelpReveal}
            spellButtonStyle={practiceButtonStyle}
            eatenSceneActive={eatenScene !== null}
          />
        )}

        {plan.practice && isSettling && <Text role="status" size="2">正在保存练习进度…</Text>}
        {plan.practice && sessionError && <Flex gap="2" align="center">
          <Text role="alert" size="2">{sessionError}</Text>
          <Button type="button" onClick={() => void finishConfiguredQuiz()}>重试保存</Button>
        </Flex>}

        <MonsterEatScene
          entry={eatenScene?.entry ?? null}
          monsterIdx={eatenScene?.monsterIdx ?? 0}
          isAbbreviated={eatenScene?.isAbbreviated ?? false}
          onDismiss={() => {
            setEatenScene(null)
            nextQ()
          }}
        />
      </div>
    )
  }

  // ── DONE ─────────────────────────────────────────────────────────────────
  if (phase === 'done') {
    const isSubTask = currentSubTask !== 'all'
    const otherSubTask: 'consolidate' | 'preview' =
      currentSubTask === 'consolidate' ? 'preview' : 'consolidate'
    const dayIndex2 = selectedDate ? plan.days.findIndex((d) => d.date === selectedDate) : -1
    const sessionForDone =
      isSubTask && dayIndex2 >= 0 ? getDailySessionWords(plan, vocab, masteryMap, dayIndex2) : []
    const hasOtherWords = sessionForDone.some((s) => s.kind === otherSubTask)
    const otherAlreadyDone =
      otherSubTask === 'consolidate'
        ? plan.progress[selectedDate ?? '']?.consolidateDone === true
        : plan.progress[selectedDate ?? '']?.previewDone === true

    const total = quizQs.length
    const pct = total ? Math.round((score / total) * 100) : 0
    const masteredCount = words.filter(
      (w) =>
        getWordMasteryLevel(
          masteryMap[`${w.entry.unit}::${w.entry.lesson}::${w.entry.word}`]?.correct ?? 0,
        ) === 3,
    ).length

    return (
      <>
        <DoneSummary
          fullWidth={embedded}
          score={score}
          total={total}
          scoreColorClass="text-[#d97706]"
          starsEarned={lastStarsEarned}
          detailLine={
            <>
              正确率 {pct}% · {words.length} 个
              {currentSubTask === 'consolidate'
                ? '必记'
                : currentSubTask === 'preview'
                  ? '预习'
                  : ''}
              词
              {selectedDate &&
                ` · ${fmtDate(selectedDate)} ${cnDays[plan.days.findIndex((d) => d.date === selectedDate)]}`}
            </>
          }
          masteredCount={plan.practice ? undefined : masteredCount}
          wordsCount={words.length}
          actions={
            <>
              <Button onClick={() => plan.practice && selectedDate ? startStudy(selectedDate, currentSubTask) : startQuiz()}
                variant="solid" color="amber" size="2">🔄 重新测试</Button>
              {plan.practice?.mode === 'adaptive' && selectedDate && currentSubTask !== 'preview' &&
                <Button variant="soft" size="2" onClick={() => void beginConfiguredQuiz(selectedDate, 'consolidate', true)}>
                  继续进阶练习
                </Button>}
              {sessionError && <Text role="status" size="2">{sessionError}</Text>}
              <Button
                onClick={() => {
                  rescue.clear()
                  setPhase('week-view')
                }}
                variant="ghost"
                color="gray"
                size="2"
              >
                {embedded ? '返回本次练习' : isDailyPlan ? '返回日计划' : '返回多日计划'}
              </Button>
              {isSubTask && hasOtherWords && !otherAlreadyDone && selectedDate && (
                <Button
                  onClick={() => startStudy(selectedDate, otherSubTask)}
                  variant="solid"
                  color={otherSubTask === 'consolidate' ? 'blue' : 'orange'}
                  size="2"
                >
                  {otherSubTask === 'consolidate' ? '📘 继续必记练习 →' : '🔖 继续预习练习 →'}
                </Button>
              )}
            </>
          }
        />
        {configuredProgress && <Flex gap="3" wrap="wrap" justify="center" align="center">
          <Text size="2">必做已练 {configuredProgress.requiredPractised}/{configuredProgress.requiredToday}</Text>
          <Text size="2">{isDailyPlan ? `独立默写 ${configuredProgress.requiredSpelled}/${configuredProgress.requiredToday}`
            : `默写达标 ${configuredProgress.requiredMastered}/${configuredProgress.requiredTotal}`}</Text>
          <Text size="2">预习覆盖 {configuredProgress.previewCovered}/{configuredProgress.previewTotal}</Text>
          <EnglishPlanProgressHelp daily={isDailyPlan} />
        </Flex>}
        <RescueCompletionView eatenList={rescue.eatenList} />
        <MasteryStatusPanel
          vocab={vocab}
          masteryMap={masteryMap}
          orderedWordsInScope={planOrderedVocab}
          panelTitle={isDailyPlan ? '日计划词汇学习状态' : '本周词汇学习状态'}
        />
      </>
    )
  }

  return null
}
