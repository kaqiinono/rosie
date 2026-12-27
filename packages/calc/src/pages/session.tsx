'use client'

import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { notifyPlanCompletion, refreshSessionStore, useAuth } from '@rosie/core'
import { DarkScope, PracticePetReward, PracticeCompanion, usePracticePulse } from '@rosie/ui'
import {
  calcSettingsStore,
  calcStrategiesStore,
  useCalcSettings,
  useCalcStrategies,
} from '../hooks/useCalcSettings'
import { useCalcWallet, loadCalcProgressionSessions } from '@rosie/rewards'
import { useStarHud } from '@rosie/rewards'
import { useCalcMistakes } from '../hooks/useCalcMistakes'
import { calcSessionSummariesStore } from '../hooks/useCalcDaily'
import { todayProgressFromSummaries } from '../utils/calc-today-from-summaries'
import { useCalcProblemState } from '../hooks/useCalcProblemState'
import { applyMasterySideEffects, unresolvedMistakes } from '../utils/calc-mastery-sync'
import { foldCalcSettlement } from '../utils/calc-settlement-fold'
import { calcMistakesStore } from '../utils/calc-mistakes-store'
import {
  calcProblemStateStore,
  fetchProblemStatesBySignatures,
} from '../utils/calc-problem-state-store'
import {
  calcCurriculumSnapshotStore,
  syncCurriculumSnapshots,
} from '../utils/calc-curriculum-snapshot'
import CalcAppHeader from '../components/CalcAppHeader'
import CalcQuestionStage, { AnswerModeButton } from '../components/CalcQuestionStage'
import CalcSessionStatusBar from '../components/CalcSessionStatusBar'
import { type FeedbackKind } from '../components/FeedbackOverlay'
import SessionSummary from '../components/SessionSummary'
import DrillSummary from '../components/DrillSummary'
import {
  buildMistakeSession,
  strategyMistakes,
  buildSession,
  buildDrillSession,
  canSwitchAnswerMode,
  coinReward,
  type DrillParams,
} from '../utils/calc-helpers'
import {
  calcExpandedQuestionCount,
  calcPreviewQuestionCount,
  calcPlannedQuestionCount,
  clampSessionQuestionCount,
} from '../utils/calc-planned-question-count'
import {
  applySessionStarMultiplier,
  clampBonusSec,
  isInMakeupPhase,
  maxRetryCeiling,
  resolveClockSec,
  resolveTargetSec,
  tryEnqueueRetry,
} from '../utils/calc-session-policy'
import { tierOf, TIER_LABEL, suggestedTiers } from '../utils/calc-time-targets'
import { effectiveLimitSec, sourceIdForLimit } from '../utils/calc-effective-limit'
import { checkAnswer, formatAnswer, shouldAutoSubmitNumberPad } from '../utils/calc-answer'
import { diagnose } from '../utils/calc-diagnose'
import { presentationKeyOf } from '../utils/calc-concept-key'
import { blockById } from '../utils/calc-blocks'
import { coverageUniverse } from '../utils/calc-coverage'
import { skeletonMeta } from '../utils/calc-mixed'
import { buildBySourceFromLog, buildNewWeakFromLog } from '../utils/calc-session-summary'
import { CALC_FEATURES } from '../utils/calc-features'
import { loadSessionInputs } from '../utils/calc-session-inputs'
import {
  getCalcRuntime,
  settleCalcSession,
} from '../utils/calc-server-api'
import { CALC_SETTLEMENT_SCHEMA_VERSION } from '../utils/calc-settlement-contract'
import { playSfx } from '../components/audio'
import { launchConfetti } from '@rosie/core'
import { businessDate, todayStr } from '@rosie/core'
import { usePracticePendingLifecycle } from '@rosie/core'
import SessionPrepScreen from '../components/SessionPrepScreen'
import type {
  CalcLevel,
  CalcMode,
  CalcSession,
  CalcProblemState,
  CalcQuestion,
  CalcTimingMode,
  ErrorTag,
  QuestionLogEntry,
} from '@rosie/core'
import {
  calcPendingScopeKey,
  calcSessionDrillKey,
  clearCalcPendingEverywhere,
  resolveCalcSessionSnapshot,
  writeCalcSessionSnapshot,
  wrapCalcEnvelope,
  type CalcSessionSnapshot,
  resumeCalcRound,
} from '../utils/calc-session-snapshot'

interface SessionLoadProgress {
  step: number
  label: string
  detail: string
}

const SESSION_LOAD_STEPS = 6
const SESSION_LOAD_TIMEOUT_MS = 15_000

function withSessionLoadTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      reject(new Error(`${label}超时`))
    }, SESSION_LOAD_TIMEOUT_MS)
    promise.then(
      (value) => {
        window.clearTimeout(timer)
        resolve(value)
      },
      (error: unknown) => {
        window.clearTimeout(timer)
        reject(error)
      },
    )
  })
}

function SessionLoadingPanel({
  progress,
  error,
  slow,
  onRetry,
}: {
  progress: SessionLoadProgress
  error: string | null
  slow: boolean
  onRetry: () => void
}) {
  const percent = Math.min(100, Math.round((progress.step / SESSION_LOAD_STEPS) * 100))
  return (
    <div className="mx-auto w-full max-w-[440px] px-5 py-10 text-center">
      <div className="mb-5 text-[34px]" aria-hidden="true">
        {error ? '⚠️' : '🧮'}
      </div>
      <p className="text-[15px] font-black text-violet-100">{error ?? progress.label}</p>
      {!error && <p className="mt-2 text-[12px] text-violet-200/50">{progress.detail}</p>}

      <div className="mt-6 overflow-hidden rounded-full bg-white/[.07]" aria-hidden="true">
        <div
          className="h-2 rounded-full bg-amber-300 transition-[width] duration-500 ease-out"
          style={{ width: `${error ? 100 : percent}%` }}
        />
      </div>
      <div
        className="mt-2 flex items-center justify-between text-[11px] font-bold text-violet-200/40"
        role="status"
        aria-live="polite"
      >
        <span>{error ? '加载未完成' : `第 ${progress.step}/${SESSION_LOAD_STEPS} 步`}</span>
        <span>{error ? '—' : `${percent}%`}</span>
      </div>

      {(error || slow) && (
        <div className="mt-6 rounded-2xl border border-amber-300/20 bg-amber-300/[.06] p-4">
          <p className="text-[12px] leading-5 text-amber-100/70">
            {error
              ? '没有丢失练习记录。请检查网络后重新加载。'
              : '这一步比平时慢，可以继续等待，或立即重新加载。'}
          </p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-xl border border-violet-300/30 bg-violet-400/15 px-5 py-2 text-[13px] font-black text-violet-100 transition-colors hover:bg-violet-400/25"
          >
            重新加载
          </button>
        </div>
      )}
    </div>
  )
}

export default function CalcSessionPage() {
  const params = useSearchParams()
  return <CalcSession params={params} />
}

export function CalcSession({ params, taskScope, onReturnToTask, exitRef }: {
  params: Pick<URLSearchParams, 'get' | 'has' | 'toString'>
  taskScope?: string
  onReturnToTask?: () => void
  exitRef?: Ref<() => void>
}) {
  const router = useRouter()
  const { user } = useAuth()
  const {
    settings: defaultSettings,
    update,
    isLoading: settingsLoading,
    error: settingsError,
  } = useCalcSettings(user)
  const {
    strategies,
    saveStrategy,
    isLoading: strategiesLoading,
    error: strategiesError,
  } = useCalcStrategies(user)
  const requestedStrategyId = params.get('strategy')
  const sessionStrategy =
    strategies.find((strategy) => strategy.id === requestedStrategyId) ??
    strategies.find((strategy) => strategy.isActive) ??
    null
  const settings = sessionStrategy?.settings ?? defaultSettings
  const wallet = useCalcWallet(user)
  const { refresh: refreshStarHud } = useStarHud()
  const {
    unresolved,
    addMistake,
    recordCorrect,
  } = useCalcMistakes(user, { loadProblemState: !CALC_FEATURES.serverSelection })
  const problemState = useCalcProblemState(user, { autoLoad: !CALC_FEATURES.serverSelection })

  const mode: CalcMode = useMemo(() => {
    const m = params.get('mode')
    return m === 'free' || m === 'mistakes' ? m : 'daily'
  }, [params])

  /** Homepage「今日计划」口算卡：跳过准备页，直接开练 */
  const autoStart = params.get('start') === '1'
  const requestedTimingMode = useMemo<CalcTimingMode | null>(() => {
    const value = params.get('timing')
    return value === 'relaxed' || value === 'strict' || value === 'bonus' ? value : null
  }, [params])
  const requestedBonusSec = useMemo<number | null>(() => {
    const value = params.get('bonus')
    if (value == null || value === '') return null
    const parsed = Number(value)
    return Number.isFinite(parsed) ? clampBonusSec(parsed) : null
  }, [params])
  const drillKey = useMemo(
    () => taskScope ?? calcSessionDrillKey(mode, params.get('drill'), params.get('blockId')),
    [taskScope, mode, params],
  )

  const drillParams = useMemo<DrillParams | null>(() => {
    const d = params.get('drill')
    if (mode === 'mistakes') return null
    if (d === 'weak-formulas' || d === 'rules') return { type: d }
    if (d === 'breakthrough' || d === 'coverage') {
      const blockId = params.get('blockId')
      if (blockId) return { type: d, blockId }
    }
    return null
  }, [mode, params])

  const drillRound = useMemo(() => {
    const r = params.get('round')
    return r ? parseInt(r, 10) : 1
  }, [params])

  // Client-only peek for mid-exit resume (avoid SSR/hydration mismatch).
  const [sessionKey, setSessionKey] = useState(0)
  const [snapChecked, setSnapChecked] = useState(false)
  const [pendingSnap, setPendingSnap] = useState<CalcSessionSnapshot | null>(null)
  const [loadProgress, setLoadProgress] = useState<SessionLoadProgress>({
    step: 1,
    label: '正在读取口算策略',
    detail: '同步本次题量、题型和计时方式',
  })
  const [loadError, setLoadError] = useState<string | null>(null)
  const [shortfall, setShortfall] = useState(false)
  const [loadSlow, setLoadSlow] = useState(false)
  useEffect(() => {
    if (!user) return
    let cancelled = false
    setLoadProgress({
      step: 2,
      label: '正在检查练习进度',
      detail: '查找今天是否有可继续的口算',
    })
    void (async () => {
      try {
        const snap = await withSessionLoadTimeout(
          resolveCalcSessionSnapshot(user.id, mode, drillKey),
          '检查练习进度',
        )
        if (!cancelled) setPendingSnap(snap)
      } catch (error: unknown) {
        // Snapshot restore is optional. A slow cloud mirror must never block a
        // fresh practice session; the local copy was already considered first.
        console.warn('[calc session] pending snapshot check unavailable', error)
        if (!cancelled) setPendingSnap(null)
      } finally {
        if (!cancelled) setSnapChecked(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user, mode, drillKey, sessionKey])
  const resumeFromSnap = pendingSnap != null

  const [drillTargetSignatures, setDrillTargetSignatures] = useState<string[]>([])
  const loadedStatesRef = useRef<Map<string, CalcProblemState>>(new Map())
  const historySessionsRef = useRef<CalcSession[]>([])

  // ── Prep gate (daily only) ──────────────────────────────────────
  // Drills and mistakes-only sessions skip the prep screen entirely and keep
  // today's behavior (relaxed clock, no end-of-session star multiplier).
  // `prepConfirmed` captures the one-shot auto-start intent. Keep `needsPrep`
  // independent from the mutable URL so consuming `?start=1` cannot restart or
  // cancel session initialization.
  const needsPrep = mode === 'daily' && !drillParams && !resumeFromSnap
  const [prepConfirmed, setPrepConfirmed] = useState(autoStart)
  // Editable prep selections default to the persisted settings until the user
  // overrides them for this run only (admin settings page owns persisted defaults).
  const [prepModeOverride, setPrepModeOverride] = useState<CalcTimingMode | null>(null)
  const [prepBonusOverride, setPrepBonusOverride] = useState<number | null>(null)
  const requestedCount = useMemo(() => {
    const raw = params.get('count')
    if (!raw) return null
    const parsed = Number(raw)
    return Number.isFinite(parsed) && parsed > 0 ? clampSessionQuestionCount(parsed) : null
  }, [params])
  const [prepCountOverride, setPrepCountOverride] = useState<number | null>(requestedCount)
  const [answerModeOverride, setAnswerModeOverride] = useState<{
    idx: number
    mode: 'pad' | 'vertical'
  } | null>(null)
  const prepTimingMode = prepModeOverride ?? settings.timingMode
  const prepBonusSec = prepBonusOverride ?? settings.bonusSec
  // Frozen at confirm time — the session's timing authority for its whole run,
  // read from refs inside stable callbacks (clock, auto-advance, star multiplier).
  const sessionTimingModeRef = useRef<CalcTimingMode>('relaxed')
  const sessionBonusSecRef = useRef<number>(0)

  // When a same-day snapshot exists, skip prep as soon as we've checked storage.
  useEffect(() => {
    if (resumeFromSnap) setPrepConfirmed(true)
  }, [resumeFromSnap])

  const plannedEstimate = calcPlannedQuestionCount(settings)
  const sessionQuestionCount = prepCountOverride ?? plannedEstimate

  const handlePrepStart = useCallback(() => {
    sessionTimingModeRef.current = prepTimingMode
    sessionBonusSecRef.current = clampBonusSec(prepBonusSec)
    playSfx('coin', settings.soundEnabled)
    setPrepConfirmed(true)
  }, [prepTimingMode, prepBonusSec, settings.soundEnabled])

  // Clock time per the confirmed session timing mode. Relaxed sessions keep
  // this clock for proficiency measurement, but do not display it in the UI.
  const secondsForQuestion = useCallback(
    (q: CalcQuestion): number | null => {
      let explicit: number | null | undefined = null
      let sourceId = sourceIdForLimit(q)
      if (q.sourceBlockId) {
        explicit = settings.selectedBlocks.find((b) => b.id === q.sourceBlockId)?.seconds
      } else if (q.sourceMixedOpId) {
        const op = settings.mixedOps.find((m) => m.id === q.sourceMixedOpId)
        explicit = op?.seconds
        if (op) sourceId = op.skeleton
      }
      const targetSec = resolveTargetSec({
        explicitSeconds: explicit,
        sourceId,
        presentationKey: presentationKeyOf(q),
      })
      return resolveClockSec({
        mode: sessionTimingModeRef.current,
        targetSec,
        bonusSec: sessionBonusSecRef.current,
        timedAnswerEnabled: settings.timedAnswerEnabled,
        explicitSeconds: explicit,
      })
    },
    [settings.timedAnswerEnabled, settings.selectedBlocks, settings.mixedOps],
  )

  /** Cognitive withinLimit — always has a threshold (explicit ∥ TIME_TARGETS.fluent). */
  const withinLimitForQuestion = useCallback(
    (q: CalcQuestion, elapsedMs: number): boolean => {
      let explicit: number | null | undefined = null
      let sourceId = sourceIdForLimit(q)
      if (q.sourceBlockId) {
        explicit = settings.selectedBlocks.find((b) => b.id === q.sourceBlockId)?.seconds
      } else if (q.sourceMixedOpId) {
        const op = settings.mixedOps.find((m) => m.id === q.sourceMixedOpId)
        explicit = op?.seconds
        // TIME_TARGETS keys are skeleton ids for mixed ops
        if (op) sourceId = op.skeleton
      }
      return (
        elapsedMs <=
        effectiveLimitSec({
          timedAnswerEnabled: settings.timedAnswerEnabled,
          explicitSeconds: explicit,
          sourceId,
          presentationKey: presentationKeyOf(q),
        }) *
          1000
      )
    },
    [settings.timedAnswerEnabled, settings.selectedBlocks, settings.mixedOps],
  )

  const sourceKeyForLog = (q: CalcQuestion): string =>
    q.sourceBlockId
      ? `block:${q.sourceBlockId}`
      : q.sourceMixedOpId
        ? `mixed:${q.sourceMixedOpId}`
        : 'unknown'

  const targetSecForLog = useCallback(
    (q: CalcQuestion): number | null => {
      if (!settings.timedAnswerEnabled) return null
      let sec: number | null | undefined = null
      if (q.sourceBlockId) {
        sec = settings.selectedBlocks.find((b) => b.id === q.sourceBlockId)?.seconds
      } else if (q.sourceMixedOpId) {
        sec = settings.mixedOps.find((m) => m.id === q.sourceMixedOpId)?.seconds
      }
      return sec && sec > 0 ? sec : null
    },
    [settings.timedAnswerEnabled, settings.selectedBlocks, settings.mixedOps],
  )

  const labelForLog = useCallback(
    (q: CalcQuestion): string | undefined => {
      if (q.sourceBlockId) return blockById(q.sourceBlockId)?.label
      if (q.sourceMixedOpId) {
        const op = settings.mixedOps.find((m) => m.id === q.sourceMixedOpId)
        if (!op) return undefined
        return op.label ?? skeletonMeta(op.skeleton).label
      }
      return undefined
    },
    [settings.mixedOps],
  )

  const pushQuestionLog = useCallback(
    (q: CalcQuestion, elapsedMs: number, ok: boolean, firstAnswer = '') => {
      const previousOccurrences = questionLogRef.current.filter(
        (entry) => entry.signature === q.signature,
      ).length
      const occurrenceInSession = previousOccurrences + 1
      const previousIndex = questionLogRef.current.findLastIndex(
        (entry) => entry.signature === q.signature,
      )
      const intentionalRepeat =
        occurrenceInSession > 1 &&
        (q.selectionReason === 'carried-mistake' ||
          q.selectionReason === 'same-session-makeup' ||
          q.selectionReason === 'mastered-recall')
      const universe = q.sourceBlockId ? coverageUniverse(q.sourceBlockId) : null
      const curriculumIndex = universe?.indexOf(q.signature) ?? null
      const evidenceKind =
        q.selectionReason === 'same-session-makeup' || q.selectionReason === 'carried-mistake'
          ? 'makeup'
          : q.selectionReason === 'mastered-recall'
            ? 'recall'
            : 'independent'
      const entry: QuestionLogEntry = {
        key: sourceKeyForLog(q),
        ms: elapsedMs,
        ok,
        display: q.display.replace(/\s*=\s*\?\s*$/, ''),
        targetSec: targetSecForLog(q),
        label: labelForLog(q),
        signature: q.signature,
        selectionReason: q.selectionReason,
        occurrenceInSession,
        intentionalRepeat,
        previousDistance:
          previousIndex >= 0 ? questionLogRef.current.length - previousIndex - 1 : null,
        sourceBlockId: q.sourceBlockId,
        sourceMixedOpId: q.sourceMixedOpId,
        curriculumVersion: curriculumIndex === null ? undefined : universe?.version,
        curriculumIndex: curriculumIndex ?? undefined,
        evidenceKind,
        level: q.level,
        isChallenge: q.isChallenge,
        presentationKey: presentationKeyOf(q),
        firstAnswer,
        answerJson: q.answer,
        withinLimit: ok && withinLimitForQuestion(q, elapsedMs),
      }
      questionLogRef.current.push(entry)
    },
    [targetSecForLog, labelForLog, withinLimitForQuestion],
  )

  const patchQuestionLogFinallyOk = useCallback(
    (
      q: CalcQuestion,
      finallyOk: boolean,
      finalAnswer: string,
      finalMs: number,
      errorTag: ErrorTag | null,
    ) => {
      const log = questionLogRef.current
      for (let i = log.length - 1; i >= 0; i--) {
        if (log[i].signature === q.signature && log[i].finallyOk === undefined) {
          log[i] = {
            ...log[i],
            finallyOk,
            finalAnswer,
            finalMs,
            errorTag,
          }
          return
        }
      }
    },
    [],
  )

  // ── Session state ────────────────────────────────────────────────
  const [questions, setQuestions] = useState<CalcQuestion[] | null>(null)
  const [idx, setIdx] = useState(0)
  // Wrong questions collected during the session, appended to the tail for make-up.
  const wrongQueueRef = useRef<CalcQuestion[]>([])
  const maxRetryRef = useRef(0)
  // Number of originally-planned questions (excludes make-up tail).
  // Ref for use inside event-handler closures; state mirror for render.
  const plannedCountRef = useRef(0)
  const [plannedCount, setPlannedCount] = useState(0)
  const [input, setInput] = useState('')
  // Guards NumberPad auto-submit from double-settling while a settle (correct/retry/wrong)
  // is already in flight for the current question; cleared when advancing to the next one.
  const settleLockRef = useRef(false)
  const advanceTimer = useRef<number | undefined>(undefined)
  const continueAfterMiss = useRef<(() => void) | null>(null)
  useEffect(() => () => window.clearTimeout(advanceTimer.current), [])
  const [attemptsForCurrent, setAttemptsForCurrent] = useState(0)
  const { pulse,respond,reset:resetCompanion } = usePracticePulse()
  const [feedback, setFeedback] = useState<FeedbackKind>(null)
  const [revealAnswer, setRevealAnswer] = useState<string | null>(null)

  const [coinsTotal, setCoinsTotal] = useState(0)
  const coinsTotalRef = useRef(0)
  const [streak, setStreak] = useState(0)
  const [maxStreak, setMaxStreak] = useState(0)
  const maxStreakRef = useRef(0)

  // One record per question owns answer evidence, timing, and settlement input.
  const questionLogRef = useRef<QuestionLogEntry[]>([])
  const settlementIdRef = useRef<string>('')
  const finishClockRef = useRef<{ elapsedSec: number; finishedAt: string } | null>(null)
  // React state is not a synchronous lock: two completion callbacks can run
  // before `done` re-renders. Keep settlement strictly single-flight.
  const finishingRef = useRef(false)
  const resumeSettlementRef = useRef(false)
  const questionStartRef = useRef<number>(0)
  /** Which `idx` the countdown wall/ref are bound to. Prevents stale wall from
   *  the previous question from zeroing `remainingSec` on the advance render. */
  const clockBoundIdxRef = useRef<number>(-1)
  const [startedTsMs, setStartedTsMs] = useState<number>(0)
  const [startedAtIso, setStartedAtIso] = useState<string>('')
  /** Active time from earlier runs of a resumed session (excludes idle time). */
  const carriedElapsedMsRef = useRef(0)

  const [now, setNow] = useState<number>(() => Date.now())
  const [questionStartWall, setQuestionStartWall] = useState<number>(0)

  /** Bind the per-question clock to `forIdx` (sync — safe to call inside goNext). */
  const bindQuestionClock = useCallback((forIdx: number) => {
    questionStartRef.current = performance.now()
    clockBoundIdxRef.current = forIdx
    const start = Date.now()
    setQuestionStartWall(start)
    setNow(start)
  }, [])
  const [settlementSaved, setSettlementSaved] = useState(false)
  const [done, setDone] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)
  const [finalStats, setFinalStats] = useState<{
    correct: number
    retry: number
    wrong: number
    total: number
    challenge: number
    timeSec: number
    /** Mean first-attempt solve time this session, in ms (null if no data). */
    avgMs: number | null
    /** Mean per-question time of the PREVIOUS session, in ms (null if none). */
    prevAvgMs: number | null
    /** Per-source performance breakdown for this session. */
    bySource: {
      label: string
      total: number
      firstTryCorrect: number
      perMinute: number
      avgSec: number
      targetSec: number | null
    }[]
    /** Distinct wrong-question displays from this session (final answer wrong), capped. */
    newWeak: string[]
    /** Source labels to focus on next time, weakest-first. */
    nextFocus: string[]
  } | null>(null)

  const [stashToast, setStashToast] = useState<string | null>(null)

  const buildCurrentSnapshot = useCallback((): CalcSessionSnapshot | null => {
    if (done || !questions || questions.length === 0 || !startedAtIso) return null
    // Keep standalone prep available until the first answer. A task owns its frozen list.
    if (!taskScope && idx === 0 && !questionLogRef.current.length) {
      return null
    }
    return {
      version: 1,
      date: todayStr(),
      mode,
      drillKey,
      questions,
      idx,
      wrongQueue: wrongQueueRef.current,
      plannedCount: plannedCountRef.current,
      maxRetry: maxRetryRef.current,
      coinsTotal: coinsTotalRef.current,
      streak,
      maxStreak: maxStreakRef.current,
      questionLog: questionLogRef.current,
      startedAtIso,
      startedTsMs,
      carriedElapsedMs: carriedElapsedMsRef.current + Math.max(0, Date.now() - startedTsMs),
      timingMode: sessionTimingModeRef.current,
      bonusSec: sessionBonusSecRef.current,
      drillTargetSignatures,
      idempotencyKey: settlementIdRef.current || undefined,
    }
  }, [
    done,
    questions,
    idx,
    streak,
    mode,
    drillKey,
    startedAtIso,
    startedTsMs,
    drillTargetSignatures,
    taskScope,
  ])

  const pendingScopeKey = calcPendingScopeKey(mode, drillKey)
  const pendingEnabled = !!questions && questions.length > 0 && !done && !!startedAtIso

  const getEnvelope = useCallback(() => {
    const snap = buildCurrentSnapshot()
    return snap ? wrapCalcEnvelope(snap) : null
  }, [buildCurrentSnapshot])

  const { flushCloudNow } = usePracticePendingLifecycle({
    enabled: pendingEnabled,
    userId: user?.id,
    kind: 'calc',
    scopeKey: pendingScopeKey,
    getEnvelope,
  })

  const leaveSession = useCallback(() => {
    if (onReturnToTask) onReturnToTask()
    else router.push('/calc')
  }, [onReturnToTask, router])

  const handleSessionExit = useCallback(() => {
    if (onReturnToTask && done && !settlementSaved) return
    void flushCloudNow().then(leaveSession)
  }, [done, flushCloudNow, leaveSession, onReturnToTask, settlementSaved])
  useImperativeHandle(exitRef, () => handleSessionExit, [handleSessionExit])

  const handleStash = useCallback(async () => {
    const synced = await flushCloudNow()
    setStashToast(synced ? '已暂存到云端' : '已暂存在本机，云端备份失败')
    leaveSession()
  }, [flushCloudNow, leaveSession])

  useEffect(() => {
    if (!stashToast) return
    const timer = window.setTimeout(() => setStashToast(null), 3500)
    return () => window.clearTimeout(timer)
  }, [stashToast])

  // Initialize session ONCE after settings + mistakes ready, AND user is loaded
  const initRef = useRef(false)
  const settingsLoadError = settingsError || strategiesError ? '口算策略加载失败' : null
  const waitingForInitialLoad = settingsLoading || strategiesLoading || !snapChecked
  const waitingForQuestions = (!needsPrep || prepConfirmed) && !questions && !loadError

  useEffect(() => {
    if (!waitingForInitialLoad && !waitingForQuestions) return
    const timer = window.setTimeout(() => setLoadSlow(true), 8_000)
    return () => window.clearTimeout(timer)
  }, [waitingForInitialLoad, waitingForQuestions, sessionKey])

  const handleLoadRetry = useCallback(() => {
    initRef.current = false
    setQuestions(null)
    setPendingSnap(null)
    setSnapChecked(false)
    setLoadError(null)
    setLoadSlow(false)
    setLoadProgress({
      step: 1,
      label: '正在重新读取口算策略',
      detail: '重新连接并同步本次练习设置',
    })
    if (user) {
      calcSettingsStore.invalidate(user.id)
      calcStrategiesStore.invalidate(user.id)
      calcMistakesStore.invalidate(user.id)
      calcProblemStateStore.invalidate(user.id)
      calcCurriculumSnapshotStore.invalidate(user.id)
      void Promise.all([
        calcSettingsStore.ensureLoaded(user.id),
        calcStrategiesStore.ensureLoaded(user.id),
      ]).catch(() => undefined)
    }
    setSessionKey((key) => key + 1)
  }, [user])

  useEffect(() => {
    if (initRef.current) return
    if (!snapChecked) return
    if (settingsLoading || strategiesLoading) return
    if (settingsError || strategiesError) return
    if (!user) return
    if (needsPrep && !prepConfirmed) return
    initRef.current = true
    let abandoned = false
    setLoadError(null)
    setLoadSlow(false)
    setLoadProgress({
      step: 3,
      label: '正在匹配本次题型',
      detail: '按当前策略获取有限范围的候选题',
    })

    if (!pendingSnap && autoStart) {
      sessionTimingModeRef.current = requestedTimingMode ?? settings.timingMode
      sessionBonusSecRef.current = requestedBonusSec ?? clampBonusSec(settings.bonusSec)
    }
    let prepared = false
    const init = async () => {
      if (pendingSnap) {
        setLoadProgress({
          step: 4,
          label: '正在恢复练习现场',
          detail: '同步已答题目、错题和计时记录',
        })
        const [loadedStates] = await Promise.all([
          CALC_FEATURES.serverSelection
            ? fetchProblemStatesBySignatures(user.id, pendingSnap.questions.map((q) => q.signature))
            : problemState.loadAll(),
          calcMistakesStore.ensureLoaded(user.id),
        ])
        if (abandoned) return
        loadedStatesRef.current = loadedStates

        const restored = resumeCalcRound(pendingSnap)
        // Only an explicit start from the practice form overrides an unfinished round.
        const useSelection = autoStart && mode === 'daily' && !drillParams && !restored.completed
        sessionTimingModeRef.current = useSelection && requestedTimingMode != null
          ? requestedTimingMode : pendingSnap.timingMode
        sessionBonusSecRef.current = useSelection && requestedBonusSec != null
          ? requestedBonusSec : clampBonusSec(pendingSnap.bonusSec)
        prepared = true
        setQuestions(restored.questions)
        setIdx(restored.idx)
        wrongQueueRef.current = restored.wrongQueue
        setAttemptsForCurrent(restored.retry ? 1 : 0)
        resumeSettlementRef.current = restored.completed
        plannedCountRef.current = pendingSnap.plannedCount
        setPlannedCount(pendingSnap.plannedCount)
        maxRetryRef.current = pendingSnap.maxRetry
        coinsTotalRef.current = pendingSnap.coinsTotal
        setCoinsTotal(pendingSnap.coinsTotal)
        setStreak(pendingSnap.streak)
        maxStreakRef.current = pendingSnap.maxStreak
        setMaxStreak(pendingSnap.maxStreak)
        questionLogRef.current = restored.log
        settlementIdRef.current = pendingSnap.idempotencyKey ?? crypto.randomUUID()
        finishClockRef.current = null
        setStartedAtIso(pendingSnap.startedAtIso)
        // Restart the clock and carry the earlier active time, so the hours between
        // stash and resume don't land in `time_spent_sec`.
        carriedElapsedMsRef.current = pendingSnap.carriedElapsedMs ?? 0
        setStartedTsMs(Date.now())
        setDrillTargetSignatures(pendingSnap.drillTargetSignatures)
        questionStartRef.current = performance.now()
        return
      }

      const [context, sessions] = await Promise.all([
        loadSessionInputs(user.id, settings, mode, drillParams, sessionQuestionCount, problemState.loadAll),
        mode === 'mistakes' || (drillParams && drillParams.type !== 'breakthrough')
          ? Promise.resolve<CalcSession[]>([])
          : loadCalcProgressionSessions(user.id),
        !drillParams ? calcMistakesStore.refreshInBackground(user.id) : Promise.resolve(),
      ])
      if (abandoned) return
      setLoadProgress({
        step: 4,
        label: '正在合并学习记录',
        detail: '整理错题、熟练度和最近练习表现',
      })
      if (!CALC_FEATURES.serverSelection) {
        await applyMasterySideEffects(user.id, { kind: 'reconcile' })
        if (abandoned) return
        context.problemStates = new Map(Object.entries(calcProblemStateStore.getSessionData(user.id) ?? {}))
      }
      const states = context.problemStates
      loadedStatesRef.current = states
      historySessionsRef.current = sessions
      context.sessions = sessions
      context.today = todayStr()
      setLoadProgress({ step: 5, label: '正在生成本次题目', detail: '按练习范围补齐缺口、去除重复题' })

      let session: CalcQuestion[]
      if (drillParams) {
        session = buildDrillSession(
          drillParams, states, drillParams.type === 'rules' ? 24 : 20,
          settings.verticalForBigNumbers, context,
        )
        if (drillParams.type === 'weak-formulas') {
          setDrillTargetSignatures(session.map((q) => q.signature))
        }
      } else {
        const mistakes = unresolvedMistakes(calcMistakesStore.getSessionData(user.id) ?? [], states)
        session = mode === 'mistakes'
          ? buildMistakeSession(mistakes, states, sessionQuestionCount, settings.verticalForBigNumbers)
          : buildSession(settings, context, strategyMistakes(settings, mistakes), sessionQuestionCount)
      }
      if (!session.length) {
        if (onReturnToTask) onReturnToTask()
        else if (mode === 'mistakes') router.replace('/calc/mistakes')
        else if (!drillParams) router.replace('/setting/calc')
        else router.replace(drillParams.type === 'coverage' ? '/calc/report?tab=coverage' : '/calc/report')
        return
      }
      const carried = session.filter((q) => q.selectionReason === 'carried-mistake').length
      const base = session.length - carried
      setShortfall(drillParams?.type === 'breakthrough' ? base < 20 :
        !drillParams && mode !== 'mistakes' && base < calcExpandedQuestionCount(settings, sessionQuestionCount))
      prepared = true
      plannedCountRef.current = session.length
      setPlannedCount(session.length)
      setQuestions(session)
      maxRetryRef.current = mode === 'mistakes' ? 0 : Math.max(0, maxRetryCeiling(base) - carried)
      setStartedAtIso(new Date().toISOString())
      settlementIdRef.current = crypto.randomUUID()
      finishClockRef.current = null
      setStartedTsMs(Date.now())
      carriedElapsedMsRef.current = 0
      questionStartRef.current = performance.now()
      questionLogRef.current = []
      setLoadProgress({
        step: 6,
        label: '准备完成',
        detail: '马上开始口算',
      })
    }
    void withSessionLoadTimeout(init(), '准备口算题目').catch((error: unknown) => {
      if (abandoned) return
      abandoned = true
      initRef.current = false
      console.error('[calc session] initialization failed', error)
      setLoadError(
        error instanceof Error && error.message.includes('超时')
          ? '准备题目超时，请重新加载'
          : '准备题目失败，请重新加载',
      )
    })
    return () => {
      abandoned = true
      if (!prepared) initRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    user,
    settingsLoading,
    strategiesLoading,
    settingsError,
    strategiesError,
    drillParams,
    sessionKey,
    needsPrep,
    prepConfirmed,
    snapChecked,
    pendingSnap,
  ])

  // Consume the one-shot auto-start flag only after initialization has
  // completed. Removing it while step 3 is still running changes `needsPrep`,
  // which tears down the initialization effect and can leave the page waiting
  // forever until a manual retry.
  useEffect(() => {
    if (taskScope || !questions || !params.has('start')) return
    const next = new URLSearchParams(params.toString())
    next.delete('start')
    const qs = next.toString()
    router.replace(`/calc/session${qs ? `?${qs}` : ''}`, { scroll: false })
  }, [params, questions, router, taskScope])

  // Persist in-progress session so mid-exit / refresh can resume.
  useEffect(() => {
    const snap = buildCurrentSnapshot()
    if (!snap) return
    writeCalcSessionSnapshot(user?.id, snap)
  }, [buildCurrentSnapshot, attemptsForCurrent, feedback, user?.id])

  // Bind clock on idx/questions change when goNext hasn't already (init / resume).
  useEffect(() => {
    if (!questions || idx >= questions.length) return
    if (clockBoundIdxRef.current === idx) return
    bindQuestionClock(idx)
  }, [idx, questions, bindQuestionClock])

  // Timer tick (subscribe to clock)
  useEffect(() => {
    if (done || !questions) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [done, questions])

  // 挑战题只在进度旁标记，保留原来的音效设置。
  useEffect(() => {
    if (questions?.[idx]?.isChallenge) playSfx('challenge', settings.soundEnabled)
  }, [questions, idx, settings.soundEnabled])

  const currentSeconds =
    questions && idx < questions.length ? secondsForQuestion(questions[idx]) : null
  // Clock must be bound to the current idx — otherwise a just-advanced question
  // briefly inherits the previous question's wall and looks already timed out.
  const clockReady = questionStartWall !== 0 && clockBoundIdxRef.current === idx
  const elapsedSec = clockReady && !feedback ? Math.floor((now - questionStartWall) / 1000) : 0
  const isRelaxedClock = sessionTimingModeRef.current === 'relaxed'
  const remainingSec =
    currentSeconds && currentSeconds > 0
      ? feedback || !clockReady
        ? currentSeconds
        : // Relaxed soft clock keeps ticking past 0 (negative = overtime seconds).
          // Strict/bonus clamp at 0 — auto-advance settles the question.
          isRelaxedClock
          ? currentSeconds - elapsedSec
          : Math.max(0, currentSeconds - elapsedSec)
      : null
  // Relaxed soft clock: stay on the question past 0, count overtime, light red.
  const timerOvertime =
    !!currentSeconds &&
    currentSeconds > 0 &&
    clockReady &&
    !feedback &&
    elapsedSec >= currentSeconds &&
    isRelaxedClock

  // ── Finish handler ───────────────────────────────────────────────
  const finishSession = useCallback(async () => {
    if (finishingRef.current) return
    finishingRef.current = true
    setFinishError(null)
    setDone(true)
    finishClockRef.current ??= {
      elapsedSec: Math.floor(
        (carriedElapsedMsRef.current + Math.max(0, Date.now() - startedTsMs)) / 1000,
      ),
      finishedAt: new Date().toISOString(),
    }
    const finalElapsed = finishClockRef.current.elapsedSec
    const log = questionLogRef.current
    const correctCount = log.filter((a) => a.ok).length
    const retryCount = log.filter((a) => !a.ok && a.finallyOk).length
    const wrongCount = log.filter((a) => a.finallyOk === false).length
    const challengeCorrect = log.filter((a) => a.isChallenge && a.finallyOk).length

    // ── Timing analysis: this session's avg per-question time vs the previous session ──
    const qTimes = log.map((entry) => entry.ms)
    const avgMs =
      qTimes.length > 0 ? Math.round(qTimes.reduce((s, t) => s + t, 0) / qTimes.length) : null
    const prevSession = historySessionsRef.current[0]
    const prevAvgMs = prevSession
      ? prevSession.questionTimesMs && prevSession.questionTimesMs.length > 0
        ? Math.round(
            prevSession.questionTimesMs.reduce((s, t) => s + t, 0) /
              prevSession.questionTimesMs.length,
          )
        : prevSession.count > 0
          ? Math.round((prevSession.timeSpentSec * 1000) / prevSession.count)
          : null
      : null

    const topLevel = log.reduce<CalcLevel>((max, a) => {
      const av = a.level === 'C' ? 99 : (a.level ?? 1)
      const mv = max === 'C' ? 99 : (max as number)
      return av > mv ? (a.level ?? max) : max
    }, 1)

    // ── Record lightweight per-signature proficiency with source attribution ──
    const today = businessDate(finishClockRef.current.finishedAt)
    settlementIdRef.current ||= crypto.randomUUID()
    // Per-source / weak / next-focus — same helpers as home history replay
    const bySource = buildBySourceFromLog(questionLogRef.current)
    const newWeak = buildNewWeakFromLog(questionLogRef.current)
    const nextFocus = [...bySource]
      .sort(
        (a, b) =>
          a.firstTryCorrect / Math.max(1, a.total) - b.firstTryCorrect / Math.max(1, b.total),
      )
      .slice(0, 5)
      .map((s) => s.label)

    setFinalStats({
      correct: correctCount,
      retry: retryCount,
      wrong: wrongCount,
      total: log.length,
      challenge: challengeCorrect,
      timeSec: finalElapsed,
      avgMs,
      prevAvgMs,
      bySource,
      newWeak,
      nextFocus,
    })

    // End-of-session star multiplier (daily main path only — drills/mistakes
    // never confirmed a prep mode, so they stay at the ×1.0 default).
    const finalCoins =
      !drillParams && mode === 'daily'
        ? applySessionStarMultiplier(
            coinsTotalRef.current,
            sessionTimingModeRef.current,
            sessionBonusSecRef.current,
          )
        : coinsTotalRef.current

    const finishedAt = finishClockRef.current.finishedAt
    const sessionRecord = {
      date: today,
      startedAt: startedAtIso,
      finishedAt,
      count: log.length,
      correctCount,
      retryCount,
      wrongCount,
      challengeCorrect,
      timeSpentSec: finalElapsed,
      coinsEarned: finalCoins,
      mode,
      maxStreak: maxStreakRef.current,
      topLevel,
      questionTimesMs: qTimes,
      questionLog: log,
    }
    // Unified mode makes session, state, progress and reward one transaction.
    // Legacy mode remains intact as the emergency rollback path.
    let checkDailyTarget = true
    try {
      // Capture the revision before reading the exact signatures. A concurrent
      // commit then conflicts instead of replacing another device's progress.
      const runtime = CALC_FEATURES.unifiedSettlement && user ? await getCalcRuntime() : null
      const nextSessionNo = (runtime?.lastSessionNo ?? settings.sessionCounter) + 1
      const signatures = log.flatMap((entry) => entry.signature ? [entry.signature] : [])
      const previous = runtime && user
        ? await fetchProblemStatesBySignatures(user.id, signatures)
        : loadedStatesRef.current
      let nextStates = foldCalcSettlement(log, previous, nextSessionNo, today, true)
      if (runtime && user) {
        const summaries = calcSessionSummariesStore.getSessionData(user.id)
        const saved = await settleCalcSession(user.id, {
          idempotencyKey: settlementIdRef.current,
          expectedRevision: runtime.revision,
          clientSchemaVersion: CALC_SETTLEMENT_SCHEMA_VERSION,
          session: sessionRecord,
          problemStates: nextStates,
        })
        // A concurrent refresh or a replay may already include this session.
        if (summaries && !saved.idempotentReplay && summaries === calcSessionSummariesStore.getSessionData(user.id)) {
          const active = calcSettingsStore.getSessionData(user.id)
          if (active) {
            const target = calcPlannedQuestionCount(active)
            const before = todayProgressFromSummaries(summaries.sessions, today).todayProblems
            checkDailyTarget = before < target && before + correctCount + retryCount + wrongCount >= target
          }
          calcSessionSummariesStore.patchSessionData(user.id, prev => ({
            sessions: [...prev.sessions, { date: today, correct_count: correctCount, retry_count: retryCount, wrong_count: wrongCount }],
          }))
        } else {
          void refreshSessionStore(calcSessionSummariesStore.storeKey, user.id).catch(() => undefined)
        }
        calcCurriculumSnapshotStore.invalidate(user.id)
        nextStates = saved.idempotentReplay
          ? [...(await fetchProblemStatesBySignatures(user.id, signatures)).values()]
          : nextStates.map((state) => ({ ...state, appliedRevision: saved.revision }))
      }
      if (nextStates.length && user) {
        await applyMasterySideEffects(user.id, {
          kind: 'main_path_states',
          states: nextStates,
          sessionNo: nextSessionNo,
        })
        if (!runtime) await syncCurriculumSnapshots(user.id, nextStates)
      }
      if (!runtime) await wallet.recordSession(sessionRecord, settlementIdRef.current)
      for (const state of nextStates) loadedStatesRef.current.set(state.signature, state)
    } catch (error: unknown) {
      console.error('[calc settlement] failed', error)
      finishingRef.current = false
      setFinishError('本次记录尚未保存，请检查网络后重试。不会重复发放星星。')
      return
    }
    if (user && log.length && checkDailyTarget) notifyPlanCompletion(user.id, 'calc', today)
    coinsTotalRef.current = finalCoins
    setCoinsTotal(finalCoins)
    if (CALC_FEATURES.unifiedSettlement) {
      void wallet.refresh().catch((error: unknown) => {
        console.warn('[calc wallet] refresh failed', error)
      })
    }
    // Only now — clearing before the row is persisted would leave a failed insert
    // with neither a session row nor a resumable snapshot.
    await clearCalcPendingEverywhere(user?.id, mode, drillKey, settlementIdRef.current)
    setSettlementSaved(true)
    // Sync the global StarHud balance so the top-left chip updates immediately.
    void refreshStarHud()

    // Keep the legacy per-strategy counter separate from the server session number.
    if (!drillParams && mode !== 'mistakes') {
      const nextSessionCounter = settings.sessionCounter + 1
      if (sessionStrategy && !sessionStrategy.isActive) {
        await saveStrategy(sessionStrategy.id, sessionStrategy.name, {
          ...settings,
          sessionCounter: nextSessionCounter,
        })
      } else {
        update({ sessionCounter: nextSessionCounter })
      }
    }

    playSfx('complete', settings.soundEnabled)
    launchConfetti(30)
  }, [
    drillParams,
    wallet,
    refreshStarHud,
    mode,
    settings,
    sessionStrategy,
    saveStrategy,
    update,
    startedTsMs,
    startedAtIso,
    user,
    drillKey,
  ])

  // A pause during the final answer banner already has every answer.
  useEffect(() => {
    if (!questions || !resumeSettlementRef.current) return
    resumeSettlementRef.current = false
    void finishSession()
  }, [questions, finishSession])

  // ── Submit answer ────────────────────────────────────────────────
  // Shared outcome bookkeeping for a settled question (correct, or final-wrong with
  // no further retry). Updates streak/coins/log/mistakes/feedback and schedules advance.
  const settleQuestion = useCallback(
    (
      q: CalcQuestion,
      isCorrect: boolean,
      isFirstTry: boolean,
      elapsedMs: number,
      withinLimit: boolean,
      wasMistake: boolean,
      userAnswer: string,
    ) => {
      respond(isCorrect, !isFirstTry || wasMistake)
      const errorTag = isCorrect ? null : diagnose(q, userAnswer)
      patchQuestionLogFinallyOk(q, isCorrect, userAnswer, elapsedMs, errorTag)

      window.clearTimeout(advanceTimer.current)
      const goNext = () => {
        continueAfterMiss.current = null
        settleLockRef.current = false
        setFeedback(null)
        setInput('')
        setAttemptsForCurrent(0)
        setRevealAnswer(null)
        if (!questions) return
        if (idx + 1 < questions.length) {
          // Sync-bind before setIdx so the advance render never sees a stale wall.
          bindQuestionClock(idx + 1)
          setIdx((i) => i + 1)
          return
        }
        if (wrongQueueRef.current.length > 0) {
          const drained = wrongQueueRef.current
          wrongQueueRef.current = []
          setQuestions((prev) => (prev ? [...prev, ...drained] : prev))
          bindQuestionClock(idx + 1)
          setIdx((i) => i + 1)
          return
        }
        void finishSession()
      }

      if (isCorrect) {
        const sec = secondsForQuestion(q)
        const speedBonus = isFirstTry && sec && sec > 0 && withinLimit ? 1 : 0
        const reward = (isFirstTry ? coinReward(q, streak) : 0) + speedBonus
        const isChallengeCorrect = q.isChallenge && isFirstTry
        playSfx(isChallengeCorrect ? 'streak' : 'correct', settings.soundEnabled)
        if (reward > 0) playSfx('coin', settings.soundEnabled)
        coinsTotalRef.current += reward
        setCoinsTotal((c) => c + reward)
        const nextStreak = isFirstTry ? streak + 1 : 0
        setStreak(nextStreak)
        if (nextStreak > maxStreakRef.current) {
          maxStreakRef.current = nextStreak
          setMaxStreak(nextStreak)
        }
        if (wasMistake && !CALC_FEATURES.unifiedSettlement) {
          void recordCorrect(q.signature, settings.sessionCounter + 1)
        }
        if (settings.immersiveMode || sessionTimingModeRef.current !== 'relaxed') {
          goNext()
        } else {
          setFeedback('correct')
          advanceTimer.current = window.setTimeout(goNext, 500)
        }
        return
      }

      // final wrong
      if (!settings.immersiveMode) {
        setFeedback('wrong')
        setRevealAnswer(formatAnswer(q.answer))
        playSfx('wrong', settings.soundEnabled)
      }
      setStreak(0)
      // Legacy settlement still writes mistakes per question. Unified mode folds
      // this evidence with the final log so a failed session has no partial writes.
      if (!CALC_FEATURES.unifiedSettlement) {
        void addMistake(q, settings.sessionCounter + 1, userAnswer, errorTag)
      }
      const inMakeup = isInMakeupPhase(idx, plannedCountRef.current) ||
        q.selectionReason === 'carried-mistake' || q.selectionReason === 'same-session-makeup'
      if (!q.isChallenge && mode !== 'mistakes' && !inMakeup &&
          !wrongQueueRef.current.some((item) => item.signature === q.signature)) {
        const { pool } = tryEnqueueRetry(
          wrongQueueRef.current,
          { ...q, selectionReason: 'same-session-makeup' },
          maxRetryRef.current,
        )
        wrongQueueRef.current = pool
      }
      if (settings.immersiveMode) {
        goNext()
      } else if (sessionTimingModeRef.current === 'relaxed') {
        continueAfterMiss.current = goNext
      } else {
        advanceTimer.current = window.setTimeout(goNext, 1200)
      }
    },
    [
      questions,
      idx,
      streak,
      respond,
      mode,
      settings.soundEnabled,
      settings.sessionCounter,
      settings.immersiveMode,
      addMistake,
      recordCorrect,
      finishSession,
      secondsForQuestion,
      patchQuestionLogFinallyOk,
      bindQuestionClock,
    ],
  )

  // Strict/bonus auto-advance: clock hits 0 → settle as final wrong (unanswered),
  // once per question. Relaxed mode never auto-advances (ref stays 'relaxed').
  const autoAdvancedIdxRef = useRef<number>(-1)
  useEffect(() => {
    if (done || !questions || idx >= questions.length) return
    const timingMode = sessionTimingModeRef.current
    if (timingMode !== 'strict' && timingMode !== 'bonus') return
    if (feedback) return
    // Stale wall from the previous question must not auto-advance the next one.
    if (clockBoundIdxRef.current !== idx) return
    if (remainingSec === null || remainingSec > 0) return
    if (autoAdvancedIdxRef.current === idx) return
    autoAdvancedIdxRef.current = idx

    const q = questions[idx]
    const elapsedMs = Math.round(performance.now() - questionStartRef.current)
    const withinLimit = withinLimitForQuestion(q, elapsedMs)
    if (attemptsForCurrent === 0) {
      pushQuestionLog(q, elapsedMs, false)
    }
    const wasMistake = unresolved.some((m) => m.signature === q.signature)
    settleQuestion(q, false, false, elapsedMs, withinLimit, wasMistake, '')
  }, [
    done,
    questions,
    idx,
    feedback,
    remainingSec,
    attemptsForCurrent,
    unresolved,
    withinLimitForQuestion,
    settleQuestion,
    pushQuestionLog,
  ])

  // Self-grading pads (竖式 / 余数 / 分数) lock + show inline 红/绿 on submit. They
  // run the SAME two-try loop as the number pad: first wrong → retry (竖式 keeps the
  // current grid + keypad; other pads remount via padKey); second wrong → final wrong.
  const settleSelfGraded = useCallback(
    (q: CalcQuestion, isCorrect: boolean, userAnswer: string) => {
      const elapsedMs = Math.round(performance.now() - questionStartRef.current)
      const withinLimit = withinLimitForQuestion(q, elapsedMs)
      if (attemptsForCurrent === 0) {
        pushQuestionLog(q, elapsedMs, isCorrect, userAnswer)
      }
      const wasMistake = unresolved.some((m) => m.signature === q.signature)

      if (isCorrect) {
        settleQuestion(
          q,
          true,
          attemptsForCurrent === 0,
          elapsedMs,
          withinLimit,
          wasMistake,
          userAnswer,
        )
        return
      }
      if (settings.immersiveMode) {
        settleQuestion(q, false, false, elapsedMs, withinLimit, wasMistake, userAnswer)
        return
      }
      // first miss → 竖式: wrong cells in place + inline hint; others: brief retry banner.
      // makeup is single-pass: no soft retry when idx >= plannedCount.
      if (q.selectionReason !== 'carried-mistake' && !isInMakeupPhase(idx, plannedCountRef.current) && attemptsForCurrent === 0) {
        setStreak(0)
        playSfx('retry', settings.soundEnabled)
        respond(false)
        setFeedback('retry')
        setAttemptsForCurrent(1)
        advanceTimer.current = window.setTimeout(() => setFeedback(null), 900)
      } else {
        settleQuestion(q, false, false, elapsedMs, withinLimit, wasMistake, userAnswer)
      }
    },
    [
      idx,
      attemptsForCurrent,
      unresolved,
      settings,
      settleQuestion,
      respond,
      withinLimitForQuestion,
      pushQuestionLog,
    ],
  )

  // 竖式: VerticalCalc/DivisionVertical self-grade and emit the typed answer.
  const handleVerticalSubmit = useCallback(
    (isCorrect: boolean, userAnswer: string) => {
      if (!questions || done || feedback === 'wrong' || feedback === 'correct') return
      settleSelfGraded(questions[idx], isCorrect, userAnswer)
    },
    [questions, done, feedback, idx, settleSelfGraded],
  )

  // 余数: RemainderPad collects 商/余 and submits a "q…r" string, graded by checkAnswer.
  const handleRemainderSubmit = useCallback(
    (combined: string) => {
      if (!questions || done || feedback) return
      const q = questions[idx]
      settleSelfGraded(q, checkAnswer(combined, q.answer), combined)
    },
    [questions, done, feedback, idx, settleSelfGraded],
  )

  // 分数: FractionPad submits "num/den". checkAnswer accepts any equivalent fraction.
  const handleFractionSubmit = useCallback(
    (combined: string) => {
      if (!questions || done || feedback) return
      const q = questions[idx]
      const correct = checkAnswer(combined, q.answer)
      settleSelfGraded(q, correct, combined)
    },
    [questions, done, feedback, idx, settleSelfGraded],
  )

  // Shared NumberPad settle path — takes an explicit `raw` string rather than closing over
  // `input` state, so the auto-submit path (which fires from onInputChange with the just-typed
  // value) never races a stale `input` that hasn't re-rendered yet.
  const submitNumberPadAnswer = useCallback(
    (raw: string) => {
      if (!questions || done || feedback) return
      const q = questions[idx]
      const userAns = Number(raw)
      if (!Number.isFinite(userAns)) return

      const isCorrect = checkAnswer(raw, q.answer)
      const wasMistake = unresolved.some((m) => m.signature === q.signature)

      const elapsedMs = Math.round(performance.now() - questionStartRef.current)
      const withinLimit = withinLimitForQuestion(q, elapsedMs)
      if (attemptsForCurrent === 0) {
        pushQuestionLog(q, elapsedMs, isCorrect, raw)
      }

      if (isCorrect) {
        settleQuestion(q, true, attemptsForCurrent === 0, elapsedMs, withinLimit, wasMistake, raw)
        return
      }

      if (settings.immersiveMode) {
        settleQuestion(q, false, false, elapsedMs, withinLimit, wasMistake, raw)
        return
      }

      // wrong: first miss → retry; second miss → settle as final wrong.
      // makeup is single-pass: no soft retry when idx >= plannedCount.
      if (q.selectionReason !== 'carried-mistake' && !isInMakeupPhase(idx, plannedCountRef.current) && attemptsForCurrent === 0) {
        respond(false)
        setFeedback('retry')
        setStreak(0)
        playSfx('retry', settings.soundEnabled)
        advanceTimer.current = window.setTimeout(() => {
          setFeedback(null)
          setInput('')
          setAttemptsForCurrent(1)
        }, 700)
      } else {
        settleQuestion(q, false, false, elapsedMs, withinLimit, wasMistake, raw)
      }
    },
    [
      questions,
      done,
      feedback,
      idx,
      attemptsForCurrent,
      unresolved,
      settings,
      settleQuestion,
      respond,
      withinLimitForQuestion,
      pushQuestionLog,
    ],
  )

  const handleSubmit = useCallback(() => {
    submitNumberPadAnswer(input)
  }, [submitNumberPadAnswer, input])

  // NumberPad only: as the child types, auto-settle once the input matches the answer
  // (gated by settings.autoSubmitOnMatch) so a correct entry doesn't need an explicit tap.
  const handleNumberPadInputChange = useCallback(
    (next: string) => {
      setInput(next)
      if (!settings.autoSubmitOnMatch) return
      if (!questions || done) return
      const q = questions[idx]
      if (!q) return
      if (q.answer.kind !== 'int' && q.answer.kind !== 'decimal') return
      if (feedback) return
      if (settleLockRef.current) return
      if (!shouldAutoSubmitNumberPad(next, q.answer)) return
      settleLockRef.current = true
      submitNumberPadAnswer(next)
    },
    [settings.autoSubmitOnMatch, questions, done, idx, feedback, submitNumberPadAnswer],
  )

  // Compute breakthrough drill summary values from the just-completed session's log.
  // Must use questionLogRef.current — wallet.sessions[0] is stale at this point because
  // recordSession() is async and wallet hasn't re-fetched yet when DrillSummary renders.
  const breakthroughLog = done && drillParams?.type === 'breakthrough' ? questionLogRef.current.slice(0, plannedCountRef.current) : []
  const btAvgSec =
    breakthroughLog.length > 0
      ? +(breakthroughLog.reduce((a, e) => a + e.ms, 0) / breakthroughLog.length / 1000).toFixed(1)
      : 0
  const btAccuracy = breakthroughLog.filter((entry) => entry.ok).length / Math.max(1, breakthroughLog.length)
  const btTier = drillParams?.blockId
    ? tierOf(btAvgSec, btAccuracy, suggestedTiers(drillParams.blockId))
    : null

  const visibleLoadProgress: SessionLoadProgress =
    settingsLoading || strategiesLoading
      ? {
          step: 1,
          label: '正在读取口算策略',
          detail: '同步本次题量、题型和计时方式',
        }
      : !snapChecked
        ? {
            step: 2,
            label: '正在检查练习进度',
            detail: '查找今天是否有可继续的口算',
          }
        : loadProgress
  const visibleLoadError = loadError ?? settingsLoadError

  if (waitingForInitialLoad || visibleLoadError) {
    return (
      <>
        <CalcAppHeader title="练习中" backHref="/calc" onBack={onReturnToTask} backLabel={onReturnToTask ? '返回任务' : '返回'} />
        <SessionLoadingPanel
          progress={visibleLoadProgress}
          error={visibleLoadError}
          slow={loadSlow}
          onRetry={handleLoadRetry}
        />
      </>
    )
  }

  if (needsPrep && !prepConfirmed) {
    const previewCount = calcPreviewQuestionCount(settings, sessionQuestionCount)
    return (
      <>
        <CalcAppHeader title="准备练习" backHref="/calc" onBack={onReturnToTask} backLabel={onReturnToTask ? '返回任务' : '返回'} />
        <SessionPrepScreen
          previewCount={previewCount}
          plannedEstimate={plannedEstimate}
          questionCount={sessionQuestionCount}
          maxRetry={maxRetryCeiling(previewCount)}
          timingMode={prepTimingMode}
          bonusSec={prepBonusSec}
          onChangeMode={setPrepModeOverride}
          onChangeCount={(count) => setPrepCountOverride(clampSessionQuestionCount(count))}
          onChangeBonus={setPrepBonusOverride}
          onStart={handlePrepStart}
          onBack={leaveSession}
        />
      </>
    )
  }

  if (!questions || questions.length === 0) {
    return (
      <>
        <CalcAppHeader title="练习中" backHref="/calc" onBack={onReturnToTask} backLabel={onReturnToTask ? '返回任务' : '返回'} />
        <SessionLoadingPanel
          progress={visibleLoadProgress}
          error={visibleLoadError}
          slow={loadSlow}
          onRetry={handleLoadRetry}
        />
      </>
    )
  }

  function resetRound() {
    window.clearTimeout(advanceTimer.current)
    continueAfterMiss.current = null
    setPendingSnap(null)
    setQuestions(null)
    setIdx(0)
    finishingRef.current = false
    finishClockRef.current = null
    wrongQueueRef.current = []
    maxRetryRef.current = 0
    plannedCountRef.current = 0
    setPlannedCount(0)
    setInput('')
    setAttemptsForCurrent(0)
    setFeedback(null)
    setRevealAnswer(null)
    questionLogRef.current = []
    coinsTotalRef.current = 0
    setCoinsTotal(0)
    setStreak(0)
    maxStreakRef.current = 0
    resetCompanion()
    setMaxStreak(0)
    setStartedTsMs(0)
    setStartedAtIso('')
    setSettlementSaved(false)
    setDone(false)
    setFinalStats(null)
    initRef.current = false
    autoAdvancedIdxRef.current = -1
    clockBoundIdxRef.current = -1
    settleLockRef.current = false
    setPrepConfirmed(false)
    setPrepModeOverride(null)
    setPrepBonusOverride(null)
    setAnswerModeOverride(null)
    setShortfall(false)
  }

  const currentQ = questions[idx]
  const questionForStage =
    answerModeOverride?.idx === idx
      ? { ...currentQ, answerMode: answerModeOverride.mode }
      : currentQ
  const planned = plannedCount || questions.length
  const stageDisabled =
    done ||
    (!settings.immersiveMode &&
      (questionForStage.answerMode === 'vertical' ? feedback === 'wrong' || feedback === 'correct' : !!feedback))
  const padKey =
    settings.immersiveMode || questionForStage.answerMode === 'vertical'
      ? String(idx)
      : `${idx}:${attemptsForCurrent}`

  const switchMode = questionForStage.answerMode === 'vertical' ? 'pad' : 'vertical'
  const tag = currentQ.isChallenge
    ? '挑战题'
    : currentQ.selectionReason === 'coverage'
      ? '新题'
      : currentQ.selectionReason === 'carried-mistake' || currentQ.selectionReason === 'same-session-makeup'
        ? '补练'
        : currentQ.selectionReason === 'mastered-recall' ? '复习' : undefined

  return (
    <>
      <DarkScope>
        <main className="calc-practice" style={onReturnToTask ? undefined : { top: 'var(--app-top-inset, 0px)' }} aria-label="口算练习">
          <CalcSessionStatusBar
            companion={!done && <PracticeCompanion subject="calc" pulse={pulse} sessionStars={coinsTotal}
              compact silent={settings.immersiveMode} />}
            onExit={handleSessionExit}
            exitLabel={onReturnToTask ? '收起' : '退出'}
            onStash={done ? undefined : () => void handleStash()}
            showTimer={!isRelaxedClock}
            remainingSec={remainingSec}
            bonusSec={sessionTimingModeRef.current === 'bonus' ? sessionBonusSecRef.current : null}
            timerOvertime={timerOvertime}
            idx={idx}
            planned={planned}
            total={questions.length}
            tag={tag}
            feedback={settings.immersiveMode ? null : feedback}
            onContinue={feedback === 'wrong' && isRelaxedClock
              ? () => continueAfterMiss.current?.() : undefined}
            revealAnswer={revealAnswer}
            modeSwitch={canSwitchAnswerMode(currentQ) && (
              <AnswerModeButton
                mode={switchMode}
                disabled={stageDisabled}
                onClick={() => {
                  setInput('')
                  setAnswerModeOverride({ idx, mode: switchMode })
                }}
              />
            )}
          />

          {(stashToast || (shortfall && idx === 0)) && (
            <div role="status" className="absolute top-16 z-40 rounded-xl bg-[#233849] px-4 py-2 text-sm text-green-200">
              {stashToast ?? `去重后，本轮共 ${planned} 题`}
            </div>
          )}

          <CalcQuestionStage
            padKey={padKey}
            question={questionForStage}
            disabled={stageDisabled}
            immersive={settings.immersiveMode}
            carryAssistEnabled={settings.carryAssistEnabled}
            autoSubmitOnMatch={settings.autoSubmitOnMatch}
            className=""
            input={input}
            onInputChange={handleNumberPadInputChange}
            onNumberSubmit={handleSubmit}
            onFractionSubmit={handleFractionSubmit}
            onRemainderSubmit={handleRemainderSubmit}
            onVerticalSubmit={handleVerticalSubmit}
            attempt={attemptsForCurrent}
          />
        </main>
      </DarkScope>

      {done &&
        finalStats &&
        (finishError ? (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-6">
            <div className="shadow-sticker-lg w-full max-w-sm rounded-3xl border border-amber-300/30 bg-slate-900 p-6 text-center">
              <h2 className="text-xl font-black text-amber-200">保存未完成</h2>
              <p className="mt-3 text-sm leading-6 text-slate-300">{finishError}</p>
              <button
                type="button"
                onClick={() => void finishSession()}
                className="mt-5 min-h-11 w-full rounded-2xl bg-amber-300 px-4 py-3 font-black text-slate-950 transition hover:bg-amber-200"
              >
                重新保存
              </button>
            </div>
          </div>
        ) : !settlementSaved ? (
          <div role="status" className="fixed inset-0 z-50 grid place-items-center bg-slate-950 text-white">正在保存口算结果…</div>
        ) : drillParams ? (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-white">
            <PracticePetReward talent={maxStreak >= 10} subject="calc" amount={coinsTotal} />
            <DrillSummary
              {...(drillParams.type === 'coverage' || drillParams.type === 'rules'
                ? {
                    type: 'coverage' as const,
                    label: drillParams.type === 'rules' ? '特殊规则' : '补齐练习',
                    count: plannedCount,
                    onExit: () => router.push('/calc/report?tab=coverage'),
                  }
                : drillParams.type === 'weak-formulas'
                ? {
                    type: 'weak-formulas' as const,
                    problemStates: loadedStatesRef.current,
                    targetSignatures: drillTargetSignatures,
                    round: drillRound,
                    onContinue: () => {
                      resetRound()
                      const next = new URLSearchParams({
                        drill: 'weak-formulas',
                        round: String(drillRound + 1),
                      })
                      router.replace(`/calc/session?${next.toString()}`)
                    },
                    onExit: () => router.push('/calc/report'),
                  }
                : {
                    type: 'breakthrough' as const,
                    blockLabel: drillParams.blockId
                      ? (blockById(drillParams.blockId)?.label ?? '')
                      : '',
                    avgSec: btAvgSec,
                    accuracy: btAccuracy,
                    tierLabel: btTier ? TIER_LABEL[btTier] : null,
                    onRetry: () => {
                      if (drillParams.blockId) {
                        resetRound()
                        setSessionKey((k) => k + 1)
                        router.replace(
                          `/calc/session?drill=breakthrough&blockId=${drillParams.blockId}`,
                        )
                      }
                    },
                    onExit: () => router.push('/calc/report'),
                  })}
            />
          </div>
        ) : (
          <SessionSummary
            onReturnToTask={onReturnToTask}
            correctCount={finalStats.correct}
            retryCount={finalStats.retry}
            wrongCount={finalStats.wrong}
            total={finalStats.total}
            coinsEarned={coinsTotal}
            timeSpentSec={finalStats.timeSec}
            avgMs={finalStats.avgMs}
            prevAvgMs={finalStats.prevAvgMs}
            maxStreak={maxStreak}
            challengeCorrect={finalStats.challenge}
            bySource={finalStats.bySource}
            newWeak={finalStats.newWeak}
            nextFocus={finalStats.nextFocus}
            levelUpTo={null}
            levelDownTo={null}
            reviewMilestone={null}
            nextSessionAssault={false}
            onAgain={() => {
              resetRound()
              setSessionKey((k) => k + 1)
            }}
          />
        ))}
    </>
  )
}
