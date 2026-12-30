'use client'

import { PracticeCompanion } from '@rosie/ui'

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EnglishPlanQuizType, WordEntry } from '@rosie/core'
import { todayStr, useAuth, useImmersive, usePracticePendingLifecycle } from '@rosie/core'
import { StarProgressBar, useStarHud } from '@rosie/rewards'
import { PracticePetReward } from '@rosie/ui'
import { createRoundStars } from '../../utils/roundStars'
import { useAdaptiveWordPlan } from '../../hooks/useAdaptiveWordPlan'
import { fetchStageVocab, readCachedStageVocab } from '../../hooks/useWordData'
import { useWeeklyPlan } from '../../hooks/useWeeklyPlan'
import { wordMasteryStore } from '../../hooks/useWordMastery'
import { buildQuizOptions, findWordByKey, wordKey } from '../../utils/english-helpers'
import { PLAN_QUESTION_PROFILES, questionStars } from '../../utils/englishQuestionTypes'
import { buildAdaptiveQuestions, type AdaptiveQuizSlot as QuizSlot } from '../../utils/adaptivePlanQuestions'
import { activateWord, isUnfinishedSameDayActivation } from '../../utils/adaptivePlanBoxes'
import {
  assessAdaptiveWords,
  buildConsolidateExemptSet,
  isAuxiliaryQuestion,
  pendingReinforcementOutcomes,
  isIndependentCorrectOutcome,
  settleBossFirstPass,
  settleStep3,
  type AdaptiveMasteryPatch,
  type SessionOutcome,
} from '../../utils/adaptivePlanSettle'
import type { AdaptiveDailyTask } from '../../utils/adaptivePlanScheduler'
import {
  buildDailyTask,
  planForTask,
  isPlanCompletable,
  summarizeAdaptiveTodayProgress,
} from '../../utils/adaptivePlanScheduler'
import {
  settleAdaptivePracticeRound,
  type AdaptiveLoggedOutcome,
} from '../../utils/adaptivePlanPracticeLog'
import {
  ADAPTIVE_PENDING_KIND,
  ADAPTIVE_SESSION_SNAPSHOT_VERSION,
  clearAdaptivePendingEverywhere,
  resolveAdaptiveSessionSnapshot,
  writeAdaptiveSessionSnapshot,
  wrapAdaptiveEnvelope,
  type AdaptiveSessionSnapshot,
  type AdaptiveSnapshotPhase,
} from '../../utils/adaptivePlanSessionSnapshot'
import { adaptiveStageLabel } from '../../utils/adaptivePlanStages'
import type { AdaptivePlanWordProgress, AdaptiveWordPlan } from '../../utils/adaptivePlanTypes'
import { useWordsContext } from '../../WordsContext'
import AdaptivePlanProgressBar from './AdaptivePlanProgressBar'
import AdaptivePlanStageBoard from './AdaptivePlanStageBoard'
import AdaptivePlanStageRoadmap from './AdaptivePlanStageRoadmap'
import PlanAnswerCard from './PlanAnswerCard'
import PlanExtraQuestionView from './PlanExtraQuestionView'
import QuizQuestionBody from './QuizQuestionBody'
import StudyPhase from './StudyPhase'
import TodayWordDetailModal from './TodayWordDetailModal'
import { useQuizRunner, vocabularyEvidence, type QuizCommitInfo } from './useQuizRunner'
import { Button } from '@rosie/ui/themes'

type AdaptivePlanSessionProps = {
  planId: string
  onBack: () => void
  /** Practice route (`/adaptive/[id]/practice`): enter and start this round immediately */
  autoStart?: boolean
}

type Phase = 'hub' | 'review' | 'study' | 'final' | 'boss' | 'boss_sink' | 'done'

type RoundWordStatus = {
  wordKey: string
  word: string
  correct: boolean
  statusLabel: string
  boxIndex: number | null
  mastered: boolean
}

type RoundSummary = {
  kind: 'normal' | 'boss' | 'empty'
  newLearnedCount: number
  reviewedCount: number
  correctCount: number
  wrongCount: number
  questionCount: number
  starsEarned: number
  promotedCount: number
  masteredCount: number
  words: RoundWordStatus[]
  note: string
}

type SettleErrorInfo = {
  reason: string
  detail: string | null
}

function describeSettleError(error: unknown): SettleErrorInfo {
  const record = error && typeof error === 'object' ? (error as Record<string, unknown>) : null
  const message =
    error instanceof Error
      ? error.message
      : typeof record?.message === 'string'
        ? record.message
        : ''
  const details = typeof record?.details === 'string' ? record.details : ''
  const hint = typeof record?.hint === 'string' ? record.hint : ''
  const code = typeof record?.code === 'string' ? record.code : ''
  const searchable = `${message} ${details} ${hint} ${code}`.toLowerCase()

  let reason = '服务器未能完成本轮结算。'
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    reason = '设备当前处于离线状态。'
  } else if (/failed to fetch|network|load failed|connection/.test(searchable)) {
    reason = '网络连接中断，保存请求没有成功到达服务器。'
  } else if (/timeout|timed out|57014/.test(searchable)) {
    reason = '服务器响应超时，本轮结算尚未完成。'
  } else if (/jwt|auth|permission|row-level security|42501/.test(searchable)) {
    reason = '登录状态或数据权限已失效，服务器拒绝了保存请求。'
  }

  const technical = [code ? `错误码 ${code}` : '', message, details, hint]
    .filter(Boolean)
    .join(' · ')
  return { reason, detail: technical || null }
}

function newLogSessionId(): string {
  return globalThis.crypto.randomUUID()
}

const BOSS_PASS_PCT = 85
/** How long the loading screen waits before offering a manual retry. */
const LOAD_STALL_MS = 8000

function adaptiveQuestionReward(
  type: EnglishPlanQuizType,
  result?: { usedRetry?: boolean; usedHelp?: boolean },
): number {
  const base = questionStars(type)
  if (base === 2 && (result?.usedRetry === true || result?.usedHelp === true)) return 1
  return base
}

function uniqueKeys(keys: string[]): string[] {
  return [...new Set(keys)]
}

function hasStatsPatch(patch: Partial<AdaptiveWordPlan['stats']>): boolean {
  return Object.keys(patch).length > 0
}

function firstPassPct(results: SessionOutcome[]): number {
  if (results.length === 0) return 0
  const correct = results.filter(isIndependentCorrectOutcome).length
  return (correct / results.length) * 100
}

function sinkCleared(results: SessionOutcome[]): boolean {
  const latest = new Map<string, SessionOutcome>()
  for (const result of results) latest.set(result.wordKey, result)
  return latest.size === 0 || [...latest.values()].every(isIndependentCorrectOutcome)
}

function displayWordFromKey(key: string, vocab: WordEntry[]): string {
  const entry = findWordByKey(vocab, key)
  if (entry) return entry.word
  const parts = key.split('::')
  return parts[parts.length - 1] || key
}

function buildRoundSummary(args: {
  kind: RoundSummary['kind']
  activateKeys: string[]
  reviewKeys: string[]
  outcomes: SessionOutcome[]
  beforeRows: AdaptivePlanWordProgress[]
  afterRows: AdaptivePlanWordProgress[]
  starsEarned: number
  note: string
  vocab: WordEntry[]
}): RoundSummary {
  const { collapsed, blocked } = assessAdaptiveWords(args.outcomes, args.beforeRows)
  if (args.kind === 'normal') {
    for (const key of blocked) collapsed.set(key, false)
  }
  const issuedLevels = new Map(args.outcomes.flatMap(outcome =>
    outcome.pair ? [[outcome.wordKey, outcome.pair.level] as const] : []))
  const beforeByKey = new Map(args.beforeRows.map((row) => [row.wordKey, row]))
  const afterByKey = new Map(args.afterRows.map((row) => [row.wordKey, row]))
  const touchedKeys = uniqueKeys([...args.activateKeys, ...args.reviewKeys, ...collapsed.keys()])

  let promotedCount = 0
  let masteredCount = 0
  const words: RoundWordStatus[] = touchedKeys.map((key) => {
    const before = beforeByKey.get(key)
    const after = afterByKey.get(key) ?? before
    const correct = collapsed.get(key) ?? true
    if (after?.status === 'MASTERED' && before?.status !== 'MASTERED') {
      masteredCount += 1
    }
    const issued = issuedLevels.get(key)
    const beforeBox = issued != null ? issued + 1 : before?.boxIndex ?? 0
    const afterBox = after?.status === 'MASTERED' ? 6 : (after?.boxIndex ?? 0)
    if (afterBox > beforeBox || (before?.status === 'LEARNING' && after?.status === 'LEARNING_PENDING' &&
        after.boxIndex === 5 && after.targetBox == null)) promotedCount += 1

    let statusLabel = adaptiveStageLabel(after)
    if (issued != null && after?.boxIndex && after.boxIndex > 1) {
      const current = after.status === 'LEARNING_PENDING' ? '进阶达标' : `Lv${after.boxIndex - 1}`
      const change = issued === 0 ? current : `Lv${issued} → ${current}`
      statusLabel = `${change} · ${statusLabel}`
    }
    return {
      wordKey: key,
      word: displayWordFromKey(key, args.vocab),
      correct,
      statusLabel,
      boxIndex: after?.boxIndex ?? null,
      mastered: after?.status === 'MASTERED',
    }
  })

  words.sort((a, b) => {
    if (a.correct !== b.correct) return a.correct ? 1 : -1
    return a.word.localeCompare(b.word)
  })

  // The per-question score includes repairs. Level changes use only the original pair.
  const correctCount = args.outcomes.filter(result => result.correct).length
  const wrongCount = args.outcomes.length - correctCount

  return {
    kind: args.kind,
    newLearnedCount: args.activateKeys.length,
    reviewedCount: args.reviewKeys.length,
    correctCount,
    wrongCount,
    questionCount: args.outcomes.length,
    starsEarned: args.starsEarned,
    promotedCount,
    masteredCount,
    words,
    note: args.note,
  }
}

function patchMasteryPatches(userId: string, patches: AdaptiveMasteryPatch[]): void {
  if (patches.length === 0) return
  wordMasteryStore.patchSessionData(userId, (prev) => {
    const next = { ...prev }
    for (const patch of patches) next[patch.wordKey] = patch.info
    return next
  })
}

export default function AdaptivePlanSession({
  planId,
  onBack,
  autoStart = false,
}: AdaptivePlanSessionProps) {
  const { user } = useAuth()
  const { vocab: selectedStageVocab, masteryMap, practiceButtonStyle } = useWordsContext()
  const { isImmersive, setIsImmersive } = useImmersive()
  const { awardStars } = useStarHud()
  const {
    plans,
    isLoading: plansLoading,
    error: plansError,
    reloadPlans,
    loadProgress,
    saveProgressBatch,
    updatePlan,
    completePlanIfEligible,
  } = useAdaptiveWordPlan(user)
  const { weeklyPlan } = useWeeklyPlan(user)

  const [plan, setPlan] = useState<AdaptiveWordPlan | null>(null)
  const [planVocab, setPlanVocab] = useState<WordEntry[] | null>(null)
  const [isPlanVocabLoading, setIsPlanVocabLoading] = useState(false)
  const [rows, setRows] = useState<AdaptivePlanWordProgress[]>([])
  const [task, setTask] = useState<AdaptiveDailyTask | null>(null)
  const [isLoadingRows, setIsLoadingRows] = useState(true)
  const [phase, setPhase] = useState<Phase>('hub')
  const [reviewCursor, setReviewCursor] = useState(0)
  const [reviewDoneKeys, setReviewDoneKeys] = useState<Set<string>>(new Set())
  const [studyIdx, setStudyIdx] = useState(0)
  const [studyDefOnly, setStudyDefOnly] = useState(false)
  const [quizSlots, setQuizSlots] = useState<QuizSlot[]>([])
  const [curQ, setCurQ] = useState(0)
  const [score, setScore] = useState(0)
  const [miss, setMiss] = useState<AdaptiveSessionSnapshot['miss']>()
  const [completedSpelling, setCompletedSpelling] = useState<string>()
  const [helpClicks, setHelpClicks] = useState<Record<string, number>>({})
  const [settling, setSettling] = useState(false)
  const [isStashing, setIsStashing] = useState(false)
  const [isRestarting, setIsRestarting] = useState(false)
  const [stashToast, setStashToast] = useState<string | null>(null)
  // Set when remote saves fail during settle — done screen offers a retry.
  const [settleFailed, setSettleFailed] = useState<'normal' | 'boss' | null>(null)
  const [settleError, setSettleError] = useState<SettleErrorInfo | null>(null)
  const [activationApplied, setActivationApplied] = useState(false)
  const [newStudyDone, setNewStudyDone] = useState(0)
  // Session-scoped study list restored from a snapshot. Needed because after a
  // reload the recomputed dailyTask deducts today's activations from the quota,
  // so task.activateKeys no longer contains the words mid-study.
  const [restoredActivateKeys, setRestoredActivateKeys] = useState<string[] | null>(null)
  const [doneTitle, setDoneTitle] = useState('本轮完成')
  const [doneMessage, setDoneMessage] = useState('已保存自适应计划进度。')
  const [roundSummary, setRoundSummary] = useState<RoundSummary | null>(null)
  const [selectedTodayWord, setSelectedTodayWord] = useState<WordEntry | null>(null)
  const starsAwardedThisRoundRef = useRef(createRoundStars())
  const [confirmedMoons, setConfirmedMoons] = useState(0)
  const roundActivateKeysRef = useRef<string[]>([])
  const roundReviewKeysRef = useRef<string[]>([])

  const reviewOutcomesRef = useRef<SessionOutcome[]>([])
  const finalOutcomesRef = useRef<SessionOutcome[]>([])
  const bossFirstPassOutcomesRef = useRef<SessionOutcome[]>([])
  const bossSinkOutcomesRef = useRef<SessionOutcome[]>([])
  const finalPassWrongKeysRef = useRef<Set<string>>(new Set())
  const bossPassWrongKeysRef = useRef<Set<string>>(new Set())
  const bossSinkWrongKeysRef = useRef<Set<string>>(new Set())
  const logSessionIdRef = useRef<string | null>(null)
  // Each new pass starts at slot zero, including repeated reinforcement rounds.
  const rewardPassRef = useRef(0)
  const logStartedAtRef = useRef<string | null>(null)

  const today = todayStr()
  const sourcePlan = useMemo(
    () => plans.find((item) => item.id === planId) ?? null,
    [plans, planId],
  )
  // Adaptive plans own their textbook scope. Do not try to build a KET/4A
  // session from whichever textbook (for example 5A) happens to be selected
  // in the shared words layout. Hydrate the account-scoped stage cache first,
  // and fetch only missing stages from Supabase before auto-starting the round.
  useEffect(() => {
    const stages = sourcePlan?.scope.stages ?? []
    if (!user?.id || stages.length === 0) {
      setPlanVocab(null)
      setIsPlanVocabLoading(false)
      return
    }

    let cancelled = false
    const cachedByStage = stages.map((stage) => readCachedStageVocab(user.id, stage))
    const hasCompleteCache = cachedByStage.every((words) => words != null)
    if (hasCompleteCache) {
      setPlanVocab(cachedByStage.flatMap((words) => words ?? []))
      setIsPlanVocabLoading(false)
      return
    } else {
      setPlanVocab([])
      setIsPlanVocabLoading(true)
    }

    void Promise.all(
      stages.map((stage, index) => cachedByStage[index] ?? fetchStageVocab(user.id, stage)),
    )
      .then((stageWords) => {
        if (cancelled) return
        setPlanVocab(stageWords.flat())
        setIsPlanVocabLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled) return
        console.error('[adaptive_word_plan] load scoped vocab failed', err)
        setIsPlanVocabLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [sourcePlan, user?.id])

  const vocab = planVocab ?? selectedStageVocab
  const dayReviewKeys = useMemo(() => task?.reviewKeys ?? [], [task?.reviewKeys])
  const batchSize = Math.max(1, plan?.reviewBatchSize ?? 20)
  const visibleReviewKeys = dayReviewKeys.slice(0, reviewCursor)
  const activateKeys = useMemo(() => {
    // A restored session keeps its own study list (already quota-capped when
    // the round began) — the fresh dailyTask would have deducted these words.
    if (restoredActivateKeys != null) return restoredActivateKeys
    const keys = task?.activateKeys ?? []
    const cap = Number.isFinite(plan?.newWordsPerDay)
      ? Math.max(1, Math.floor(plan!.newWordsPerDay))
      : 10
    // Belt-and-suspenders: never study more than the plan's daily new-word quota.
    return keys.slice(0, cap)
  }, [plan, restoredActivateKeys, task?.activateKeys])
  const activateEntries = useMemo(
    () =>
      activateKeys
        .map((key) => findWordByKey(vocab, key))
        .filter((entry): entry is WordEntry => entry != null),
    [activateKeys, vocab],
  )
  const previewEntries = useMemo(() => {
    const keys =
      task?.mode === 'boss' ? task.bossKeys : uniqueKeys([...dayReviewKeys, ...activateKeys])
    return keys
      .map((key) => findWordByKey(vocab, key))
      .filter((entry): entry is WordEntry => entry != null)
  }, [activateKeys, dayReviewKeys, task?.bossKeys, task?.mode, vocab])
  const todayStudyEntries = useMemo(
    () =>
      uniqueKeys([...dayReviewKeys.slice(0, reviewCursor), ...activateKeys])
        .map((key) => findWordByKey(vocab, key))
        .filter((entry): entry is WordEntry => entry != null),
    [activateKeys, dayReviewKeys, reviewCursor, vocab],
  )
  // `newStudyDone` is the cursor through the combined preview list (reviews +
  // new words). The "今日新学" counter must only include previewed activations;
  // otherwise a 15-review + 15-new preview incorrectly renders as 30/15.
  const previewedNewWordCount = useMemo(() => {
    const activateSet = new Set(activateKeys)
    return previewEntries
      .slice(0, Math.min(newStudyDone, previewEntries.length))
      .filter((entry) => activateSet.has(wordKey(entry))).length
  }, [activateKeys, newStudyDone, previewEntries])
  const [loadError, setLoadError] = useState<string | null>(null)
  const loadGenRef = useRef(0)
  const sessionStartedRef = useRef(false)
  const loadedPlanIdRef = useRef<string | null>(null)
  const autoStartDoneRef = useRef(false)
  /** A same-day snapshot exists but vocab wasn't ready to rebuild it. */
  const unappliedSnapshotRef = useRef(false)
  /** Snapshot retained until the plan-scoped vocab finishes hydrating. */
  const pendingSnapshotRef = useRef<AdaptiveSessionSnapshot | null>(null)
  // Keep latest vocab/setIsImmersive out of the load-effect dep list so a
  // background vocab refresh can't cancel an in-flight load and strand the spinner.
  const vocabRef = useRef(vocab)
  vocabRef.current = vocab
  const setIsImmersiveRef = useRef(setIsImmersive)
  setIsImmersiveRef.current = setIsImmersive

  const restoreSnapshot = useCallback((snap: AdaptiveSessionSnapshot) => {
    pendingSnapshotRef.current = null
    unappliedSnapshotRef.current = false
    autoStartDoneRef.current = true
    setPhase(snap.phase)
    setMiss(snap.miss)
    setCompletedSpelling(snap.completedSpelling)
    setReviewCursor(snap.reviewCursor)
    setReviewDoneKeys(new Set(snap.reviewDoneKeys))
    setStudyIdx(snap.studyIdx)
    const pendingKeys = new Set<string>()
    const restoredSlots = snap.quizSlots.filter((slot, index) => {
      if (index < snap.curQ || !slot.reinforcement) return true
      if (pendingKeys.has(slot.key)) return false
      pendingKeys.add(slot.key)
      return true
    })
    setQuizSlots(restoredSlots)
    setCurQ(Math.min(snap.curQ, Math.max(0, restoredSlots.length - 1)))
    setScore(snap.score)
    const outcomes =
      snap.phase === 'review'
        ? snap.reviewOutcomes
        : snap.phase === 'boss'
          ? snap.bossFirstPassOutcomes
          : snap.phase === 'boss_sink'
            ? snap.bossSinkOutcomes
            : snap.finalOutcomes
    const legacyHelp = Object.fromEntries(
      (snap.curQ > 0 ? outcomes.slice(-snap.curQ) : [])
        .filter((outcome) => !isAuxiliaryQuestion(outcome.quizType) && !outcome.guidedSpelling &&
          (outcome.usedHelp || (outcome.usedHelpCount ?? 0) > 0))
        .map((outcome) => [outcome.wordKey, 1]),
    )
    setHelpClicks(
      Object.fromEntries(
        Object.entries(snap.helpClicks ?? legacyHelp)
          .filter(([, count]) => count > 0)
          .map(([key]) => [key, 1]),
      ),
    )
    setActivationApplied(snap.activationApplied)
    setNewStudyDone(snap.newStudyDone)
    setRestoredActivateKeys(snap.roundActivateKeys)
    setDoneTitle('本轮完成')
    setDoneMessage('已保存自适应计划进度。')
    setRoundSummary(null)
    starsAwardedThisRoundRef.current = createRoundStars(snap.starsAwarded)
    setConfirmedMoons(starsAwardedThisRoundRef.current.total)
    roundActivateKeysRef.current = snap.roundActivateKeys
    roundReviewKeysRef.current = snap.roundReviewKeys
    reviewOutcomesRef.current = snap.reviewOutcomes
    finalOutcomesRef.current = snap.finalOutcomes
    bossFirstPassOutcomesRef.current = snap.bossFirstPassOutcomes
    bossSinkOutcomesRef.current = snap.bossSinkOutcomes
    finalPassWrongKeysRef.current = new Set(snap.finalPassWrongKeys)
    bossPassWrongKeysRef.current = new Set(snap.bossPassWrongKeys)
    bossSinkWrongKeysRef.current = new Set(snap.bossSinkWrongKeys)
    logSessionIdRef.current = snap.logSessionId ?? newLogSessionId()
    rewardPassRef.current = snap.rewardPass ?? 0
    logStartedAtRef.current = snap.startedAt ?? new Date().toISOString()
    sessionStartedRef.current = true
    setIsImmersiveRef.current(true)
  }, [])

  useEffect(() => {
    if (!stashToast) return
    const timer = window.setTimeout(() => setStashToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [stashToast])

  const buildCurrentAdaptiveSnapshot = useCallback((): AdaptiveSessionSnapshot | null => {
    if (!plan || phase === 'hub' || phase === 'done') return null
    return {
      version: ADAPTIVE_SESSION_SNAPSHOT_VERSION,
      planId: plan.id,
      date: today,
      logSessionId: logSessionIdRef.current ?? undefined,
      rewardPass: rewardPassRef.current,
      startedAt: logStartedAtRef.current ?? undefined,
      phase: phase as AdaptiveSnapshotPhase,
      mode: plan.mode === 'boss' ? 'boss' : 'normal',
      quizSlots,
      miss,
      completedSpelling,
      helpClicks,
      curQ,
      score,
      reviewCursor,
      reviewDoneKeys: [...reviewDoneKeys],
      studyIdx,
      activationApplied,
      newStudyDone,
      starsAwarded: starsAwardedThisRoundRef.current.total,
      roundActivateKeys:
        roundActivateKeysRef.current.length > 0 ? roundActivateKeysRef.current : activateKeys,
      roundReviewKeys: roundReviewKeysRef.current,
      reviewOutcomes: reviewOutcomesRef.current,
      finalOutcomes: finalOutcomesRef.current,
      bossFirstPassOutcomes: bossFirstPassOutcomesRef.current,
      bossSinkOutcomes: bossSinkOutcomesRef.current,
      finalPassWrongKeys: [...finalPassWrongKeysRef.current],
      bossPassWrongKeys: [...bossPassWrongKeysRef.current],
      bossSinkWrongKeys: [...bossSinkWrongKeysRef.current],
    }
  }, [
    activateKeys,
    activationApplied,
    miss,
    completedSpelling,
    helpClicks,
    curQ,
    newStudyDone,
    phase,
    plan,
    quizSlots,
    reviewCursor,
    reviewDoneKeys,
    score,
    studyIdx,
    today,
  ])

  const { flushCloudNow } = usePracticePendingLifecycle({
    enabled: phase !== 'hub' && phase !== 'done' && Boolean(plan?.id),
    userId: user?.id,
    kind: ADAPTIVE_PENDING_KIND,
    scopeKey: planId,
    getEnvelope: () => {
      const snap = buildCurrentAdaptiveSnapshot()
      return snap ? wrapAdaptiveEnvelope(snap) : null
    },
  })

  const backToHub = useCallback(async () => {
    pendingSnapshotRef.current = buildCurrentAdaptiveSnapshot()
    await flushCloudNow()
    setIsImmersive(false)
    setPhase('hub')
  }, [buildCurrentAdaptiveSnapshot, flushCloudNow, setIsImmersive])

  const stashSession = useCallback(async () => {
    if (!plan) return
    setIsStashing(true)
    try {
      pendingSnapshotRef.current = buildCurrentAdaptiveSnapshot()
      const synced = await flushCloudNow()
      setStashToast(
        synced ? '已暂存到云端，换设备也可继续' : '已暂存在本机，云端备份失败，可稍后在首页重试',
      )
      setIsImmersive(false)
      // The dedicated practice route must leave the session after stashing.
      // Keeping it on its internal hub makes a Boss-mode plan render the Boss
      // landing page, which looks like the interrupted round was completed.
      if (autoStart) onBack()
      else setPhase('hub')
    } finally {
      setIsStashing(false)
    }
  }, [plan, buildCurrentAdaptiveSnapshot, flushCloudNow, setIsImmersive, autoStart, onBack])

  const restartCardPreview = useCallback(async () => {
    if (!plan || previewEntries.length === 0 || isRestarting) return
    setIsRestarting(true)
    try {
      // Remove the old local/cloud checkpoint first so a reload cannot restore
      // answers or a card index from before the restart.
      await clearAdaptivePendingEverywhere(user?.id, plan.id)
      setReviewDoneKeys(new Set())
      setStudyIdx(0)
      setMiss(undefined)
      setCompletedSpelling(undefined)
      setQuizSlots(slots => slots.some(slot => slot.pair) ? slots : [])
      setCurQ(0)
      setScore(0)
      setHelpClicks({})
      setNewStudyDone(0)
      setSettleFailed(null)
      setSettleError(null)
      setRoundSummary(null)
      reviewOutcomesRef.current = []
      finalOutcomesRef.current = []
      bossFirstPassOutcomesRef.current = []
      bossSinkOutcomesRef.current = []
      finalPassWrongKeysRef.current = new Set()
      bossPassWrongKeysRef.current = new Set()
      bossSinkWrongKeysRef.current = new Set()
      logSessionIdRef.current = newLogSessionId()
      logStartedAtRef.current = new Date().toISOString()
      rewardPassRef.current = 0
      starsAwardedThisRoundRef.current = createRoundStars()
      setConfirmedMoons(0)
      sessionStartedRef.current = true
      setIsImmersive(true)
      setPhase('study')
    } finally {
      setIsRestarting(false)
    }
  }, [isRestarting, plan, previewEntries.length, setIsImmersive, user?.id])

  useEffect(() => {
    sessionStartedRef.current = false
    loadedPlanIdRef.current = null
    autoStartDoneRef.current = false
    unappliedSnapshotRef.current = false
    pendingSnapshotRef.current = null
    setLoadError(null)
    setSettleFailed(null)
    setSettleError(null)
    setRestoredActivateKeys(null)
  }, [planId])

  // Row loading only counts while there IS a plan to load rows for: when the
  // list resolves without this id (deleted / archived / list fetch failed)
  // nothing ever clears `isLoadingRows`, and the page would sit on「加载中…」
  // forever instead of reaching the not-found screen.
  const isLoading = plansLoading || (sourcePlan != null && (isLoadingRows || isPlanVocabLoading))

  const retryLoad = useCallback(() => {
    // Orphan any in-flight load so its late resolve can't clear the new one.
    loadGenRef.current += 1
    loadedPlanIdRef.current = null
    setLoadError(null)
    setPlan(null)
    setIsLoadingRows(true)
    void reloadPlans()
  }, [reloadPlans])

  // A Supabase request that never settles (dropped connection, suspended tab)
  // would otherwise leave the page on a spinner with no way out.
  const [loadingStalled, setLoadingStalled] = useState(false)

  useEffect(() => {
    if (!isLoading) {
      setLoadingStalled(false)
      return
    }
    const timer = window.setTimeout(() => setLoadingStalled(true), LOAD_STALL_MS)
    return () => window.clearTimeout(timer)
  }, [isLoading])

  useEffect(() => {
    if (plansLoading || !sourcePlan) return
    // Dedup by plan id only — do NOT also require `plan` state. setPlan used to
    // be in this effect's deps, which re-ran (and cancelled) the in-flight load
    // the moment state was committed, stranding isLoadingRows at true.
    if (loadedPlanIdRef.current === sourcePlan.id) return

    const planSnapshot = sourcePlan
    const gen = ++loadGenRef.current
    let cancelled = false

    void (async () => {
      setIsLoadingRows(true)
      setLoadError(null)
      try {
        const loadedRows = await loadProgress(planSnapshot.id)
        if (cancelled || gen !== loadGenRef.current) return

        if (loadedRows.length === 0) {
          loadedPlanIdRef.current = planSnapshot.id
          setPlan(planSnapshot)
          setRows([])
          setTask(null)
          setLoadError(
            '计划单词进度为空。常见原因：尚未在 Supabase 执行 packages/english/sql/adaptive-word-plans.sql，或创建时进度写入失败。请到管理页删除后重建，或检查数据库表。',
          )
          setIsLoadingRows(false)
          return
        }

        // Resume an interrupted round from localStorage + cloud. Adaptive rounds
        // are progress-driven and remain resumable across calendar days.
        // Requires vocab to build questions; without it fall back to hub and
        // keep the snapshot for when vocab arrives (see effect below).
        //
        // Commit NOTHING before this await that would re-trigger this effect
        // (plan/rows/task). A mid-await cancel + bail used to leave the page on
        // 「加载中…」forever.
        const snap = await resolveAdaptiveSessionSnapshot(user?.id, planSnapshot.id)
        // Another network hop happened above — bail before touching app-wide state
        // (setIsImmersive in particular would follow the user to the next page).
        // Safe now: nothing was committed, so the re-run redoes the whole load.
        if (cancelled || gen !== loadGenRef.current) return

        const dailyTask = buildDailyTask(planSnapshot, loadedRows, today)
        if (snap) {
          // A saved batch keeps its roster even if another plan has moved a word.
          const boss = snap.mode ? snap.mode === 'boss' : snap.phase === 'boss' ||
            snap.phase === 'boss_sink' || (snap.phase === 'study' && planSnapshot.mode === 'boss')
          dailyTask.mode = boss ? 'boss' : 'normal'
          dailyTask.bossKeys = boss ? snap.roundReviewKeys : []
          dailyTask.reviewKeys = boss ? [] : snap.roundReviewKeys
          dailyTask.activateKeys = snap.roundActivateKeys
        }
        const modePlan = planForTask(planSnapshot, dailyTask)
        if (modePlan !== planSnapshot) {
          await updatePlan(modePlan)
          if (cancelled || gen !== loadGenRef.current) return
        }
        const vocabNow = vocabRef.current
        loadedPlanIdRef.current = planSnapshot.id
        setPlan(modePlan)
        setRows(loadedRows)
        setTask(dailyTask)
        // Detail hub must stay on hub — only the practice route resumes a stash
        // (otherwise「已完成」card → detail still drops into mid-round practice).
        // A snapshot we couldn't apply must still block autoStart, or the fresh
        // round it starts will overwrite the stash before the child sees it.
        const canResumeSnap = Boolean(autoStart && snap && vocabNow.length > 0)
        unappliedSnapshotRef.current = Boolean(autoStart && snap && vocabNow.length === 0)
        // Detail/hub entries retain the snapshot too. Their explicit start
        // button must continue the interrupted round instead of replacing it.
        pendingSnapshotRef.current = snap
        if (canResumeSnap && snap) {
          restoreSnapshot(snap)
          setIsLoadingRows(false)
          return
        }

        setPhase('hub')
        setReviewCursor(dailyTask.reviewKeys.length)
        setReviewDoneKeys(new Set())
        setStudyIdx(0)
        setMiss(undefined)
        setCompletedSpelling(undefined)
        setQuizSlots([])
        setCurQ(0)
        setScore(0)
        setHelpClicks({})
        setActivationApplied(false)
        setNewStudyDone(0)
        setRestoredActivateKeys(null)
        setDoneTitle('本轮完成')
        setDoneMessage('已保存自适应计划进度。')
        setRoundSummary(null)
        starsAwardedThisRoundRef.current = createRoundStars()
        setConfirmedMoons(0)
        roundActivateKeysRef.current = []
        roundReviewKeysRef.current = []
        reviewOutcomesRef.current = []
        finalOutcomesRef.current = []
        bossFirstPassOutcomesRef.current = []
        bossSinkOutcomesRef.current = []
        finalPassWrongKeysRef.current = new Set()
        bossPassWrongKeysRef.current = new Set()
        bossSinkWrongKeysRef.current = new Set()
        setIsLoadingRows(false)
      } catch (err) {
        if (cancelled || gen !== loadGenRef.current) return
        console.error('[adaptive_word_plan] session load failed', err)
        setLoadError(
          err instanceof Error
            ? err.message
            : '加载计划进度失败。请确认已执行 adaptive-word-plans.sql，并刷新重试。',
        )
        setIsLoadingRows(false)
      }
    })()

    return () => {
      cancelled = true
    }
    // Intentionally omit plan/vocab/setIsImmersive: committing those mid-load
    // used to cancel this effect and leave isLoadingRows stuck true.
  }, [
    autoStart,
    loadProgress,
    plansLoading,
    restoreSnapshot,
    sourcePlan,
    today,
    updatePlan,
    user?.id,
  ])

  // The progress rows and pending snapshot can resolve before the plan-scoped
  // vocabulary request. Keep that snapshot and apply it as soon as vocab is
  // available; otherwise auto-start remains blocked and a manual start resets
  // the child to question/card zero.
  useEffect(() => {
    if (!autoStart || isPlanVocabLoading || vocab.length === 0) return
    const snap = pendingSnapshotRef.current
    if (!snap || snap.planId !== planId || plan?.id !== planId || !task) return

    restoreSnapshot(snap)
  }, [autoStart, isPlanVocabLoading, plan?.id, planId, restoreSnapshot, task, vocab.length])

  // Persist the in-progress round so a refresh / accidental exit can resume.
  // Cleared only when a round settles successfully; kept on settle failure so
  // the outcomes survive a reload and can be re-settled.
  useEffect(() => {
    if (!plan) return
    if (phase === 'done') {
      if (settleFailed == null) void clearAdaptivePendingEverywhere(user?.id, plan.id)
      return
    }
    if (phase === 'hub') return
    const snap = buildCurrentAdaptiveSnapshot()
    if (snap) writeAdaptiveSessionSnapshot(user?.id, snap)
  }, [buildCurrentAdaptiveSnapshot, phase, plan, settleFailed, user?.id, confirmedMoons])

  const buildSlots = useCallback(
    (keys: string[], opts?: { boss?: boolean }) => buildAdaptiveQuestions({
      keys, rows, vocab, owner: user?.id, seed: Date.now(),
      boss: opts?.boss,
    }),
    [rows, user?.id, vocab],
  )

  const startReview = useCallback(() => {
    // Plan one sequence for the whole batch, including newly activated words.
    // The first pass must finish before any second slot appears.
    // Retain the source of each answer for progress and the practice log.
    const reviews = new Set(dayReviewKeys)
    const slots = phase === 'study' && quizSlots.some(slot => slot.pair)
      ? quizSlots : buildSlots(uniqueKeys([...dayReviewKeys, ...activateKeys]))
    setReviewCursor(dayReviewKeys.length)
    rewardPassRef.current++
    setQuizSlots(slots.map(slot => reviews.has(slot.key) ? { ...slot, review: true } : slot))
    setCurQ(0)
    setScore(0)
    setHelpClicks({})
    setIsImmersive(true)
    setPhase(activateKeys.length ? 'final' : 'review')
  }, [activateKeys, buildSlots, dayReviewKeys, phase, quizSlots, setIsImmersive])

  const applyActivations = useCallback(async () => {
    if (!plan || !task || activationApplied || task.activateKeys.length === 0) return

    const activateSet = new Set(task.activateKeys)
    const activatedRows = rows
      .filter((row) => activateSet.has(row.wordKey) && row.status !== 'LEARNING')
      .map((row) => activateWord(row, today))

    if (activatedRows.length === 0) {
      setActivationApplied(true)
      return
    }

    const activatedByKey = new Map(activatedRows.map((row) => [row.wordKey, row]))
    setRows((prev) => prev.map((row) => activatedByKey.get(row.wordKey) ?? row))
    setActivationApplied(true)
    await saveProgressBatch(activatedRows)

    const updatedPlan: AdaptiveWordPlan = {
      ...plan,
      stats: {
        ...plan.stats,
        everActivatedCount: plan.stats.everActivatedCount + activatedRows.length,
        totalActivatedCount: plan.stats.totalActivatedCount + activatedRows.length,
      },
    }
    setPlan(updatedPlan)
    await updatePlan(updatedPlan)
  }, [activationApplied, plan, rows, saveProgressBatch, task, today, updatePlan])

  const startFinalQuiz = useCallback(
    (keys: string[], slots?: QuizSlot[]) => {
      finalPassWrongKeysRef.current = new Set()
      const repairs = new Map(pendingReinforcementOutcomes(reviewOutcomesRef.current)
        .map(outcome => [outcome.wordKey, outcome]))
      const assigned = slots ?? buildSlots(keys.filter(key => !repairs.has(key)))
      if (!slots) {
        // Only repair the failed core item. Rebuilding the stage here could draw
        // another auxiliary question or repeat a gap that was already corrected.
        for (const key of keys) {
          const missed = repairs.get(key)
          if (!missed) continue
          const type = missed.quizType === 'A' || missed.quizType === 'B' ? missed.quizType : 'C'
          assigned.push({ key, type, reinforcement: true, spellingLevel: type === 'C' ? 6 : undefined })
        }
      }
      // Mixed review/new-word logs are grouped by source. Apply the same
      // final-phase rule to their repairs, independent of log order.
      if (slots || repairs.size) {
        assigned.sort((a, b) => Number(PLAN_QUESTION_PROFILES[a.type].phase === 'final') -
          Number(PLAN_QUESTION_PROFILES[b.type].phase === 'final'))
      }
      rewardPassRef.current++
      setQuizSlots(assigned)
      setCurQ(0)
      setScore(0)
      setHelpClicks({})
      setIsImmersive(true)
      setPhase('final')
    },
    [buildSlots, setIsImmersive],
  )

  const startBossQuiz = useCallback(
    (keys: string[], phaseName: 'boss' | 'boss_sink', slots?: QuizSlot[]) => {
      if (phaseName === 'boss') {
        bossFirstPassOutcomesRef.current = []
        bossSinkOutcomesRef.current = []
        bossPassWrongKeysRef.current = new Set()
        bossSinkWrongKeysRef.current = new Set()
      } else {
        bossSinkWrongKeysRef.current = new Set()
      }
      rewardPassRef.current++
      setQuizSlots(slots ?? buildSlots(keys, { boss: true }))
      setCurQ(0)
      setScore(0)
      setHelpClicks({})
      setIsImmersive(true)
      setPhase(phaseName)
    },
    [buildSlots, setIsImmersive],
  )

  const buildReinforcementSlots = useCallback(
    (outcomes: SessionOutcome[]): QuizSlot[] =>
      pendingReinforcementOutcomes(outcomes).flatMap((outcome) => {
        const entry = findWordByKey(vocab, outcome.wordKey)
        if (!entry) return []
        const type =
          outcome.usedHelp === true || (outcome.usedHelpCount ?? 0) > 0
            ? 'C'
            : (outcome.quizType === 'B' || outcome.quizType === 'C' ? outcome.quizType : 'A')
        return [
          {
            key: outcome.wordKey,
            type,
            reinforcement: true,
            spellingLevel: type === 'C' ? 6 : undefined,
            // A fully missed spelling word gets the same gentle half-letter
            // bridge used by the standalone/weekly rescue flow.
            revealedHalf:
              !outcome.usedHelp && !(outcome.usedHelpCount ?? 0) && !outcome.correct && type === 'C'
                ? Math.ceil(entry.word.length / 2)
                : undefined,
          },
        ]
      }),
    [vocab],
  )

  const resetRoundState = useCallback(
    async (nextPlan: AdaptiveWordPlan, nextRows: AdaptivePlanWordProgress[]) => {
      const dailyTask = buildDailyTask(nextPlan, nextRows, today)
      const modePlan = planForTask(nextPlan, dailyTask)
      // Preserve the current pair IDs and outcomes until the cohort is durable.
      if (modePlan !== plan) await updatePlan(modePlan)
      setRows(nextRows)
      setPlan(modePlan)
      setTask(dailyTask)
      setReviewCursor(dailyTask.reviewKeys.length)
      setReviewDoneKeys(new Set())
      setStudyIdx(0)
      setMiss(undefined)
      setCompletedSpelling(undefined)
      setQuizSlots([])
      setCurQ(0)
      setScore(0)
      setHelpClicks({})
      setActivationApplied(false)
      setNewStudyDone(0)
      setRestoredActivateKeys(null)
      reviewOutcomesRef.current = []
      finalOutcomesRef.current = []
      bossFirstPassOutcomesRef.current = []
      bossSinkOutcomesRef.current = []
      finalPassWrongKeysRef.current = new Set()
      bossPassWrongKeysRef.current = new Set()
      bossSinkWrongKeysRef.current = new Set()
      sessionStartedRef.current = false
      starsAwardedThisRoundRef.current = createRoundStars()
      setConfirmedMoons(0)
      return dailyTask
    },
    [plan, today, updatePlan],
  )

  const hasMoreWorkToday = useCallback((dailyTask: AdaptiveDailyTask) => {
    return (
      dailyTask.reviewKeys.length > 0 ||
      dailyTask.activateKeys.length > 0 ||
      dailyTask.bossKeys.length > 0
    )
  }, [])

  const settleSession = useCallback(async () => {
    if (!user || !plan || settling) return
    setSettleError(null)
    setSettling(true)
    try {
      const roundOutcomes = [...reviewOutcomesRef.current, ...finalOutcomesRef.current]
      const settleResult = settleStep3({
        progressRows: rows,
        results: roundOutcomes,
        masteryByKey: masteryMap,
        consolidateExemptSet: buildConsolidateExemptSet(weeklyPlan, vocab),
        today,
      })

      const updateByKey = new Map(settleResult.progressUpdates.map((row) => [row.wordKey, row]))
      const nextRows = rows.map((row) => updateByKey.get(row.wordKey) ?? row)

      let nextPlan = plan
      if (hasStatsPatch(settleResult.planStatsPatch)) {
        nextPlan = {
          ...nextPlan,
          stats: { ...nextPlan.stats, ...settleResult.planStatsPatch },
        }
      }

      const noteIfMore = '本批主线已保存，可以立即开始下一批。'
      const noteIfDone = '本批主线已完成，计划内暂时没有更多待推进词。'
      const starsEarned = await starsAwardedThisRoundRef.current.settled()
      const activateSnapshot = [...roundActivateKeysRef.current]
      const reviewSnapshot = [...roundReviewKeysRef.current]

      const loggedOutcomes: AdaptiveLoggedOutcome[] = [
        ...reviewOutcomesRef.current.map((outcome) => ({
          ...outcome,
          quizType: outcome.quizType ?? 'A',
          phase: 'step1_review' as const,
        })),
        ...finalOutcomesRef.current.map((outcome) => ({
          ...outcome,
          quizType: outcome.quizType ?? 'A',
          phase: 'step3_final' as const,
        })),
      ]
      const todaySummary = summarizeAdaptiveTodayProgress(nextPlan, nextRows, today)
      await settleAdaptivePracticeRound({
        sessionId: logSessionIdRef.current ?? newLogSessionId(),
        planId: plan.id,
        userId: user.id,
        practiceDate: today,
        mode: 'normal',
        startedAt: logStartedAtRef.current ?? new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        newWordCount: activateSnapshot.length,
        reviewWordCount: reviewSnapshot.length,
        starsEarned,
        outcomes: loggedOutcomes,
        beforeRows: rows,
        afterRows: nextRows,
        progressUpdates: settleResult.progressUpdates,
        masteryPatches: settleResult.masteryPatches,
        newGoal: plan.newWordsPerDay,
        reviewGoal: reviewSnapshot.length,
        allDone: todaySummary.allDone,
      })
      patchMasteryPatches(user.id, settleResult.masteryPatches)
      void wordMasteryStore.refreshInBackground(user.id)
      setSettleFailed(null)
      setSettleError(null)

      if (isPlanCompletable(nextRows, false)) {
        const completed = await completePlanIfEligible(plan.id)
        if (completed) {
          nextPlan = { ...nextPlan, status: 'completed' }
          setRows(nextRows)
          setPlan(nextPlan)
          setRoundSummary(
            buildRoundSummary({
              kind: 'normal',
              activateKeys: activateSnapshot,
              reviewKeys: reviewSnapshot,
              outcomes: roundOutcomes,
              beforeRows: rows,
              afterRows: nextRows,
              starsEarned,
              note: '全部单词已完成，自适应计划已标记完成并归档进度。',
              vocab,
            }),
          )
          setDoneTitle('计划已完成')
          setDoneMessage('全部单词已完成，自适应计划已标记完成并归档进度。')
          setIsImmersive(false)
          setPhase('done')
          return
        }
      }

      const dailyTask = await resetRoundState(nextPlan, nextRows)

      const note = hasMoreWorkToday(dailyTask) ? noteIfMore : noteIfDone
      setRoundSummary(
        buildRoundSummary({
          kind: 'normal',
          activateKeys: activateSnapshot,
          reviewKeys: reviewSnapshot,
          outcomes: roundOutcomes,
          beforeRows: rows,
          afterRows: nextRows,
          starsEarned,
          note,
          vocab,
        }),
      )
      setDoneTitle('本轮完成')
      setDoneMessage(note)
      setIsImmersive(false)
      setPhase('done')
    } catch (err) {
      console.error('[adaptive_word_plan] settle failed', err)
      const snapshot = buildCurrentAdaptiveSnapshot()
      if (snapshot) writeAdaptiveSessionSnapshot(user?.id, snapshot)
      setSettleFailed('normal')
      setSettleError(describeSettleError(err))
      setRoundSummary(null)
      setDoneTitle('保存失败')
      setDoneMessage('本轮结果还没有保存成功，请检查网络后点「重试保存」。')
      setIsImmersive(false)
      setPhase('done')
    } finally {
      setSettling(false)
    }
  }, [
    buildCurrentAdaptiveSnapshot,
    completePlanIfEligible,
    hasMoreWorkToday,
    masteryMap,
    plan,
    resetRoundState,
    rows,
    setIsImmersive,
    settling,
    today,
    user,
    vocab,
    weeklyPlan,
  ])

  const settleBossSession = useCallback(async () => {
    if (!user || !plan || !task || settling) return
    setSettleError(null)
    setSettling(true)
    try {
      const firstPassResults = bossFirstPassOutcomesRef.current
      const sinkResults = bossSinkOutcomesRef.current
      const passPct = firstPassPct(firstPassResults)
      const passed = passPct >= BOSS_PASS_PCT && sinkCleared(sinkResults)

      const settleResult = settleBossFirstPass({
        progressRows: rows,
        firstPassResults,
        sinkResults,
        masteryByKey: masteryMap,
        consolidateExemptSet: buildConsolidateExemptSet(weeklyPlan, vocab),
        currentStats: plan.stats,
        today,
        bossPassed: passed,
      })

      const updateByKey = new Map(settleResult.progressUpdates.map((row) => [row.wordKey, row]))
      const progressUpdates = settleResult.progressUpdates
      const nextRows = rows.map((row) => updateByKey.get(row.wordKey) ?? row)
      let nextPlan: AdaptiveWordPlan = {
        ...plan,
        stats: { ...plan.stats, ...settleResult.planStatsPatch },
      }

      if (passed) {
        nextPlan = {
          ...nextPlan,
          mode: 'normal',
          stats: {
            ...nextPlan.stats,
            bossFailStreak: 0,
            bossKeys: undefined,
            lastBossActivatedCount: nextPlan.stats.totalActivatedCount,
          },
        }
      }

      const bossOutcomes = [...firstPassResults, ...sinkResults]
      const bossReviewKeys = uniqueKeys(firstPassResults.map((item) => item.wordKey))
      // Same-day activations the interrupted normal round never settled are
      // folded into the boss pack — count them toward the daily new-word goal
      // so a passed boss completes the whole day, not just the review half.
      const bossNewWordKeys = bossReviewKeys.filter((key) => {
        const before = rows.find((row) => row.wordKey === key)
        return before != null && isUnfinishedSameDayActivation(before, today)
      })
      const starsEarned = await starsAwardedThisRoundRef.current.settled()

      const loggedOutcomes: AdaptiveLoggedOutcome[] = [
        ...firstPassResults.map((outcome) => ({
          ...outcome,
          quizType: outcome.quizType ?? 'A',
          phase: 'boss' as const,
        })),
        ...sinkResults.map((outcome) => ({
          ...outcome,
          quizType: outcome.quizType ?? 'A',
          phase: 'boss_sink' as const,
        })),
      ]
      const todaySummary = summarizeAdaptiveTodayProgress(nextPlan, nextRows, today)
      await settleAdaptivePracticeRound({
        sessionId: logSessionIdRef.current ?? newLogSessionId(),
        planId: plan.id,
        userId: user.id,
        practiceDate: today,
        mode: 'boss',
        startedAt: logStartedAtRef.current ?? new Date().toISOString(),
        finishedAt: new Date().toISOString(),
        newWordCount: bossNewWordKeys.length,
        reviewWordCount: bossReviewKeys.length,
        starsEarned,
        bossPassed: passed,
        outcomes: loggedOutcomes,
        beforeRows: rows,
        afterRows: nextRows,
        progressUpdates,
        masteryPatches: settleResult.masteryPatches,
        newGoal: plan.newWordsPerDay,
        reviewGoal: bossReviewKeys.length,
        allDone: todaySummary.allDone,
      })
      patchMasteryPatches(user.id, settleResult.masteryPatches)
      void wordMasteryStore.refreshInBackground(user.id)
      setSettleFailed(null)
      setSettleError(null)

      if (isPlanCompletable(nextRows, false)) {
        const completed = await completePlanIfEligible(plan.id)
        if (completed) {
          nextPlan = { ...nextPlan, status: 'completed' }
          setRows(nextRows)
          setPlan(nextPlan)
          await updatePlan(nextPlan)
          setRoundSummary(
            buildRoundSummary({
              kind: 'boss',
              activateKeys: bossNewWordKeys,
              reviewKeys: bossReviewKeys,
              outcomes: bossOutcomes,
              beforeRows: rows,
              afterRows: nextRows,
              starsEarned,
              note: 'Boss 已通过，全部进度已完成并软归档。',
              vocab,
            }),
          )
          setDoneTitle('计划已完成')
          setDoneMessage('Boss 已通过，全部进度已完成并软归档。')
          setIsImmersive(false)
          setPhase('done')
          return
        }
      }

      const dailyTask = await resetRoundState(nextPlan, nextRows)

      let note: string
      if (passed) {
        note = hasMoreWorkToday(dailyTask)
          ? `首轮正确率 ${Math.round(passPct)}%，计划回到普通模式。今天还可以再练一轮。`
          : `首轮正确率 ${Math.round(passPct)}%，沉底题已清空，计划回到普通模式。`
        setDoneTitle('Boss 已通过')
      } else {
        note = hasMoreWorkToday(dailyTask)
          ? `首轮正确率 ${Math.round(passPct)}%，本轮名单保留，可以继续挑战。`
          : `首轮正确率 ${Math.round(passPct)}%，本轮名单保留，继续留在 Boss 模式。`
        setDoneTitle('Boss 还没通过')
      }

      setRoundSummary(
        buildRoundSummary({
          kind: 'boss',
          activateKeys: bossNewWordKeys,
          reviewKeys: bossReviewKeys,
          outcomes: bossOutcomes,
          beforeRows: rows,
          afterRows: nextRows,
          starsEarned,
          note,
          vocab,
        }),
      )
      setDoneMessage(note)
      setIsImmersive(false)
      setPhase('done')
    } catch (err) {
      console.error('[adaptive_word_plan] boss settle failed', err)
      const snapshot = buildCurrentAdaptiveSnapshot()
      if (snapshot) writeAdaptiveSessionSnapshot(user?.id, snapshot)
      setSettleFailed('boss')
      setSettleError(describeSettleError(err))
      setRoundSummary(null)
      setDoneTitle('保存失败')
      setDoneMessage('Boss 结果还没有保存成功，请检查网络后点「重试保存」。')
      setIsImmersive(false)
      setPhase('done')
    } finally {
      setSettling(false)
    }
  }, [
    buildCurrentAdaptiveSnapshot,
    completePlanIfEligible,
    hasMoreWorkToday,
    masteryMap,
    plan,
    resetRoundState,
    rows,
    setIsImmersive,
    settling,
    task,
    today,
    updatePlan,
    user,
    vocab,
    weeklyPlan,
  ])

  const startStudyOrFinal = useCallback(() => {
    const hasFinishedCardPreview =
      previewEntries.length > 0 && newStudyDone >= previewEntries.length

    if (previewEntries.length > 0 && !hasFinishedCardPreview) {
      void applyActivations()
      setStudyIdx(0)
      setNewStudyDone(0)
      setIsImmersive(true)
      setPhase('study')
      return
    }

    // activateKeys exist but none resolve in vocab yet — do NOT open an empty
    // final quiz (that sticks on「题目准备中…»). Leave hub; autoStart retries
    // once vocab arrives. Manual start can tap again after the library loads.
    if ((task?.activateKeys.length ?? 0) > 0 && activateEntries.length === 0) {
      sessionStartedRef.current = false
      return
    }

    const reviewReinforcementKeys = pendingReinforcementOutcomes(reviewOutcomesRef.current).map(
      (outcome) => outcome.wordKey,
    )
    const finalKeys = uniqueKeys([...activateKeys, ...reviewReinforcementKeys])
    if (finalKeys.length === 0) {
      // An all-correct review-only round has no wrong words to send into the
      // final phase, but it still has completed work that must be settled.
      // Treating this as an empty day used to award per-question stars while
      // dropping the session log, daily ledger, and box advancement.
      if (reviewOutcomesRef.current.length > 0) {
        void settleSession()
        return
      }

      // Truly nothing was practiced today — show the empty-task message
      // without creating a completed-day record.
      const note =
        '当前没有可进入本批的阶段词或新词。可能词库尚未加载，或剩余单词正在等待 Boss 验收。'
      setDoneTitle('今天暂无新任务')
      setDoneMessage(note)
      setRoundSummary({
        kind: 'empty',
        newLearnedCount: 0,
        reviewedCount: 0,
        correctCount: 0,
        wrongCount: 0,
        questionCount: 0,
        starsEarned: 0,
        promotedCount: 0,
        masteredCount: 0,
        words: [],
        note,
      })
      setPhase('done')
      return
    }

    startFinalQuiz(finalKeys)
  }, [
    activateEntries,
    activateKeys,
    applyActivations,
    newStudyDone,
    previewEntries.length,
    setIsImmersive,
    settleSession,
    startFinalQuiz,
    task,
  ])

  const beginSession = useCallback(() => {
    if (!task || settling) return
    const pendingSnapshot = pendingSnapshotRef.current
    if (pendingSnapshot && pendingSnapshot.planId === planId && vocab.length > 0) {
      restoreSnapshot(pendingSnapshot)
      return
    }
    logSessionIdRef.current = newLogSessionId()
    rewardPassRef.current = 0
    logStartedAtRef.current = new Date().toISOString()
    sessionStartedRef.current = true
    starsAwardedThisRoundRef.current = createRoundStars()
    setConfirmedMoons(0)
    roundActivateKeysRef.current = activateKeys
    roundReviewKeysRef.current = task.mode === 'boss' ? task.bossKeys : dayReviewKeys
    setRoundSummary(null)
    if (previewEntries.length > 0 && newStudyDone < previewEntries.length) {
      if (task.mode !== 'boss') {
        setQuizSlots(buildSlots(uniqueKeys([...dayReviewKeys, ...activateKeys])))
        void applyActivations()
      }
      setStudyIdx(0)
      setNewStudyDone(0)
      setIsImmersive(true)
      setPhase('study')
      return
    }
    if (task.mode === 'boss') {
      if (task.bossKeys.length === 0) {
        setDoneTitle('今天暂无 Boss 词')
        setDoneMessage('Boss 模式已触发，但题包为空。请返回后刷新，或联系家长检查计划进度。')
        setRoundSummary({
          kind: 'empty',
          newLearnedCount: 0,
          reviewedCount: 0,
          correctCount: 0,
          wrongCount: 0,
          questionCount: 0,
          starsEarned: 0,
          promotedCount: 0,
          masteredCount: 0,
          words: [],
          note: 'Boss 模式已触发，但题包为空。',
        })
        setPhase('done')
        return
      }
      const bossSlots = buildSlots(task.bossKeys, { boss: true })
      if (bossSlots.length === 0) {
        // Vocab still loading — stay on hub; autoStart retries when ready.
        sessionStartedRef.current = false
        return
      }
      startBossQuiz(task.bossKeys, 'boss')
      return
    }
    if (dayReviewKeys.length > 0) {
      const firstKeys = dayReviewKeys.slice(0, Math.max(reviewCursor, batchSize))
      const slots = buildSlots(firstKeys)
      if (slots.length === 0) {
        if (vocab.length === 0) {
          sessionStartedRef.current = false
          return
        }
        // Vocab ready but keys missing from library — skip to study
        startStudyOrFinal()
        return
      }
      startReview()
      return
    }
    startStudyOrFinal()
  }, [
    activateKeys,
    applyActivations,
    batchSize,
    buildSlots,
    dayReviewKeys,
    newStudyDone,
    previewEntries.length,
    reviewCursor,
    planId,
    restoreSnapshot,
    setIsImmersive,
    settling,
    startBossQuiz,
    startReview,
    startStudyOrFinal,
    task,
    vocab.length,
  ])

  // Practice entry (`autoStart`): jump into this round once plan rows AND vocab are ready.
  // Starting before vocab loads builds zero quiz slots → stuck on「题目准备中…」.
  useEffect(() => {
    if (!autoStart || autoStartDoneRef.current) return
    if (isLoadingRows || isPlanVocabLoading || !task || settling) return
    if (vocab.length === 0) return
    if (phase !== 'hub') return
    if (sessionStartedRef.current || unappliedSnapshotRef.current) return
    autoStartDoneRef.current = true
    beginSession()
  }, [
    autoStart,
    isLoadingRows,
    isPlanVocabLoading,
    task,
    settling,
    phase,
    beginSession,
    vocab.length,
  ])

  const currentQuestion = useMemo<(QuizSlot & { word: WordEntry }) | null>(() => {
    if (phase === 'study') return null
    const slot = quizSlots[curQ]
    if (!slot) return null
    const entry = findWordByKey(vocab, slot.key)
    return entry ? { ...slot, word: entry,
      spellingLevel: slot.spellingLevel ?? (slot.type === 'C' ? 6 : undefined) } : null
  }, [curQ, phase, quizSlots, vocab])

  // Recover a race that already entered quiz/final with empty slots (vocab was
  // empty at beginSession). Rebuild when vocab arrives; otherwise return to hub.
  useEffect(() => {
    if (phase !== 'review' && phase !== 'final' && phase !== 'boss' && phase !== 'boss_sink') {
      return
    }
    if (quizSlots.length > 0 && currentQuestion) return
    if (vocab.length === 0 || !task) return

    const keys =
      phase === 'boss' || phase === 'boss_sink'
        ? task.bossKeys
        : phase === 'review'
          ? dayReviewKeys.slice(0, Math.max(reviewCursor, batchSize))
          : uniqueKeys([
              ...activateKeys,
              ...pendingReinforcementOutcomes(reviewOutcomesRef.current).map(result => result.wordKey),
            ])
    const slots = buildSlots(keys, {
      boss: phase === 'boss' || phase === 'boss_sink',
    })
    if (slots.length > 0) {
      rewardPassRef.current++
      setQuizSlots(slots)
      setCurQ(0)
      return
    }

    setPhase('hub')
    setIsImmersive(false)
    sessionStartedRef.current = false
  }, [
    activateKeys,
    batchSize,
    buildSlots,
    currentQuestion,
    dayReviewKeys,
    phase,
    quizSlots.length,
    reviewCursor,
    setIsImmersive,
    task,
    vocab.length,
  ])

  const quizOptions = useMemo(() => {
    if (!currentQuestion || currentQuestion.type === 'D' || currentQuestion.type === 'F') return []
    return buildQuizOptions(currentQuestion.word, vocab, curQ * 997 + quizSlots.length)
  }, [curQ, currentQuestion, quizSlots.length, vocab])

  const handleQuizCommit = useCallback(
    (info: QuizCommitInfo) => {
      const q = currentQuestion
      if (!q) return
      setCompletedSpelling(info.completedSpelling)
      const key = wordKey(q.word)
      const usedHelpCount = helpClicks[key] ?? 0
      const guided = q.type === 'C' && ((q.spellingLevel ?? 6) < 6 || !!q.revealedHalf)
      const hinted = usedHelpCount > 0 || info.usedContextHint === true
      const usedHelp = guided || hinted
      const outcome: SessionOutcome = {
        wordKey: key,
        ...(q.pair && { pair: q.pair, wordEntryId: q.word.id, usedHint: hinted }),
        spellingLevel: q.spellingLevel,
        plannedSpelling: guided && !hinted && !q.revealedHalf && !q.reinforcement,
        guidedSpelling: guided && !hinted,
        auxiliary: !q.pair && isAuxiliaryQuestion(q.type),
        correct: info.finalCorrect && !(q.pair && info.usedRetry),
        quizType: q.type,
        usedRetry: info.usedRetry,
        usedHelp,
        usedHelpCount,
        answeredAt: info.answeredAt ?? new Date().toISOString(),
        evidence: vocabularyEvidence(q, info, usedHelp),
      }

      if (phase === 'review' || (phase === 'final' && q.review)) {
        reviewOutcomesRef.current.push(outcome)
        if (!quizSlots.slice(curQ + 1).some(slot => slot.key === key)) {
          setReviewDoneKeys((prev) => new Set(prev).add(key))
        }
      } else if (phase === 'final') {
        finalOutcomesRef.current.push(outcome)
        if (!info.finalCorrect && !outcome.auxiliary) finalPassWrongKeysRef.current.add(key)
      } else if (phase === 'boss') {
        bossFirstPassOutcomesRef.current.push(outcome)
        if (!info.finalCorrect) bossPassWrongKeysRef.current.add(key)
      } else if (phase === 'boss_sink') {
        bossSinkOutcomesRef.current.push(outcome)
        if (!info.finalCorrect) bossSinkWrongKeysRef.current.add(key)
      }

      if (info.finalCorrect) {
        const reward = adaptiveQuestionReward(q.type, { ...info, usedHelp })
        if (outcome.correct) setScore((prev) => prev + 1)
        const id = logSessionIdRef.current ??= newLogSessionId()
        const round = starsAwardedThisRoundRef.current
        round.track(reward, awardStars('red', reward, {
          soundOnly: true, operationId: `adaptive:${id}:${phase}:${rewardPassRef.current}:${curQ}`,
        }), total => {
          if (round === starsAwardedThisRoundRef.current) setConfirmedMoons(total)
        })
      }
    },
    [awardStars, curQ, currentQuestion, helpClicks, phase, quizSlots],
  )

  const advanceQuiz = useCallback(() => {
    setMiss(undefined)
    setCompletedSpelling(undefined)
    // A hint belongs to this question only, especially when E precedes C.
    setHelpClicks({})
    const next = curQ + 1
    if (next < quizSlots.length) {
      setCurQ(next)
      return
    }

    if (phase === 'review') {
      if (reviewCursor < dayReviewKeys.length) {
        const nextCursor = Math.min(reviewCursor + batchSize, dayReviewKeys.length)
        const nextKeys = dayReviewKeys.slice(reviewCursor, nextCursor)
        setReviewCursor(nextCursor)
        setQuizSlots((prev) => [...prev, ...buildSlots(nextKeys)])
        setCurQ(next)
        return
      }
      setIsImmersive(false)
      startStudyOrFinal()
      return
    }

    if (phase === 'final') {
      const reinforcementSlots = buildReinforcementSlots([...reviewOutcomesRef.current, ...finalOutcomesRef.current])
      if (reinforcementSlots.length > 0) {
        startFinalQuiz(
          reinforcementSlots.map((slot) => slot.key),
          reinforcementSlots,
        )
        return
      }
      void settleSession()
      return
    }

    if (phase === 'boss') {
      const reinforcementSlots = buildReinforcementSlots(bossFirstPassOutcomesRef.current)
      if (reinforcementSlots.length > 0) {
        startBossQuiz(
          reinforcementSlots.map((slot) => slot.key),
          'boss_sink',
          reinforcementSlots,
        )
        return
      }
      void settleBossSession()
      return
    }

    if (phase === 'boss_sink') {
      const reinforcementSlots = buildReinforcementSlots(bossSinkOutcomesRef.current)
      if (reinforcementSlots.length > 0) {
        startBossQuiz(
          reinforcementSlots.map((slot) => slot.key),
          'boss_sink',
          reinforcementSlots,
        )
        return
      }
      void settleBossSession()
    }
  }, [
    batchSize,
    buildReinforcementSlots,
    buildSlots,
    curQ,
    dayReviewKeys,
    phase,
    quizSlots.length,
    reviewCursor,
    setIsImmersive,
    settleBossSession,
    settleSession,
    startBossQuiz,
    startFinalQuiz,
    startStudyOrFinal,
  ])

  const handleHelpReveal = useCallback(() => {
    if (!currentQuestion) return
    const key = wordKey(currentQuestion.word)
    setHelpClicks((prev) => ({ ...prev, [key]: 1 }))
  }, [currentQuestion])

  const runner = useQuizRunner({
    question: currentQuestion,
    pauseAutoAdvance: isStashing || isRestarting || phase === 'hub' || phase === 'done',
    onCommit: handleQuizCommit,
    onContextHint: handleHelpReveal,
    resumeMiss: miss,
    resumeSpelling: completedSpelling,
    onMiss: setMiss,
    onAdvance: advanceQuiz,
    allowRetry: phase !== 'boss' && phase !== 'boss_sink',
  })

  if (isLoading) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-[420px] flex-col items-center justify-center gap-3 px-4 text-center">
        <div className="text-sm text-[var(--wm-text-dim)]">加载中…</div>
        {loadingStalled && (
          <>
            <div className="text-[.75rem] font-bold text-[var(--wm-text-dim)]">
              网络似乎不太顺畅，计划数据还没回来。
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button type="button" onClick={retryLoad} variant="outline" color="gray" size="2">
                重新加载
              </Button>
              <Button type="button" onClick={onBack} variant="outline" color="gray" size="2">
                ← 返回
              </Button>
            </div>
          </>
        )}
      </div>
    )
  }

  if (loadError) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-[560px] flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="text-[1.05rem] font-extrabold text-[#f0abfc]">计划数据异常</div>
        <div className="text-sm leading-relaxed text-[var(--wm-text-dim)]">{loadError}</div>
        <div className="text-[.75rem] text-[var(--wm-text-dim)]">
          新计划第一批本应有「本批新词」。若进度表为空，新词不会出现。
        </div>
        <Button type="button" onClick={onBack} variant="outline" color="gray" size="2">
          ← 返回
        </Button>
      </div>
    )
  }

  if (plan?.status === 'paused') {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <div className="text-sm text-[var(--wm-text-dim)]">计划已暂停</div>
        <div className="max-w-[420px] text-center text-[12px] font-bold text-[var(--wm-text-dim)]">
          家长可在管理后台点「恢复」后继续练习。同一时间只能有一个进行中的自适应计划。
        </div>
        <Button onClick={onBack} variant="outline" color="gray" size="2">
          ← 返回
        </Button>
      </div>
    )
  }

  if (!plan || !task) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-[460px] flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="text-sm text-[var(--wm-text-dim)]">
          {plansError ? '计划列表加载失败' : '自适应计划不存在或已删除'}
        </div>
        {plansError != null && (
          <div className="text-[.75rem] font-bold text-[var(--wm-text-dim)]">
            没能读到计划列表，请检查网络后重试。
            {plansError instanceof Error ? `（${plansError.message}）` : ''}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Button type="button" onClick={retryLoad} variant="outline" color="gray" size="2">
            重试
          </Button>
          <Button onClick={onBack} variant="outline" color="gray" size="2">
            ← 返回
          </Button>
        </div>
      </div>
    )
  }

  if (settling) {
    return (
      <div
        className="mx-auto flex min-h-[60vh] max-w-[520px] flex-col items-center justify-center px-4 text-center"
        role="status"
        aria-live="polite"
        aria-busy="true"
      >
        <div className="rounded-[22px] border border-[rgba(96,165,250,.3)] bg-[rgba(96,165,250,.08)] px-6 py-8 sm:px-10">
          <svg
            className="mx-auto mb-4 size-10 animate-spin text-[#60a5fa] motion-reduce:animate-none"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="3" opacity=".2" />
            <path
              d="M21 12a9 9 0 0 0-9-9"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
          <div className="font-fredoka text-2xl text-[#bfdbfe]">正在保存本轮结果</div>
          <div className="mt-2 text-sm leading-relaxed font-bold text-[var(--wm-text-dim)]">
            正在同步答题记录、单词箱位和今日进度，请稍候，不要关闭页面。
          </div>
        </div>
      </div>
    )
  }

  if (phase === 'done' && settleFailed != null) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-[620px] items-center px-4 py-8">
        <div
          className="w-full rounded-[22px] border border-[rgba(248,113,113,.42)] bg-[rgba(127,29,29,.16)] p-6 sm:p-8"
          role="alert"
        >
          <div className="mb-5 flex items-start gap-3">
            <svg
              className="mt-0.5 size-8 shrink-0 text-[#f87171]"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v6M12 17h.01" strokeLinecap="round" />
            </svg>
            <div className="min-w-0">
              <h2 className="font-fredoka text-2xl text-[#fca5a5]">本轮结果尚未保存</h2>
              <p className="mt-1 text-sm leading-relaxed font-bold text-[#fecaca]">
                {settleError?.reason ?? '服务器未能完成本轮结算。'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[.08] bg-black/10 p-4">
            <div className="text-sm font-extrabold text-[var(--wm-text)]">请这样处理</div>
            <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed font-bold text-[var(--wm-text-dim)]">
              <li>确认网络正常；如登录已过期，请重新登录。</li>
              <li>点击“重新保存”，等待出现绿色完成总结后再返回。</li>
              <li>暂时离开也不会丢失答题缓存；之后进入同一计划可以继续处理。</li>
            </ol>
          </div>

          {settleError?.detail && (
            <details className="mt-3 rounded-xl border border-white/[.06] px-3 py-2 text-[.72rem] text-[var(--wm-text-dim)]">
              <summary className="cursor-pointer font-bold text-[#fca5a5]">查看技术原因</summary>
              <div className="mt-2 leading-relaxed [overflow-wrap:anywhere]">
                {settleError.detail}
              </div>
            </details>
          )}

          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <Button
              type="button"
              onClick={() => {
                if (settleFailed === 'boss') void settleBossSession()
                else void settleSession()
              }}
              variant="solid"
              color="orange"
              size="3"
              className="flex-1"
            >
              重新保存
            </Button>
            <Button type="button" onClick={onBack} variant="outline" color="gray" size="3">
              稍后再处理
            </Button>
          </div>
        </div>
      </div>
    )
  }

  if (task.mode === 'boss' && phase === 'hub') {
    return (
      <div className="mx-auto max-w-[980px] px-4 py-8">
        <div className="mb-4 flex items-center justify-between gap-3">
          <Button onClick={onBack} variant="outline" color="gray" size="2">
            ← 返回
          </Button>
        </div>
        <div className="rounded-[22px] border border-[rgba(245,158,11,.35)] bg-[rgba(245,158,11,.08)] p-8">
          <div className="font-fredoka mb-3 text-center text-3xl text-[#fbbf24]">Boss 验收</div>
          <div className="mx-auto mb-6 max-w-[620px] text-center text-sm font-bold text-[var(--wm-text-dim)]">
            首轮正确率达到 85%，并把沉底错题清空，就能退出 Boss 模式继续推进计划。
          </div>
          <div className="mb-6 grid gap-3 md:grid-cols-2">
            <div className="rounded-[16px] border border-white/[.08] bg-white/[.045] p-4 text-center">
              <div className="text-2xl font-black text-[#fbbf24]">{task.bossKeys.length}</div>
              <div className="mt-1 text-xs font-extrabold text-[var(--wm-text-dim)]">Boss 题数</div>
            </div>
            <div className="rounded-[16px] border border-white/[.08] bg-white/[.045] p-4 text-center">
              <div className="text-2xl font-black text-[#f0abfc]">{plan.stats.bossFailStreak}</div>
              <div className="mt-1 text-xs font-extrabold text-[var(--wm-text-dim)]">连续受阻</div>
            </div>
          </div>
          <Button
            onClick={beginSession}
            disabled={settling || task.bossKeys.length === 0}
            variant="solid"
            color="amber"
            size="3"
            className="w-full"
          >
            {settling
              ? '保存中…'
              : task.bossKeys.length === 0
                ? '暂无 Boss 题'
                : '开始 Boss 挑战 →'}
          </Button>
        </div>
      </div>
    )
  }

  if (phase === 'study') {
    const entry = previewEntries[studyIdx]
    if (!entry) {
      // Vocab race or empty — fall through to final / empty-state instead of blank flash
      return (
        <div className="mx-auto max-w-[560px] px-4 py-16 text-center">
          <div className="mb-3 text-sm font-bold text-[var(--wm-text-dim)]">正在准备新词…</div>
          <Button
            type="button"
            onClick={() => {
              const reviewReinforcementKeys = pendingReinforcementOutcomes(
                reviewOutcomesRef.current,
              ).map((outcome) => outcome.wordKey)
              const keys = uniqueKeys([...activateKeys, ...reviewReinforcementKeys])
              if (keys.length === 0) {
                setPhase('hub')
                return
              }
              startFinalQuiz(keys)
            }}
            variant="outline"
            color="gray"
            size="2"
          >
            跳过认读，直接闯关 →
          </Button>
        </div>
      )
    }

    return (
      <StudyPhase
        entry={entry}
        currentIdx={studyIdx}
        totalCount={previewEntries.length}
        title="练习前卡片预览"
        studyDefOnly={studyDefOnly}
        onStudyDefOnlyChange={setStudyDefOnly}
        isImmersive={isImmersive}
        onExitImmersive={() => void flushCloudNow().then(() => setIsImmersive(false))}
        compactImmersiveControls
        progressColorClass="bg-[#a78bfa]"
        nextButtonColor="blue"
        wordBadge={
          <span className="rounded-full border border-[rgba(96,165,250,.35)] bg-[rgba(96,165,250,.16)] px-2 py-0.5 text-[.6rem] font-extrabold tracking-wider text-[#93c5fd] uppercase">
            {activateKeys.includes(wordKey(entry)) ? '新学' : '复习'}
          </span>
        }
        onBack={() => void backToHub()}
        onStash={() => void stashSession()}
        isStashing={isStashing}
        onRestart={() => void restartCardPreview()}
        isRestarting={isRestarting}
        onPrev={() => setStudyIdx((idx) => Math.max(0, idx - 1))}
        onNext={() => {
          setNewStudyDone((done) => Math.max(done, studyIdx + 1))
          setStudyIdx((idx) => Math.min(idx + 1, previewEntries.length - 1))
        }}
        onComplete={() => {
          setNewStudyDone(previewEntries.length)
          if (task.mode === 'boss') {
            startBossQuiz(task.bossKeys, 'boss')
            return
          }
          if (quizSlots.some(slot => slot.pair) || (dayReviewKeys.length > 0 && reviewDoneKeys.size < dayReviewKeys.length)) {
            startReview()
            return
          }
          const reviewReinforcementKeys = pendingReinforcementOutcomes(
            reviewOutcomesRef.current,
          ).map((outcome) => outcome.wordKey)
          startFinalQuiz(uniqueKeys([...activateKeys, ...reviewReinforcementKeys]))
        }}
        completeButtonText="开始闯关 →"
      />
    )
  }

  if (
    (phase === 'review' || phase === 'final' || phase === 'boss' || phase === 'boss_sink') &&
    !currentQuestion
  ) {
    return (
      <div className="mx-auto max-w-[560px] px-4 py-16 text-center">
        <div className="mb-3 text-sm font-bold text-[var(--wm-text-dim)]">题目准备中…</div>
        <Button
          type="button"
          onClick={() => {
            void backToHub()
            sessionStartedRef.current = false
          }}
          variant="outline"
          color="gray"
          size="2"
        >
          ← 返回计划首页
        </Button>
      </div>
    )
  }

  if (
    (phase === 'review' || phase === 'final' || phase === 'boss' || phase === 'boss_sink') &&
    currentQuestion
  ) {
    const title =
      phase === 'review'
        ? 'Step 1 · 今日复习'
        : phase === 'final'
          ? quizSlots.some((slot) => slot.reinforcement)
            ? 'Step 3 · 补练巩固'
            : 'Step 3 · 混合闯关'
          : phase === 'boss'
            ? 'Boss · 首轮挑战'
            : 'Boss · 沉底清空'
    const possibleStars = quizSlots.reduce(
      (sum, slot) => sum + adaptiveQuestionReward(slot.type),
      0,
    )
    const currentReward = adaptiveQuestionReward(currentQuestion.type, {
      usedRetry: runner.attempt === 'retry',
      usedHelp: (currentQuestion.type === 'C' && (currentQuestion.spellingLevel ?? 6) < 6) || !!currentQuestion.revealedHalf || (helpClicks[wordKey(currentQuestion.word)] ?? 0) > 0,
    })
    return (
      <div className="mx-auto max-w-[1280px] px-4 py-5">
        <div className="mb-3 flex flex-wrap items-center gap-3 py-2">
          <Button
            onClick={() => void backToHub()}
            variant="outline"
            color="gray"
            size="2"
            className="shrink-0"
          >
            ← 回到计划
          </Button>
          <Button
            type="button"
            onClick={() => void stashSession()}
            disabled={isStashing || isRestarting}
            variant="soft"
            color="amber"
            size="2"
            className="shrink-0"
          >
            {isStashing ? '暂存中…' : '💾 暂存'}
          </Button>
          <Button
            type="button"
            onClick={() => void restartCardPreview()}
            disabled={isRestarting || isStashing || previewEntries.length === 0}
            variant="soft"
            color="blue"
            size="2"
            className="shrink-0"
          >
            {isRestarting ? '重置中…' : '↻ 重来'}
          </Button>
          <div className="font-fredoka text-[1.1rem] text-[var(--wm-text)]">{title}</div>
          <div className="ml-auto text-[.78rem] font-bold text-[var(--wm-text-dim)]">
            {phase === 'boss' || phase === 'boss_sink' ? (
              <>
                首轮 {bossFirstPassOutcomesRef.current.filter((item) => item.correct).length}/
                {task.bossKeys.length}
                <span className="mx-2 text-white/20">·</span>
                沉底错题{' '}
                {phase === 'boss_sink' ? quizSlots.length : bossPassWrongKeysRef.current.size}
              </>
            ) : (
              <>
                本批新词 {previewedNewWordCount}/{activateKeys.length}
                <span className="mx-2 text-white/20">·</span>
                阶段推进 {reviewDoneKeys.size}/{visibleReviewKeys.length}
              </>
            )}
          </div>
        </div>
        <div className="mb-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <PracticeCompanion subject="english" pulse={runner.pulse} sessionMoons={confirmedMoons} compact
              silent={runner.showHelp || runner.showPassageHint || (currentQuestion.type === 'C' && !runner.answered)} />
            <div className="min-w-0 flex-1">
          <StarProgressBar
            color="red"
            value={confirmedMoons}
            target={Math.max(1, possibleStars)}
            label="本次练习红月亮"
            compact
          />
            </div>
          </div>
          <div className="mt-1 flex flex-wrap gap-x-3 text-[10px] font-bold text-rose-700/70">
            <span>本次已得 {confirmedMoons} 红🌙</span>
            <span>本轮目标 {possibleStars} 红🌙</span>
            <span>
              题型 {currentQuestion.type}{currentQuestion.spellingLevel ? ` · L${currentQuestion.spellingLevel}` : ''}
              {currentQuestion.pair
                ? ` · ${currentQuestion.pair.level === 0 ? '' : 'Lv' + currentQuestion.pair.level + ' '}第${currentQuestion.pair.position}题`
                : isAuxiliaryQuestion(currentQuestion.type) ? ' · 辅助题' : ''} · +{currentReward}🌙/题
            </span>
          </div>
        </div>
        {runner.showAnswerCard ? (
          <PlanAnswerCard currentQuestion={currentQuestion} runner={runner} isSettling={settling} />
        ) : currentQuestion.type === 'D' || currentQuestion.type === 'F' ? (
          <div key={`${phase}-${curQ}`} className="mx-auto w-full max-w-2xl rounded-3xl border border-[var(--wm-border)] bg-[var(--wm-surface)]">
            <PlanExtraQuestionView
              question={currentQuestion}
              word={currentQuestion.word}
              owner={user?.id}
              buttonStyle={practiceButtonStyle}
              disabled={runner.answered}
              wrongChoices={runner.wrongChoices}
              selected={runner.selected}
              onAnswer={value => runner.handleMCAnswer(value, currentQuestion.answer)}
            />
          </div>
        ) : (
          <QuizQuestionBody
            externalFeedback
            spellButtonStyle={practiceButtonStyle}
            hideSpellingLength={!!currentQuestion.pair && currentQuestion.type === 'C' && currentQuestion.spellingLevel === 6}
            hideHints={phase === 'boss'}
            question={currentQuestion}
            options={quizOptions}
            score={score}
            total={quizSlots.length}
            runner={runner}
            questionKey={`${phase}-${curQ}-${currentQuestion.word.word}`}
            onHelpReveal={handleHelpReveal}
            onMagicReveal={handleHelpReveal}
          />
        )}
        {currentQuestion.type !== 'D' && runner.attempt === 'retry' && (
          <div role="status" className="mt-3 text-center font-bold text-amber-200">再试一次</div>
        )}
      </div>
    )
  }

  if (phase === 'done') {
    const canContinue =
      plan.status !== 'completed' &&
      task != null &&
      (task.reviewKeys.length > 0 || task.activateKeys.length > 0 || task.bossKeys.length > 0)
    const summary = roundSummary
    const accuracy =
      summary && summary.correctCount + summary.wrongCount > 0
        ? Math.round((summary.correctCount / (summary.correctCount + summary.wrongCount)) * 100)
        : null

    return (
      <div className="mx-auto max-w-[720px] px-4 py-8">
        <div className="rounded-[22px] border border-[rgba(74,222,128,.35)] bg-[rgba(74,222,128,.08)] p-6 sm:p-8">
          <div className="text-center">
            <div className="mb-2 text-[2.5rem]">
              {summary && accuracy != null
                ? accuracy >= 90
                  ? '🏆'
                  : accuracy >= 70
                    ? '🎉'
                    : accuracy >= 50
                      ? '👍'
                      : '💪'
                : '✨'}
            </div>
            <div className="font-fredoka mb-2 text-3xl text-[#86efac]">{doneTitle}</div>
            <div className="mb-5 text-sm font-bold text-[var(--wm-text-dim)]">{doneMessage}</div>
          </div>

          {summary && summary.kind !== 'empty' && (
            <>
              <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-2xl border border-white/[.08] bg-white/[.04] px-3 py-3 text-center">
                  <div className="text-[.68rem] font-extrabold text-[var(--wm-text-dim)]">新学</div>
                  <div className="font-fredoka text-2xl text-[#93c5fd]">
                    {summary.newLearnedCount}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[.08] bg-white/[.04] px-3 py-3 text-center">
                  <div className="text-[.68rem] font-extrabold text-[var(--wm-text-dim)]">复习</div>
                  <div className="font-fredoka text-2xl text-[#c4b5fd]">
                    {summary.reviewedCount}
                  </div>
                </div>
                <div className="rounded-2xl border border-white/[.08] bg-white/[.04] px-3 py-3 text-center">
                  <div className="text-[.68rem] font-extrabold text-[var(--wm-text-dim)]">答错</div>
                  <div className="font-fredoka text-2xl text-[#f87171]">{summary.wrongCount}</div>
                </div>
                <div className="rounded-2xl border border-white/[.08] bg-white/[.04] px-3 py-3 text-center">
                  <div className="text-[.68rem] font-extrabold text-[var(--wm-text-dim)]">
                    红月亮
                  </div>
                  <div className="font-fredoka text-2xl text-[#fbbf24]">{summary.starsEarned}</div>
                </div>
              </div>
              <PracticePetReward talent={summary.correctCount > 0 && summary.wrongCount === 0} subject="english" amount={summary.starsEarned} />

              <div className="mb-4 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[.78rem] font-bold text-[var(--wm-text-dim)]">
                {accuracy != null && <span>正确率 {accuracy}%</span>}
                <span>共 {summary.questionCount} 题</span>
                <span>成长 {summary.promotedCount}</span>
                <span>新掌握 {summary.masteredCount}</span>
              </div>

              {summary.words.length > 0 && (
                <div className="mb-5 max-h-[280px] overflow-y-auto rounded-2xl border border-[var(--wm-border)] bg-[var(--wm-surface)]">
                  <div className="sticky top-0 border-b border-[var(--wm-border)] bg-[var(--wm-surface)] px-4 py-2 text-left text-[.72rem] font-extrabold tracking-wide text-[var(--wm-text-dim)] uppercase">
                    本轮单词状态
                  </div>
                  <div className="divide-y divide-white/[.06]">
                    {summary.words.map((item) => (
                      <div
                        key={item.wordKey}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-left"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[.95rem] font-extrabold text-[var(--wm-text)]">
                            {item.word}
                          </div>
                          <div className="text-[.72rem] font-bold text-[var(--wm-text-dim)]">
                            {item.statusLabel}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2 py-0.5 text-[.68rem] font-extrabold ${
                            item.mastered
                              ? 'border-[rgba(74,222,128,.35)] bg-[rgba(74,222,128,.12)] text-[#86efac]'
                              : item.correct
                                ? 'border-[rgba(96,165,250,.35)] bg-[rgba(96,165,250,.12)] text-[#93c5fd]'
                                : 'border-[rgba(248,113,113,.35)] bg-[rgba(248,113,113,.12)] text-[#f87171]'
                          }`}
                        >
                          {item.mastered ? '已掌握' : item.correct ? '通过' : '待巩固'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center justify-center gap-3">
            {settleFailed == null && canContinue && (
              <Button
                type="button"
                disabled={isLoadingRows}
                onClick={async () => {
                  setIsLoadingRows(true)
                  try {
                    const fresh = await loadProgress(plan.id)
                    await resetRoundState(plan, fresh)
                    setRoundSummary(null)
                    setPhase('hub')
                  } catch (error) {
                    setLoadError(error instanceof Error ? error.message : '读取最新单词等级失败，请重试。')
                  } finally {
                    setIsLoadingRows(false)
                  }
                }}
                variant="solid"
                color="violet"
                size="3"
              >
                {task.mode === 'boss' ? '继续 Boss 挑战 →' : '开始下一批主线 →'}
              </Button>
            )}
            <Button type="button" onClick={onBack} variant="outline" color="gray" size="3">
              返回单词页
            </Button>
          </div>
        </div>
        <div className="mt-4">
          <AdaptivePlanStageBoard rows={rows} vocab={vocab} panelTitle="词汇学习状态" />
        </div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-[1120px] px-4 py-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Button onClick={onBack} variant="outline" color="gray" size="2">
          ← 返回
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/english/words/adaptive/${planId}/preview`}
            className="font-nunito rounded-full border border-[rgba(139,92,246,.35)] bg-[rgba(139,92,246,.08)] px-4 py-2 text-sm font-bold text-[#c4b5fd] no-underline"
          >
            学习轨迹预览
          </Link>
          <div className="rounded-full border border-[rgba(96,165,250,.3)] bg-[rgba(96,165,250,.08)] px-3 py-1 text-[.72rem] font-extrabold text-[#93c5fd]">
            {task.mode === 'boss' ? 'Boss' : '主线批次'}
          </div>
        </div>
      </div>

      <div className="mb-4 rounded-[24px] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-6">
        {stashToast && (
          <div className="mb-4 rounded-[12px] border border-[rgba(74,222,128,.45)] bg-[rgba(74,222,128,.1)] px-4 py-2.5 text-[.8rem] font-bold text-[#86efac]">
            ✓ {stashToast}
          </div>
        )}
        <div className="mb-5">
          <div className="font-fredoka text-3xl text-[#60a5fa]">{plan.title}</div>
          <div className="mt-1 text-sm font-bold text-[var(--wm-text-dim)]">
            每批最多新学 {plan.newWordsPerDay} 个词，和复习词穿插练习，默写放在最后。
            <span className="mt-1 block text-[.72rem] font-bold text-[#93c5fd]">
              🥚 入门 认词与拼写 → 🐛 Lv1 拼写与挖空 → 🦋 Lv2 拼写与默写 → 🌸 Lv3 挖空与默写 → 🌳 Lv4 语境与默写 → Lv5 进阶达标
            </span>
            <span className="mt-1 block text-[.72rem] font-bold text-[var(--wm-text-dim)]">
              计划内 {rows.filter((r) => r.archivedAt == null).length} 词 · 本批阶段词{' '}
              {task.stageReviewCount} · 待推进 {task.queuedStageCount} · 本批新词{' '}
              {activateKeys.length}
            </span>
          </div>
        </div>

        <div className="mb-5">
          <AdaptivePlanStageRoadmap
            rows={rows}
            activationKeys={activateKeys}
            className="mb-4"
            footer={
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="text-[.68rem] font-extrabold tracking-[.12em] text-[var(--wm-text-dim)] uppercase">
                    今日学习单词
                  </div>
                  <div className="flex items-center gap-2 text-[.62rem] font-bold text-[var(--wm-text-dim)]">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#60a5fa]" /> 新学
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-[#c084fc]" /> 复习
                    </span>
                    <span className="ml-1">{todayStudyEntries.length} 词</span>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {todayStudyEntries.map((entry) => {
                    const key = wordKey(entry)
                    const isNew = activateKeys.includes(key)
                    return (
                      <Button
                        type="button"
                        key={key}
                        onClick={() => setSelectedTodayWord(entry)}
                        aria-label={`查看${isNew ? '新学' : '复习'}单词 ${entry.word} 的卡片`}
                        variant="outline"
                        color="gray"
                        size="2"
                      >
                        {entry.word}
                      </Button>
                    )
                  })}
                  {todayStudyEntries.length === 0 && (
                    <div className="text-[.72rem] font-bold text-[var(--wm-text-dim)]">
                      今日暂无待学习单词
                    </div>
                  )}
                </div>
              </div>
            }
          />
          <AdaptivePlanProgressBar rows={rows} />
        </div>

        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-[16px] border border-white/[.08] bg-white/[.035] p-4">
            <div className="mb-1 text-[.72rem] font-extrabold text-[#c4b5fd]">Step 1</div>
            <div className="text-lg font-black text-[var(--wm-text)]">本轮复习</div>
            <div className="mt-1 text-sm font-bold text-[var(--wm-text-dim)]">
              {reviewDoneKeys.size} / {visibleReviewKeys.length}
            </div>
          </div>
          <div className="rounded-[16px] border border-white/[.08] bg-white/[.035] p-4">
            <div className="mb-1 text-[.72rem] font-extrabold text-[#93c5fd]">Step 2</div>
            <div className="text-lg font-black text-[var(--wm-text)]">本轮新学</div>
            <div className="mt-1 text-sm font-bold text-[var(--wm-text-dim)]">
              {previewedNewWordCount} / {activateKeys.length}
            </div>
          </div>
          <div className="rounded-[16px] border border-white/[.08] bg-white/[.035] p-4">
            <div className="mb-1 text-[.72rem] font-extrabold text-[#86efac]">Step 3</div>
            <div className="text-lg font-black text-[var(--wm-text)]">混合闯关</div>
            <div className="mt-1 text-sm font-bold text-[var(--wm-text-dim)]">
              新词 + Step 1 错题
            </div>
          </div>
        </div>

        <Button
          onClick={beginSession}
          disabled={settling}
          variant="solid"
          color="violet"
          size="3"
          className="mt-6 w-full"
        >
          {settling ? '保存中…' : '开始本轮练习 →'}
        </Button>
      </div>

      <AdaptivePlanStageBoard rows={rows} vocab={vocab} panelTitle="词汇学习状态" />
      {selectedTodayWord && (
        <TodayWordDetailModal
          key={wordKey(selectedTodayWord)}
          words={todayStudyEntries}
          initialWord={selectedTodayWord}
          masteryMap={masteryMap}
          onClose={() => setSelectedTodayWord(null)}
        />
      )}
    </div>
  )
}
