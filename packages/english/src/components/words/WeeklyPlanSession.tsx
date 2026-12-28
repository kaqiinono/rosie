'use client'

import { PracticeCompanion } from '@rosie/ui'

import { exchangeDayCodes, exchangeSessionCodes } from '../../utils/englishQuizCodec'
import { questionStars } from '../../utils/englishQuestionTypes'
import { useState, useMemo, useCallback, useRef, useEffect, type MutableRefObject } from 'react'
import type {
  WordEntry,
  WordPracticeResult,
  EnglishPlanAttempt,
  EnglishPlanPair,
  SpellingLevel,
  EnglishPlanQuestionFormat,
  QuizType,
  WeeklyPlan,
  WeekDayProgress,
  RescueRole,
  WeeklyPlanSessionStash,
} from '@rosie/core'
import {
  clearLocalSessionSnapshot,
  decodeWeeklyPlanProgress,
  pickBestPendingSnapshot,
  planAssignmentKey,
  resumablePlanSession,
  writeLocalSessionSnapshot,
} from '../../utils/weeklyPlanProgress'
import {
  buildQuizOptions,
  buildReinforcementQuestions,
  classifyPlanWords,
  getDailySessionWords,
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
import PlanAnswerCard from './PlanAnswerCard'
import QuizQuestionBody from './QuizQuestionBody'
import PlanExtraQuestionView from './PlanExtraQuestionView'
import SessionLoadingState from './SessionLoadingState'
import { useQuizRunner } from './useQuizRunner'
import { vocabularyEvidence, type QuizCommitInfo } from './useQuizRunner'
import { useRescueQueue } from '../../hooks/useRescueQueue'
import RescueReviewCarousel from './RescueReviewCarousel'
import RescueCompletionView from './RescueCompletionView'
import MasteryStatusPanel from './MasteryStatusPanel'
import StudyPhase from './StudyPhase'
import DoneSummary from './DoneSummary'
import EnglishPlanProgressHelp from './EnglishPlanProgressHelp'
import WeeklyPlanDayGrid from './WeeklyPlanDayGrid'
import WeeklyPlanActions from './WeeklyPlanActions'
import { useAuth } from '@rosie/core'
import { useWordsContext } from '../../WordsContext'
import { useImmersive } from '@rosie/core'
import { usePracticePendingLifecycle, type PracticePendingEnvelope } from '@rosie/core'
import { useStarHud } from '@rosie/rewards'
import { StarProgressBar } from '@rosie/rewards'
import { notifyPlanCompletion, patchWeeklyPendingSession, patchWeeklyPlanCloudProgress } from '@rosie/core'
import {
  selectedPlanWordTypes, buildConfiguredPlanQuestions, configuredPreviewAccess, configuredPlanProgress,
  configuredQuestionStage, configuredRoundWords, planAnswerCorrect, type ConfiguredPlanQuestion,
} from '../../utils/configuredEnglishPlan'
import { planPairProgress, type PlanLevelMap } from '../../utils/planQuestionPairs'
import { readEnglishPlanLevels } from '../../utils/englishPlanLevels'
import { orderPlanQuestions } from '../../utils/planQuestionOrder'
import { supportsPlanType } from '../../utils/planQuestionMaterials'
import { englishPlanDayCompleted, englishPlanToday } from '../../utils/englishPlanDate'
import { saveConfiguredPlanProgress } from '../../utils/saveConfiguredPlanProgress'
import { createRoundStars } from '../../utils/roundStars'
import { todayStr } from '@rosie/core'
import { Button, Flex, Text } from '@rosie/ui/themes'
import { englishWeeklyPlansStore } from '../../hooks/useWeeklyPlan'
import { wordEntriesStore } from '../../hooks/useWordData'

type WeeklyPlanSessionProps = {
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

function PreviewUnlockProgress({ progress }: { progress: ReturnType<typeof configuredPlanProgress> }) {
  const { previewAccess, previewToday } = progress
  if (previewAccess.dynamic) return <>累计解锁 {previewAccess.unlocked.size}/{progress.previewTotal} 个预习词
    {' · '}本日新解锁 {previewAccess.unlocked.size - previewAccess.carried} 个</>
  return <>当日预习已解锁 {previewAccess.unlocked.size}/{previewToday}
    {previewAccess.limit < previewToday && <>（最多 {previewAccess.limit} 个）</>}
  </>
}

function levelLabel({ level, mastered }: Pick<EnglishPlanPair, 'level' | 'mastered'>) {
  return mastered ? '已达标' : `Lv${level}`
}

function questionStage(pair: EnglishPlanPair) {
  const activity = pair.single === 'preview' ? '预习'
    : pair.single === 'consolidate' ? '必做复习' : pair.position === 1 ? '巩固' : '挑战'
  return `${levelLabel(pair)} · ${activity}`
}

type DpQuizQ = EnglishPlanQuestionFormat & {
  pair?: EnglishPlanPair
  spellingLevel?: SpellingLevel
  word: WordEntry
  kind: WordKind
  revealedHalf?: number
  rescueRole?: RescueRole
}
type PlanSlot = ConfiguredPlanQuestion & { rescueRole?: RescueRole }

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
    .map<PlanPracticeResult | null>(({ key, correct, answeredAt, evidence, planAttempt }) => {
      const entry = entriesByKey.get(key)
      return entry ? { entry, correct, answeredAt, evidence, planAttempt } : null
    })
    .filter((r): r is PlanPracticeResult => r !== null)
  handlers.setPhase(snap.phase)
}

/** Keep unrelated dates and the other device's session when updating a day. */
async function saveProgressToCloud(
  userId: string,
  plan: WeeklyPlan,
  change: { date: string } | { session: WeeklyPlanSessionStash | null; through: string },
): Promise<boolean> {
  if (!plan.id) return false
  try {
    const result = 'date' in change
      ? await patchWeeklyPlanCloudProgress(userId, plan.id, current => {
          const previous = decodeWeeklyPlanProgress(current).progress[change.date]
          return { ...current, [change.date]: exchangeDayCodes({ ...previous, ...plan.progress[change.date] }) }
        })
      : await patchWeeklyPendingSession(userId, plan.id, change.session, change.through)
    if (!result) return false
    const saved = decodeWeeklyPlanProgress(result)
    englishWeeklyPlansStore.patchSessionData(userId, plans =>
      plans.map(item => item.id === plan.id ? { ...item, ...saved } : item))
    return true
  } catch (err) {
    console.error('[weekly-plan] progress save failed', err)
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
  const paired = initialPlan.practice?.mode === 'adaptive'
  const usesFullVocabulary = isDailyPlan || Boolean(initialPlan.practice)
  const fullVocabulary = wordEntriesStore.useSessionData(usesFullVocabulary ? user : null)
  const vocab = usesFullVocabulary ? fullVocabulary.data : suppliedVocab
  const { dailyWordEntryIds } = initialPlan
  const assignmentKey = useCallback((entry: WordEntry) => planWordKey({ dailyWordEntryIds }, entry), [dailyWordEntryIds])
  const entriesByKey = useMemo(() => planWordIndex({ dailyWordEntryIds }, vocab), [dailyWordEntryIds, vocab])
  const dailyAssignment = useMemo(() => planAssignmentKey(initialPlan), [initialPlan])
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
    pickBestPendingSnapshot(user?.id, initialPlan.id, initialPlan.pendingSession, initialPlan),
  )
  const requestedDate = startDate ?? (initialPlan.practice && autoStart
    ? (isDailyPlan ? initialPlan.weekStart : englishPlanToday()) : null)
  const otherDatePending = (embedded || (initialPlan.practice && autoStart)) && requestedDate &&
    initialSnapshot && initialSnapshot.selectedDate !== requestedDate
    ? initialSnapshot : null
  const snap0 = useMemo(() => otherDatePending ? null : resumablePlanSession(initialPlan, initialSnapshot),
    [otherDatePending, initialPlan, initialSnapshot])
  const latestSessionAt = useRef(initialSnapshot?.savedAt)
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

  const [consolidateTypes, setConsolidateTypes] = useState<Set<QuizType>>(
    new Set(['A', 'C', 'E']),
  )
  const [previewTypes, setPreviewTypes] = useState<Set<QuizType>>(new Set(['A', 'B']))

  // Type E is enabled per-word based on whether the word's own lesson has a
  // passage sentence — completely decoupled from the plan's ⭐ focus marker
  // (which is a plan-level annotation, not a feature gate).
  const canUsePassage = useCallback((entry: WordEntry) => {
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
  const [pairAnswer, setPairAnswer] = useState<WeeklyPlanSessionStash['currentPairAnswer']>(snap0?.currentPairAnswer)
  const [completedSpelling, setCompletedSpelling] = useState(snap0?.completedSpelling)
  const [score, setScore] = useState(() => snap0?.quizResults.filter((r) => r.correct).length ?? 0)
  const [lastStarsEarned, setLastStarsEarned] = useState(snap0?.starsAwarded ?? 0)
  // The result includes confirmed receipts for the main quiz and all its extra questions.
  const starsAwardedThisRunRef = useRef(createRoundStars(snap0?.starsAwarded, snap0?.rewardRoundId))
  const quizResultBuffer = useRef<PlanPracticeResult[]>([])
  // 🎈 帮助按钮：每揭一个字母 helpClicks[wordKey] += 1；练习结束后按计数追加 Type-C 巩固题。
  const [helpClicks, setHelpClicks] = useState<Record<string, number>>({})
  const [reinforcementAppended, setReinforcementAppended] = useState(false)
  const [mainPassSnapshot, setMainPassSnapshot] = useState<{ score: number; total: number } | null>(
    null,
  )

  const rescue = useRescueQueue({ planId: plan.id ?? '', dateKey: selectedDate ?? 'none' })
  // Eaten words to review in the manual carousel before the practice round begins.
  const [rescueReview, setRescueReview] = useState<WordEntry[] | null>(null)

  // One-time: hydrate quizResultBuffer (ref write — no setState) and activate immersive mode
  useEffect(() => {
    if (hydrationDone.current || !snap0 || !entriesByKey.size) return
    hydrationDone.current = true
    quizResultBuffer.current = snap0.quizResults
      .map<PlanPracticeResult | null>(({ key, correct, answeredAt, evidence, planAttempt }) => {
        const entry = entriesByKey.get(key)
        return entry ? { entry, correct, answeredAt, evidence, planAttempt } : null
      })
      .filter((r): r is PlanPracticeResult => r !== null)
    setIsImmersive(true)
  }, [snap0, entriesByKey, setIsImmersive])

  const buildCurrentStash = useCallback((): WeeklyPlanSessionStash | null => {
    if (phase !== 'study' && phase !== 'quiz') return null
    return {
      version: 3,
      rewardRoundId: starsAwardedThisRunRef.current.id,
      starsAwarded: starsAwardedThisRunRef.current.total,
      savedAt: new Date().toISOString(),
      dailyAssignment,
      phase,
      selectedDate: selectedDate ?? '',
      subTask: currentSubTask,
      studyIdx,
      words: wordKeys,
      quizQs: quizQKeys,
      curQ,
      ...(quizQKeys[curQ]?.pair && pairAnswer && { currentPairAnswer: pairAnswer }),
      completedSpelling,
      quizResults: quizResultBuffer.current
        .slice(0, curQ + (completedSpelling ? 1 : 0))
        .map(({ entry, correct, answeredAt, evidence, planAttempt }) => ({
          key: assignmentKey(entry), correct, answeredAt, evidence, planAttempt,
        })),
    }
  }, [phase, selectedDate, currentSubTask, studyIdx, wordKeys, quizQKeys, curQ, pairAnswer, completedSpelling, dailyAssignment, assignmentKey])

  const cloudUpsertWeekly = useCallback(
    async (env: PracticePendingEnvelope<WeeklyPlanSessionStash>) => {
      if (!user || !plan.id) return
      // The lifecycle writes the same envelope to local storage and cloud backup.
      const stash = exchangeSessionCodes(env.stash)
      const updated: WeeklyPlan = { ...planRef.current, pendingSession: stash }
      planRef.current = updated
      setPlan(updated)
      // Throwing here is how flushCloudNow learns the upload failed and leaves the
      // revision marked unsynced so the homepage「备份进度」button can retry it.
      if (!(await saveProgressToCloud(user.id, updated, { session: env.stash, through: stash.savedAt }))) {
        throw new Error('weekly plan progress save failed')
      }
    },
    [user, plan.id],
  )

  const hasProgress = phase === 'study' ? studyIdx > 0 : curQ > 0 || Boolean(pairAnswer || lastStarsEarned)
  const { flushCloudNow } = usePracticePendingLifecycle({
    enabled: (phase === 'study' || phase === 'quiz') && Boolean(plan.id),
    userId: user?.id,
    kind: 'english_weekly',
    scopeKey: plan.id ?? '',
    getEnvelope: () => {
      // A missing local revision after an earlier save may have been cleared in another tab.
      if (latestSessionAt.current) return null
      if (!hasProgress && !quizResultBuffer.current.length) return null
      const stash = buildCurrentStash()
      if (!stash) return null
      latestSessionAt.current = stash.savedAt
      return {
        version: 1,
        savedAt: stash.savedAt,
        date: todayStr(),
        stash: exchangeSessionCodes(stash),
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

  const previousPhase = useRef(phase)
  // Persist active session to localStorage on every relevant state change.
  // Only clear on completion — returning to week-view (e.g. study ← 返回) must
  // keep the snapshot so leaving the page and coming back resumes progress.
  useEffect(() => {
    const from = previousPhase.current
    previousPhase.current = phase
    if (!plan.id) return
    if (phase === 'done') {
      clearLocalSessionSnapshot(user?.id, plan.id, latestSessionAt.current)
      return
    }
    if (phase !== 'study' && phase !== 'quiz') return
    // 回到记忆 and a subsequent restart replace the saved phase even at index zero.
    // Opening a fresh card or question still creates no draft.
    const replacePhase = latestSessionAt.current && from !== phase && (from === 'study' || from === 'quiz')
    if (!hasProgress && !quizResultBuffer.current.length && !replacePhase) return
    const stash = buildCurrentStash()
    if (stash) {
      latestSessionAt.current = stash.savedAt
      writeLocalSessionSnapshot(user?.id, plan.id, stash)
    }
  }, [user?.id, plan.id, phase, buildCurrentStash, lastStarsEarned, hasProgress])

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
      if (!user) return false
      const current = planRef.current
      const updated: WeeklyPlan = {
        ...current,
        progress: { ...current.progress, [date]: progress },
      }
      const saved = await saveProgressToCloud(user.id, updated, { date })
      if (!saved) return false
      planRef.current = updated
      setPlan(updated)
      if (englishPlanDayCompleted(updated, date) && !englishPlanDayCompleted(current, date)) {
        notifyPlanCompletion(user.id, 'english', date)
      }
      return true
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

  // Only the expanded day needs a summary. Returning from a settled round
  // creates a new request even when the selected date has not changed.
  const [levelRetry, setLevelRetry] = useState(0)
  const levelRequest = useMemo(() => {
    if (!paired || !user?.id || phase !== 'week-view' || !selectedDate || (embedded && startDate)) return null
    const access = configuredPreviewAccess(plan, selectedDate)
    const entries = [...access.required, ...access.unlocked].flatMap(key => entriesByKey.get(key) ?? [])
    return { owner: user.id, entries, levelRetry }
  }, [paired, user?.id, phase, selectedDate, embedded, startDate, plan, entriesByKey, levelRetry])
  const [levelSummary, setLevelSummary] = useState<{ request: typeof levelRequest; levels: PlanLevelMap | null }>()
  useEffect(() => {
    if (!levelRequest) return
    let active = true
    void readEnglishPlanLevels(levelRequest.owner, levelRequest.entries, vocab).then(
      levels => { if (active) setLevelSummary({ request: levelRequest, levels }) },
      () => { if (active) setLevelSummary({ request: levelRequest, levels: null }) },
    )
    return () => { active = false }
  }, [levelRequest, vocab])

  const clearPendingSession = useCallback(async () => {
    if (!plan.id) return
    const through = latestSessionAt.current ?? planRef.current.pendingSession?.savedAt
    if (through) clearLocalSessionSnapshot(user?.id, plan.id, through)
    latestSessionAt.current = undefined
    if (!planRef.current.pendingSession) return
    const updated: WeeklyPlan = { ...planRef.current, pendingSession: undefined }
    planRef.current = updated
    setPlan(updated)
    if (user && through) await saveProgressToCloud(user.id, updated, { session: null, through })
  }, [user, plan.id])

  const stashSession = useCallback(async () => {
    if (!user || !plan.id) return
    const stash = buildCurrentStash()
    if (!stash) return
    setIsStashing(true)
    try {
      // Explicitly saving the first card is allowed even before the first answer.
      if (!hasProgress) {
        latestSessionAt.current = stash.savedAt
        writeLocalSessionSnapshot(user.id, plan.id, stash)
      }
      const synced = await flushCloudNow()
      setStashToast(
        synced ? '已暂存到云端，换设备也可继续' : '已暂存在本机，云端备份失败，可稍后在首页重试',
      )
      setPhase('week-view')
      exitImmersive()
    } finally {
      setIsStashing(false)
    }
  }, [user, plan.id, buildCurrentStash, flushCloudNow, exitImmersive, hasProgress])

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
    if (user) void saveProgressToCloud(user.id, updated, { session: null, through: latestSessionAt.current ?? new Date().toISOString() })
  }, [phase, plan.id, plan.practice, user])

  const beginConfiguredQuiz = useCallback(async (date: string, subTask: 'all' | WordKind) => {
    if (sessionStarting.current || !user) return
    const session = buildSessionWords(date)
    const access = configuredPreviewAccess(planRef.current, date)
    const available = new Set(session.map(word => assignmentKey(word.entry)))
    const needsPreview = subTask !== 'consolidate' || access.mixPreview
    if ((subTask !== 'preview' && access.required.some(key => !available.has(key))) ||
      (needsPreview && [...access.unlocked].some(key => !available.has(key)))) {
      setSessionError('词库里缺少计划安排的单词，请修改课程或重新读取词库。')
      return
    }
    const words = configuredRoundWords(planRef.current, date, session, subTask, access)
    if (!words.length) {
      setSessionError(subTask === 'preview' ? '先独立默写对一个必记词，就能解锁预习词。' : '这一天暂无可练习的单词。')
      return
    }
    sessionStarting.current = true
    setSessionError('')
    try {
      const levels = paired ? await readEnglishPlanLevels(user.id, words.map(word => word.entry), vocab) : undefined
      const slots = buildConfiguredPlanQuestions(planRef.current, words, Date.now(), canUsePassage, {
        vocabulary: vocab, owner: user.id, levels,
      })
      if (!slots.length) {
        setSessionError('这轮已完成，可以下次再练。')
        return
      }
      await clearPendingSession()
      setSelectedDate(date)
      setCurrentSubTask(subTask === 'consolidate' && words.some(word => word.kind === 'preview') ? 'all' : subTask)
      const included = new Set(slots.map(slot => slot.key))
      setWordKeys(words.filter(word => included.has(assignmentKey(word.entry)))
        .map(({ entry, kind }) => ({ key: assignmentKey(entry), kind })))
      setQuizQKeys(slots)
      setPairAnswer(undefined)
      setCompletedSpelling(undefined)
      quizResultBuffer.current = []
      setCurQ(0)
      setScore(0)
      setLastStarsEarned(0)
      starsAwardedThisRunRef.current = createRoundStars()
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
  }, [user, paired, vocab, buildSessionWords, canUsePassage, clearPendingSession, setIsImmersive, assignmentKey])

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
      setCompletedSpelling(undefined)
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

  const getPendingSession = useCallback(() => resumablePlanSession(plan,
    pickBestPendingSnapshot(user?.id, plan.id, plan.pendingSession, plan)),
  [user?.id, plan])

  const resumePendingSession = useCallback(() => {
    const snap = getPendingSession()
    if (!snap || (embedded && startDate && snap.selectedDate !== startDate)) return
    if (starsAwardedThisRunRef.current.id !== snap.rewardRoundId) {
      starsAwardedThisRunRef.current = createRoundStars(snap.starsAwarded, snap.rewardRoundId)
    }
    setPairAnswer(snap.currentPairAnswer)
    setCompletedSpelling(snap.completedSpelling)
    setSessionError('')
    setLastStarsEarned(starsAwardedThisRunRef.current.total)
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
  }, [getPendingSession, entriesByKey, setIsImmersive, embedded, startDate])

  const startQuiz = useCallback(() => {
    if (plan.practice && selectedDate) {
      void beginConfiguredQuiz(selectedDate, currentSubTask)
      return
    }
    setSessionError('')
    const seed = Date.now()
    const shuffled = shuffle(words, seed)
    const groups = shuffled.map((w) => {
      const mixed = planLessonMode(plan, w.entry) === 'both'
      const typesForWord = w.kind === 'consolidate' ? consolidateTypes : previewTypes
      let types = normalizeQuizTypes(mixed ? [...consolidateTypes, ...previewTypes] : [...typesForWord])
      // Type E requires the word to be in the focus lesson AND have a passage sentence.
      // Filter out E for ineligible words rather than skipping the whole word.
      if (types.includes('E') && !canUsePassage(w.entry)) {
        types = types.filter((t) => t !== 'E')
      }
      return types.map((t) => ({ key: assignmentKey(w.entry), type: t, kind: w.kind }))
    })
    const qs = orderPlanQuestions(groups, shuffled, seed + 1)
      .map(slot => slot.type === 'C' ? { ...slot, spellingLevel: 6 as const } : slot)
    rescue.clear()
    quizResultBuffer.current = []
    setQuizQKeys(qs)
    setCurQ(0)
    setScore(0)
    setLastStarsEarned(0)
    starsAwardedThisRunRef.current = createRoundStars()
    setHelpClicks({})
    setReinforcementAppended(false)
    setMainPassSnapshot(null)
    setPhase('quiz')
  }, [words, plan, selectedDate, currentSubTask, beginConfiguredQuiz, consolidateTypes, previewTypes, canUsePassage, rescue, assignmentKey])

  const handleAnswer = useCallback(
    (info: QuizCommitInfo) => {
      const q = quizQs[curQ]
      if (!q) return
      setCompletedSpelling(info.completedSpelling)
      const k = assignmentKey(q.word)
      const scoredCorrect = planAnswerCorrect(info, !!plan.practice)
      if (scoredCorrect) setScore((s) => s + 1)

      if (plan.practice) {
        const task = configuredQuestionStage(q)
        const assisted = q.type === 'C' && (Boolean(q.revealedHalf) || (q.spellingLevel ?? 6) < 6)
        const usedHint = Boolean(info.usedContextHint || (q.pair ? pairAnswer?.usedHint : helpClicks[k]))
        const usedHelp = assisted || usedHint
        const answeredAt = info.answeredAt ?? new Date().toISOString()
        const planAttempt: EnglishPlanAttempt = {
          id: crypto.randomUUID(), key: k, wordEntryId: q.word.id, task,
          day: englishPlanToday(new Date(answeredAt)), at: answeredAt,
          spellingLevel: q.spellingLevel,
          ...(q.pair && { pair: q.pair, usedHint }),
          correct: scoredCorrect, independent: !usedHelp && !info.usedRetry,
        }
        quizResultBuffer.current.push({
          entry: q.word,
          correct: planAttempt.correct,
          answeredAt,
          planAttempt,
          evidence: task === 'cloze' ? undefined : vocabularyEvidence(q, info, usedHelp),
        })
      } else if (!q.rescueRole && q.type !== 'D' && q.type !== 'F') {
        // main-round original question
        if (info.finalCorrect && info.usedRetry) {
          rescue.enqueueHalf(q.word, q.type, k)
        } else if (!info.finalCorrect) {
          rescue.enqueueEaten(q.word, q.type, k)
        }
        quizResultBuffer.current.push({
          entry: q.word,
          correct: info.finalCorrect,
          answeredAt: info.answeredAt,
          evidence: vocabularyEvidence(q, info, (helpClicks[k] ?? 0) > 0),
        })
      } else {
        // reinforcement/rescue-ladder question: advance its queue stage
        rescue.advance(k, info.finalCorrect ? 'correct' : 'wrong')
      }
      if (info.finalCorrect) {
        const amount = questionStars(q.type)
        const round = starsAwardedThisRunRef.current
        round.track(amount, awardStars('red', amount, {
          soundOnly: true, operationId: `weekly:${round.id}:${curQ}`,
        }), total => {
          if (round === starsAwardedThisRunRef.current && !sessionSettling.current) setLastStarsEarned(total)
        })
      }
    },
    [quizQs, curQ, awardStars, rescue, helpClicks, pairAnswer, plan.practice, assignmentKey],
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
      const firstCorrect = answers.filter(answer => answer.correct).length
      const percent = Math.round(100 * firstCorrect / answers.length)
      const saved = await saveConfiguredPlanProgress(user.id, current.id, selectedDate, answers, percent, true, latestSessionAt.current)
      const updated = { ...current, ...saved }
      if (englishPlanDayCompleted(updated, selectedDate) && !englishPlanDayCompleted(current, selectedDate)) {
        notifyPlanCompletion(user.id, 'english', selectedDate)
      }
      planRef.current = updated
      setPlan(updated)
      setScore(firstCorrect)
      recordBatch(results.filter(({ planAttempt }) => planAttempt && planAttempt.task !== 'cloze' &&
        planAttempt.task !== 'D' && (planAttempt.task !== 'C' || planAttempt.independent)))
      setLastStarsEarned(await starsAwardedThisRunRef.current.settled())
      quizResultBuffer.current = []
      clearLocalSessionSnapshot(user.id, current.id, latestSessionAt.current)
      setPhase('done')
    } catch (error) {
      setSessionError(error instanceof Error ? error.message : '练习进度暂时无法保存，请重试。')
    } finally {
      sessionSettling.current = false
      setIsSettling(false)
    }
  }, [user, selectedDate, recordBatch])

  const nextQ = useCallback(() => {
    if (sessionSettling.current) return
    const next = curQ + 1
    if (next < quizQs.length) {
      setPairAnswer(undefined)
      setCompletedSpelling(undefined)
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
        setCompletedSpelling(undefined)
        setCurQ(next)
        return
      }
    }

    // Truly done — day progress reflects main-pass score (snapshot if reinforcement ran).
    const baseScore =
      mainPassSnapshot?.score ?? quizResultBuffer.current.filter((r) => r.correct).length
    const baseTotal = mainPassSnapshot?.total ?? quizQs.length
    const pct = baseTotal > 0 ? Math.round((baseScore / baseTotal) * 100) : 0
    let progressSaved = Promise.resolve(false)
    if (selectedDate) {
      const existing = planRef.current.progress[selectedDate] ?? {}

      if (currentSubTask === 'all') {
        // Original behavior: mark the whole day done
        progressSaved = updateDayProgress(selectedDate, {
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

        progressSaved = updateDayProgress(selectedDate, {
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
    const round = starsAwardedThisRunRef.current
    sessionSettling.current = true
    setSessionError('')
    setIsSettling(true)
    void Promise.all([progressSaved, round.settled()]).then(([saved, total]) => {
      sessionSettling.current = false
      setIsSettling(false)
      if (round !== starsAwardedThisRunRef.current) return
      if (!saved) {
        setSessionError('练习进度暂时无法保存，请重试。')
        return
      }
      recordBatch(masteryBatch)
      setLastStarsEarned(total)
      quizResultBuffer.current = []
      setPhase('done')
    })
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
    if (!currentQuestion || currentQuestion.type === 'D' || currentQuestion.type === 'F') return []
    const seed = currentQuestion.pair ? parseInt(currentQuestion.pair.id.slice(0, 8), 16) : curQ * 997 + quizQs.length
    return buildQuizOptions(currentQuestion.word, vocab, seed)
  }, [currentQuestion, curQ, quizQs.length, vocab])

  const handleHelpReveal = useCallback(() => {
    if (!currentQuestion) return
    if (currentQuestion.pair) {
      setPairAnswer(previous => ({ ...previous, usedHint: true }))
      return
    }
    const k = assignmentKey(currentQuestion.word)
    setHelpClicks((prev) => ({ ...prev, [k]: 1 }))
  }, [currentQuestion, assignmentKey])

  const runner = useQuizRunner({
    question: currentQuestion,
    pauseAutoAdvance: isStashing || phase !== 'quiz',
    onCommit: handleAnswer,
    onAdvance: nextQ,
    resumeSpelling: completedSpelling,
    resumeMiss: currentQuestion?.pair && pairAnswer?.firstMiss !== undefined
      ? { answer: pairAnswer.firstMiss, final: false } : undefined,
    onMiss: currentQuestion?.pair ? miss => {
      if (!miss.final) setPairAnswer(previous => ({ ...previous, firstMiss: miss.answer }))
    } : undefined,
    onContextHint: currentQuestion?.pair ? handleHelpReveal : undefined,
  })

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
      const pending = getPendingSession()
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
          {summary.previewAccess.progressive && <Text size="2"><PreviewUnlockProgress progress={summary} /></Text>}
          <EnglishPlanProgressHelp daily={isDailyPlan} adaptive={paired} />
        </Flex>}
        <Flex gap="2" wrap="wrap">
          <Button disabled={!available} onClick={() => resume ? resumePendingSession()
            : startStudy(startDate, summary?.requiredToday ? 'consolidate' : 'all')}>
            {resume ? '继续本次练习' : summary?.previewAccess.mixPreview
              ? '巩固和预习' : summary?.requiredToday ? '开始必做' : '开始本次练习'}
          </Button>
          {!resume && Boolean(summary?.requiredToday && summary.previewAccess.unlocked.size) &&
            <Button color="orange" variant="soft" onClick={() => startStudy(startDate, 'preview')}>练习预习词</Button>}
        </Flex>
      </Flex>
    }
    const today = todayStr()
    const singleDay = isDailyPlan && plan.days.length === 1 ? plan.days[0] : undefined
    const weeklyTotal = [...planClassification.values()].filter(kind => kind === 'consolidate').length
    const pendingSessionSnap = getPendingSession()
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
          <div className="rounded-[20px] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-4 sm:p-6">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="font-fredoka text-2xl [overflow-wrap:anywhere] text-[#f59e0b]">
                  {englishPlanDisplayName(plan)}
                </div>
                {singleDay ? (
                  <Button
                    className="mt-1 min-h-10" size="2" color="blue" variant="soft"
                    aria-expanded={selectedDate === singleDay.date}
                    onClick={() => setSelectedDate(selectedDate === singleDay.date ? null : singleDay.date)}
                  >
                    {fmtDate(singleDay.date)} {cnDays[0]}
                    {singleDay.date === today && ' · 今天'}
                    {plan.progress[singleDay.date]?.quizDone && ' · 已完成'}
                    {selectedDate === singleDay.date ? ' ▴' : ' ▾'}
                  </Button>
                ) : (
                  <div className="mt-1 text-sm font-bold text-[var(--wm-text-dim)]">
                    {fmtWeekRange(plan.weekStart, plan.weekStartDay)}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 [&_button]:min-h-10 [&_button]:text-[var(--wm-text)]!">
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
              <div className="mt-4 flex flex-col gap-3 rounded-[14px] sm:flex-row sm:flex-wrap sm:items-center sm:justify-between border border-[rgba(245,158,11,.45)] bg-[rgba(245,158,11,.1)] px-4 py-3">
                <div className="min-w-0">
                  <div className="text-[.85rem] font-extrabold text-[#fbbf24]">
                    你有未完成的练习
                  </div>
                  <div className="mt-0.5 text-sm font-medium text-[var(--wm-text)]">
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
                  className="min-h-11 shrink-0 bg-[#ffcf52]! font-bold text-[#422600]! hover:bg-[#ffdb78]!"
                >
                  ▶ 继续练习
                </Button>
              </div>
            )}

            {weeklyTotal > 0 && (
              <div className="mt-3 rounded-[12px] border border-[var(--wm-border)] bg-[var(--wm-surface2)] px-4 py-2.5">
                <div className="mb-1.5 flex items-center justify-between text-sm font-bold">
                  <span className="text-[#93c5fd]">{plan.practice
                    ? (isDailyPlan ? '当天独立默写' : '必做词两日默写达标')
                    : isDailyPlan ? '日计划必记达标' : '本周必记达标'}</span>
                  <span className="text-[var(--wm-text-dim)]">
                    {consolidateMet} / {weeklyTotal}
                  </span>
                </div>
                <div className="h-[6px] w-full rounded-full bg-white/[.06]">
                  <div
                    className="h-full rounded-full bg-[#60a5fa] transition-[width] duration-400"
                    style={{
                      width: `${Math.round((consolidateMet / weeklyTotal) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {!singleDay && (
              <WeeklyPlanDayGrid
                plan={plan}
                today={today}
                cnDays={cnDays}
                planClassification={planClassification}
                selectedDate={selectedDate}
                onSelect={setSelectedDate}
              />
            )}
          </div>
          {showSundayBanner && (
            <div className="mt-4 rounded-[14px] border border-[rgba(248,113,113,.5)] bg-[rgba(248,113,113,.1)] px-4 py-3 text-[.82rem] font-extrabold text-[#f87171]">
              ⚠️ 今日兜底：还有 {weeklyTotal - consolidateMet} 个必记词未达标，今天务必攻克。
            </div>
          )}

          {/* Selected day detail */}
          {selectedDate &&
            (() => {
              const dayIndex = plan.days.findIndex((d) => d.date === selectedDate)
              const dayPlan = plan.days[dayIndex]
              if (!dayPlan) return null
              const savedLevels = levelSummary?.request === levelRequest ? levelSummary?.levels : undefined
              if (paired && !savedLevels) return savedLevels === null ? (
                <Flex gap="2" align="center" my="3">
                  <Text role="alert">暂时无法读取单词练习等级。</Text>
                  <Button onClick={() => setLevelRetry(value => value + 1)}>重试</Button>
                </Flex>
              ) : <Text role="status">正在读取单词练习等级…</Text>
              const isDone = plan.progress[selectedDate]?.quizDone === true
              const session = getDailySessionWords(plan, vocab, masteryMap, dayIndex)
              const progress = plan.practice ? configuredPlanProgress(plan, selectedDate) : null
              const levels = savedLevels ? planPairProgress(plan, session, savedLevels) : null
              const consolidateList = session.filter((s) => s.kind === 'consolidate').map(word => {
                if (!progress) return word
                const key = assignmentKey(word.entry)
                return { ...word, met: levels ? !!levels.get(key)?.mastered : progress.requiredMasteredKeys.has(key) }
              })
              const previewList = session.filter(s => s.kind === 'preview' &&
                (!progress?.previewAccess.progressive || progress.previewAccess.unlocked.has(assignmentKey(s.entry))))
              const metCount = consolidateList.filter((s) => s.met).length
              const total = consolidateList.length + previewList.length
              // Mixed lessons use the union of the two sets of formats, once per word.
              const countQuestions = (words: typeof session) => plan.practice?.mode === 'all'
                ? words.reduce((sum, word) => sum + selectedPlanWordTypes(plan, word)
                  .filter(type => supportsPlanType(word.entry, type, canUsePassage)).length, 0)
                : levels ? words.reduce((sum, word) => sum + (word.kind === 'preview' ||
                  levels.get(assignmentKey(word.entry))?.mastered ? 1 : 2), 0) : words.length
              const requiredQuestions = countQuestions(consolidateList)
              const previewQuestions = countQuestions(previewList)
              const nextRound = paired && progress?.previewAccess.mixPreview
                ? configuredRoundWords(plan, selectedDate, session, 'consolidate', progress.previewAccess) : null
              // Type E 题型的可用性按当日必记词列表来判（之前用 session 级 words，
              // 冷启动时为空导致 E 永远隐藏）
              const dayHasPassage = consolidateList.some((s) => canUsePassage(s.entry))
              return (
                <div className="my-4 rounded-[20px] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-4 sm:p-6">
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[var(--wm-text)]">
                      {singleDay ? '练习内容' : `${fmtDate(selectedDate)} ${cnDays[dayIndex]}`}
                    </span>
                    <span className="ml-auto text-sm font-bold text-[var(--wm-text)]">
                      {nextRound ? `下轮 ${nextRound.length} 词 · ${countQuestions(nextRound)} 题` : <>
                        {progress?.previewAccess.progressive ? '可练' : '共'} {total} 词
                        {plan.practice && (paired || !progress?.previewAccess.progressive) && ` · ${requiredQuestions + previewQuestions} 题`}
                      </>}
                    </span>
                  </div>
                  <div className="mb-3 flex flex-wrap items-center gap-2">
                    <span className="rounded-full border border-[rgba(96,165,250,.3)] bg-[rgba(96,165,250,.15)] px-2 py-0.5 text-xs font-bold text-[#93c5fd]">
                      {progress ? `必做已练 ${progress.requiredPractised}/${progress.requiredToday}` : `必记 ${consolidateList.length}（已达标 ${metCount}）`}
                    </span>
                    {(previewList.length > 0 || progress?.previewAccess.progressive) && (
                      <span className="rounded-full border border-[rgba(249,115,22,.3)] bg-[rgba(249,115,22,.15)] px-2 py-0.5 text-[.65rem] font-bold text-[#fb923c]">
                        {progress?.previewAccess.progressive ? <PreviewUnlockProgress progress={progress} />
                          : progress ? `预习已覆盖 ${progress.previewCovered}/${progress.previewTotal}` : `预习 ${previewList.length}`}
                      </span>
                    )}
                    {isDone && plan.progress[selectedDate]?.lastScore !== undefined && (
                      <span className="ml-auto text-[.72rem] font-bold text-[#4ade80]">
                        上次 {plan.progress[selectedDate].lastScore}%
                      </span>
                    )}
                  </div>

                  {consolidateList.length > 0 && (
                    <div className="mb-3">
                      <div className="mb-2 text-sm font-bold text-[#93c5fd] uppercase">
                        必记 · {consolidateList.length} 词{plan.practice && ` · ${requiredQuestions} 题`} ·{' '}
                        {paired ? `进阶达标 ${metCount}` : progress && isDailyPlan ? `独立默写 ${progress.requiredSpelled}`
                          : `${progress ? '两日默写达标' : '已达标'} ${metCount}`}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {consolidateList.map((s) => {
                          const stage = levels?.get(assignmentKey(s.entry))
                          const level = getWordMasteryLevel(
                            masteryMap[wordKey(s.entry)]?.correct ?? 0,
                          )
                          return (
                            <span
                              key={assignmentKey(s.entry)}
                              className={`inline-flex max-w-full flex-col items-center gap-1 rounded-xl border px-3 py-2 [overflow-wrap:anywhere] ${
                                s.met
                                  ? 'border-[rgba(74,222,128,.4)] bg-[rgba(74,222,128,.1)] text-[#86efac]'
                                  : 'border-[rgba(96,165,250,.35)] bg-[rgba(96,165,250,.08)] text-[#93c5fd]'
                              }`}
                            >
                              <span className="inline-flex items-center text-[0.875rem] leading-tight font-bold">
                                {stage ? <span className="mr-1 text-xs whitespace-nowrap">{levelLabel(stage)}</span> : level > 0 && (
                                  <span className="mr-1 text-[.65rem]">{MASTERY_ICON[level]}</span>
                                )}
                                {s.entry.word}
                              </span>
                              <span className="text-[.68rem] leading-none font-bold opacity-85">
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
                      <div className="mb-2 text-sm font-bold text-[#fb923c] uppercase">
                        预习 · {previewList.length} 词{plan.practice && ` · ${previewQuestions} 题`}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {previewList.map((s) => {
                          const stage = levels?.get(assignmentKey(s.entry))
                          const level = getWordMasteryLevel(
                            masteryMap[wordKey(s.entry)]?.correct ?? 0,
                          )
                          return (
                            <span
                              key={assignmentKey(s.entry)}
                              className="inline-flex flex-col items-center rounded-2xl border-[1.5px] border-[rgba(249,115,22,.4)] bg-[rgba(249,115,22,.08)] px-2.5 py-1 text-[#fb923c]"
                            >
                              <span className="inline-flex items-center text-[0.875rem] leading-tight font-bold">
                                {stage ? <span className="mr-1 text-xs whitespace-nowrap">{levelLabel(stage)}</span> : level > 0 && (
                                  <span className="mr-1 text-[.65rem]">{MASTERY_ICON[level]}</span>
                                )}
                                {s.entry.word}
                              </span>
                              <span className="text-[.68rem] leading-none font-bold opacity-85">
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
                    <Flex direction="column" gap="2" mb="4" className="border-t border-[var(--wm-border)] pt-3">
                      <Flex align="center" justify="between" gap="2" wrap="wrap">
                        <Text size="2">{plan.practice.mode === 'adaptive' ? '按掌握度进阶' : plan.practice.mode === 'all' ? '全覆盖题型' : '每词随机出一种题型'}</Text>
                        <EnglishPlanProgressHelp daily={isDailyPlan} adaptive={paired} />
                      </Flex>
                      {progress && !isDailyPlan && <Text size="2">
                        必做词两日默写达标 {progress.requiredMastered}/{progress.requiredTotal}
                      </Text>}
                      {progress?.previewAccess.progressive && <Text size="2">
                        {progress.previewAccess.dynamic
                          ? '从 Lv3 起，每独立默写对一个必记词，就解锁一个预习词。同一拼写每天只算一次。已解锁的词轮流练习，未解锁的词顺延到下一个计划日。'
                          : paired ? '从 Lv3 起，每独立默写对一个必记词，解锁一个当天的预习词。相同拼写只算一次。已解锁的预习词会在后续轮次轮流出现。'
                          : '每独立默写对一个不同的必记词，解锁一个当天的预习词。下一轮继续巩固必记词。'}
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
                        (dayHasPassage ? ['A', 'B', 'C', 'E'] : ['A', 'B', 'C']) as QuizType[]
                      ).map((t) => {
                        const labels = {
                          A: '释义 → 选单词',
                          B: '单词 → 选释义',
                          C: '释义 → 默写',
                          E: '📖 课文填空',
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
                            color={on ? (t === 'E' ? 'amber' : 'violet') : 'gray'}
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
                          // Preview lessons never use Type E — only consolidate/focus lesson uses passage context.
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

                  <WeeklyPlanActions
                    progress={plan.progress[selectedDate]}
                    configured={Boolean(plan.practice)}
                    daily={plan.planKind === 'daily'}
                    consolidateCount={consolidateList.length}
                    previewCount={previewList.length}
                    mixPreview={progress?.previewAccess.mixPreview}
                    onStart={task => startStudy(selectedDate, task)}
                  />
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
    const possibleStars = quizQs.reduce(
      (sum, qq) => sum + questionStars(qq.type),
      0,
    )
    return (
      <div className={`px-4 py-5 ${embedded ? 'w-full min-w-0' : 'mx-auto max-w-[1280px]'}`}>
        <div className="mb-2 flex items-center gap-3 py-3">
          <Button
            onClick={() => {
              setQuizQKeys([])
              setPairAnswer(undefined)
              setCompletedSpelling(undefined)
              setLastStarsEarned(0)
              setHelpClicks({})
              setReinforcementAppended(false)
              setMainPassSnapshot(null)
              setRescueReview(null)
              setSessionError('')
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
          <div className="font-fredoka text-[1.1rem] text-[var(--wm-text)]">
            {currentQuestion.pair ? questionStage(currentQuestion.pair) : '✏️ 单词测试'}
          </div>
          {inReinforcement && (
            <span className="font-fredoka inline-flex items-center gap-1 rounded-full bg-teal-600 px-2.5 py-1 text-[10px] font-black tracking-wide text-white shadow-[0_2px_0_rgba(0,0,0,.15)]">
              🌱 巩固阶段
            </span>
          )}
          {(currentQuestion.type === 'D' || currentQuestion.type === 'F') && (
            <div className="ml-auto hidden text-[11px] font-bold text-[var(--wm-text-dim)] sm:block">
              题型 {currentQuestion.type} ·{' '}
              +{questionStars(currentQuestion.type)}🌙/题
            </div>
          )}
        </div>

        {/* Live red star progress for this quiz */}
        <div className="mb-3 rounded-2xl border border-[rgba(244,63,94,.28)] bg-[rgba(244,63,94,.08)] px-4 py-2.5">
          <div className="flex items-center gap-2">
            <PracticeCompanion subject="english" pulse={runner.pulse} sessionMoons={lastStarsEarned} compact
              silent={runner.showHelp || runner.showPassageHint || (currentQuestion.type === 'C' && !runner.answered)} />
            <div className="min-w-0 flex-1">
          <StarProgressBar
            color="red"
            value={lastStarsEarned}
            target={Math.max(1, possibleStars)}
            label="本次练习红月亮"
            compact
            appearance="dark"
            layout="inline"
          />
            </div>
          </div>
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
        ) : runner.showAnswerCard ? (
          <PlanAnswerCard currentQuestion={currentQuestion} runner={runner} isSettling={isSettling} />
        ) : currentQuestion.type === 'D' || currentQuestion.type === 'F' ? (
          <Flex direction="column" key={curQ} className="mx-auto w-full max-w-2xl rounded-3xl border border-[var(--wm-border)] bg-[var(--wm-surface)]">
            <PlanExtraQuestionView question={currentQuestion} word={currentQuestion.word} owner={user?.id}
              disabled={runner.answered} buttonStyle={practiceButtonStyle} wrongChoices={runner.wrongChoices} selected={runner.selected}
              onAnswer={value => runner.handleMCAnswer(value, currentQuestion.answer)} />
          </Flex>
        ) : (
          <QuizQuestionBody
            fullWidth={embedded}
            isSettling={isSettling}
            hideSpellingLength={currentQuestion.type === 'C' && currentQuestion.spellingLevel === 6}
            question={currentQuestion}
            options={quizOptions}
            score={score}
            total={quizQs.length}
            runner={runner}
            questionKey={curQ}
            onHelpReveal={handleHelpReveal}
            onMagicReveal={handleHelpReveal}
            spellButtonStyle={practiceButtonStyle}
            externalFeedback
          />
        )}

        {!rescueReview && currentQuestion.type !== 'D' && runner.attempt === 'retry' && (
          <div role="status" className="mt-3 rounded-2xl bg-amber-400/10 px-4 py-3 text-center text-sm font-bold text-amber-200">
            再试一次
          </div>
        )}
        {isSettling && <Text role="status" size="2">正在保存练习进度…</Text>}
        {sessionError && <Flex gap="2" align="center">
          <Text role="alert" size="2">{sessionError}</Text>
          <Button type="button" onClick={nextQ}>重试保存</Button>
        </Flex>}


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
    const hasOtherWords = otherSubTask === 'preview' && configuredProgress?.previewAccess.progressive
      ? configuredProgress.previewAccess.mixPreview
      : sessionForDone.some((s) => s.kind === otherSubTask)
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
              {plan.practice ? '首答正确率' : '正确率'} {pct}% · {words.length} 个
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
                variant="solid" color="amber" size="2">
                {currentSubTask !== 'preview' && configuredProgress?.previewAccess.mixPreview
                  ? '继续巩固和预习' : paired ? '继续进阶练习' : '🔄 重新测试'}
              </Button>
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
            : `两日默写达标 ${configuredProgress.requiredMastered}/${configuredProgress.requiredTotal}`}</Text>
          <Text size="2">预习覆盖 {configuredProgress.previewCovered}/{configuredProgress.previewTotal}</Text>
          {configuredProgress.previewAccess.progressive && <Text size="2"><PreviewUnlockProgress progress={configuredProgress} /></Text>}
          <EnglishPlanProgressHelp daily={isDailyPlan} adaptive={paired} />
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
