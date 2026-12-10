'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Link from 'next/link'
import { useAuth } from '@rosie/core'
import { mathPlanAssignment, useMathWeeklyPlan } from '@rosie/math-kit/hooks/useMathWeeklyPlan'
import { useProblemMastery } from '@rosie/math-kit/hooks/useProblemMastery'
import { useMathPracticeStats } from '@rosie/math-kit/hooks/useMathPracticeStats'
import {
  getMathReviewProblemsForDay,
  makeProblem,
  planEndDate,
  buildProblemIdMap,
  collectOverduePlanProblems,
  addPlanDays,
  isPlanProblemDone,
  planAssignmentId,
} from '@rosie/math-kit/utils/math-helpers'
import { useMathRotatingReview } from '@rosie/math-kit/hooks/useMathRotatingReview'
import { useMathWeeklyLessonReview } from '@rosie/math-kit/hooks/useMathWeeklyLessonReview'
import { useMathWrong } from '@rosie/math-kit/hooks/useMathWrong'
import { Button } from '@rosie/ui/themes'
import ProblemMasteryPanel from './ProblemMasteryPanel'
import { todayStr, localDateStr } from '@rosie/core'
import { compareLessonIds } from '@rosie/math-kit/utils/lesson-registry'
import type { MathPlanProblem, ProblemSet } from '@rosie/core'
import { useStartPracticeQueue } from '@rosie/math-kit/components/shared/practice-queue/useStartPracticeQueue'
import { usePracticeQueue } from '@rosie/math/components/shared/practice-queue/PracticeQueueContext'
import { useViewableDraftIds } from '@rosie/math-kit/hooks/useViewableDraftIds'
import {
  mathPlanProblemsToQueueItems,
  rehydratePracticeQueueItems,
} from '@rosie/math/utils/practice-queue-from-plan'
import {
  clearMathPendingEverywhere,
  readMathPracticeSnapshot,
  resolveMathPracticeSnapshot,
} from '@rosie/math-kit/utils/practice-queue-snapshot'
import {
  canAutoEnterMathPlanPractice,
  isResumablePlanPracticeSnapshot,
  mathPlanPracticeReturnHref,
  MATH_PLAN_PRACTICE_HREF,
} from '@rosie/math/utils/math-plan-practice-entry'
import {
  MATH_PLAN_LESSONS,
  mathPlanDisplayName,
  fmtDate,
  fmtPlanRange,
  dayLabel,
  CollapsibleSection,
  EmptyDay,
  ProblemCard,
  WeeklyLessonSection,
  OptionalSection,
} from './math-weekly-plan-shared'
import MathPlanMap, { type MapMode } from './MathPlanMap'

const OVERDUE_PAGE_SIZE = 5

function calendarDayDiff(from: string, to: string): number {
  return Math.max(
    0,
    Math.round((Date.parse(`${to}T00:00:00`) - Date.parse(`${from}T00:00:00`)) / 86400000),
  )
}

// ── Main Component ────────────────────────────────────────────────────────────
interface Props {
  problemSets: Record<string, ProblemSet>
  /** Practice route (`/math/ny/plan/practice`): jump into today's first unfinished problem. */
  autoStart?: boolean
}

export default function MathWeeklyPlanSession({ problemSets, autoStart = false }: Props) {
  const { user } = useAuth()
  const {
    weeklyPlan: activeWeeklyPlan,
    activePlans,
    allPlans,
    allPriorKeys,
    priorProblemMap,
    addDoneKey,
    postponeAllOverdue,
    isLoading, error: loadError,
  } = useMathWeeklyPlan(user)
  const { masteryMap, recordProblemResult } = useProblemMastery(user)
  const { practiceCount, correctCount, lastCorrectAt } = useMathPracticeStats(user)
  const { wrongIds } = useMathWrong(user)
  const startPractice = useStartPracticeQueue()
  const { resume, isActive: practiceActive } = usePracticeQueue()

  const today = todayStr()
  const [selectedPlanId, setSelectedPlanId] = useState<string>()
  const weeklyPlan =
    activePlans.find((p) => p.id === selectedPlanId) ??
    activeWeeklyPlan ??
    allPlans.find((plan) => collectOverduePlanProblems(plan, today).length > 0) ??
    null
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [mapMode, setMapMode] = useState<MapMode>('week')
  const autoStartDoneRef = useRef(false)
  /** Resume lookup finished (success, empty, or skipped). Auto-start must wait on this. */
  const [resumeChecked, setResumeChecked] = useState(false)
  const [overduePage, setOverduePage] = useState(0)
  const [isPostponing, setIsPostponing] = useState(false)

  // Auto-select date when plan loads (during-render).
  const [autoSelectKey, setAutoSelectKey] = useState('')
  const newSelectKey = `${isLoading}|${weeklyPlan?.id ?? ''}|${today}`
  if (autoSelectKey !== newSelectKey) {
    setAutoSelectKey(newSelectKey)
    if (!isLoading && weeklyPlan) {
      const todayDay = weeklyPlan.days.find((d) => d.date === today)
      setSelectedDate(todayDay ? today : (weeklyPlan.days[0]?.date ?? null))
    }
  }

  // Derived: review keys per day
  const reviewKeys = useMemo(() => {
    if (!weeklyPlan || weeklyPlan.randomMode) return {} as Record<string, string[]>
    const currentWeekKeys = weeklyPlan.days.flatMap((d) =>
      [...d.problems, ...d.optionalProblems].map((p) => p.key),
    )
    const allCandidateKeys = [...allPriorKeys, ...currentWeekKeys]
    const rv: Record<string, string[]> = {}
    for (const day of weeklyPlan.days) {
      const thisDayKeys = new Set([
        ...day.problems.map((p) => p.key),
        ...day.optionalProblems.map((p) => p.key),
      ])
      rv[day.date] = getMathReviewProblemsForDay(
        day.date,
        allCandidateKeys,
        masteryMap,
        thisDayKeys,
      )
    }
    return rv
  }, [weeklyPlan, allPriorKeys, masteryMap])

  // Derived: all-done celebration flag
  const justCompleted = useMemo(() => {
    if (!weeklyPlan || !selectedDate) return false
    const todayPlan = weeklyPlan.days.find((d) => d.date === selectedDate)
    if (!todayPlan || todayPlan.problems.length === 0) return false
    const prog = weeklyPlan.progress[selectedDate] ?? { doneKeys: [] }
    return todayPlan.problems.every((p) => isPlanProblemDone(p, selectedDate, prog.doneKeys))
  }, [weeklyPlan, selectedDate])

  const reconciling = useRef(new Set<string>())

  // Reconcile plan progress with actual solve data from Supabase.
  // Only a correct attempt made ON the assignment's own date may auto-complete
  // it — earlier practice (even within this plan period) must not mark a later
  // day's assignment done, or today's progress shows phantom completions.
  useEffect(() => {
    if (!weeklyPlan || weeklyPlan.randomMode || isLoading) return
    for (const day of weeklyPlan.days) {
      const doneSet = new Set((weeklyPlan.progress[day.date] ?? { doneKeys: [] }).doneKeys)
      for (const prob of [...day.problems, ...day.optionalProblems]) {
        // New plans persist assignmentId while legacy plans persisted problem.key.
        // Checking only problem.key makes an already-completed assignment reconcile
        // again after every store patch, causing an unbounded render/write loop.
        if (
          (correctCount[prob.problemId] ?? 0) > 0 &&
          !isPlanProblemDone(prob, day.date, doneSet)
        ) {
          // Skip: reconcile only when the correct attempt happened on this day.
          const correctAt = lastCorrectAt[prob.problemId]
          if (!correctAt || localDateStr(new Date(correctAt)) !== day.date) continue
          if (prob.isDeferred || allPlans.some((other) => other.id !== weeklyPlan.id &&
            other.days.find((d) => d.date === day.date)?.problems.some((p) => p.problemId === prob.problemId))) continue
          const assignment = planAssignmentId(prob, day.date)
          const identity = `${weeklyPlan.id}::${assignment}`
          if (reconciling.current.has(identity)) continue
          reconciling.current.add(identity)
          void addDoneKey(weeklyPlan.id ?? weeklyPlan.weekStart, day.date, assignment)
            .then(() => recordProblemResult(prob.key, true))
            .catch(() => undefined)
            .finally(() => reconciling.current.delete(identity))
        }
      }
    }
  }, [weeklyPlan, allPlans, correctCount, lastCorrectAt, isLoading, addDoneKey, recordProblemResult])

  // Session pool for celebration "继续练习". Ref so the checker always reads
  // the latest correctCount (rebuilt every render below).
  const remainingPoolRef = useRef<{
    pool: MathPlanProblem[]
    title: string
    preserveOrder: boolean
  } | null>(null)
  const remainingCheckerRef = useRef<(() => { count: number; onStart: () => void } | null) | null>(
    null,
  )

  const beginPractice = useCallback(
    (
      pool: MathPlanProblem[],
      initialProblemId: string,
      title = '每日一练',
      preserveOrder = true,
      checkRemaining?: boolean,
    ): boolean => {
      const items = mathPlanProblemsToQueueItems(
        pool,
        problemSets,
        mathPlanAssignment,
        practiceCount,
      )
      if (items.length === 0 || !user) return false
      if (checkRemaining) {
        remainingPoolRef.current = { pool, title, preserveOrder }
      }
      startPractice({
        pool: items,
        source: 'plan',
        title,
        initialProblemId,
        preserveOrder,
        checkRemaining: checkRemaining ? () => remainingCheckerRef.current?.() ?? null : undefined,
        returnHref: mathPlanPracticeReturnHref(),
      })
      return true
    },
    [problemSets, startPractice, user, practiceCount],
  )

  // Resume / auto-start only on `/math/ny/plan/practice` (autoStart).
  // Hub `/math/ny/plan` must stay on the overview — mid-exit returnHref lands here,
  // and resuming would immediately drop the child back into practice.
  const userId = user?.id
  useEffect(() => {
    if (!canAutoEnterMathPlanPractice(autoStart) || new URLSearchParams(location.search).has('assignment')) {
      setResumeChecked(true)
      return
    }
    if (practiceActive) {
      setResumeChecked(true)
      return
    }
    if (isLoading || resumeChecked || !weeklyPlan) return

    let cancelled = false

    const todayProblemIds = activePlans.flatMap(
      (plan) => plan.days.find((d) => d.date === today)?.problems.map((p) => p.problemId) ?? [],
    )

    const tryResume = (pending: NonNullable<ReturnType<typeof readMathPracticeSnapshot>>) => {
      const validAssignments = pending.items.every(({ planAssignment: ref }) => !ref ||
        activePlans.some((plan) => (plan.id === ref.planStart || plan.legacyStart === ref.planStart) &&
          ref.date === today && plan.days.find((d) => d.date === today)?.problems.some((p) => p.assignmentId === ref.assignmentId)))
      if (!validAssignments || !isResumablePlanPracticeSnapshot(pending, todayProblemIds, today)) {
        void clearMathPendingEverywhere(userId, 'plan')
        return false
      }
      const items = rehydratePracticeQueueItems(pending.items, problemSets, practiceCount)
      if (items.length === 0) {
        void clearMathPendingEverywhere(userId, 'plan')
        return false
      }
      if (!userId) return false

      // Resume is always today's plan session — pin the checker pool to today
      // (not selectedDate). Fresh correctCount comes from the every-render rebuild.
      const problems = activePlans.flatMap((p) => p.days.find((d) => d.date === today)?.problems ?? [])
      if (problems.length) {
        remainingPoolRef.current = {
          pool: problems,
          title: pending.title || '每日一练',
          preserveOrder: true,
        }
      }

      resume({
        items,
        currentIndex: Math.min(pending.currentIndex, items.length - 1),
        sessionCorrect: pending.sessionCorrect,
        phase: pending.phase,
        source: 'plan',
        returnHref: mathPlanPracticeReturnHref(),
        title: pending.title || '每日一练',
        immersive: pending.immersive,
        checkRemaining: () => remainingCheckerRef.current?.() ?? null,
      })
      return true
    }

    const local = readMathPracticeSnapshot('plan')

    if (!userId) {
      // The portal needs auth. Wait for it if there's something to resume.
      if (local && isResumablePlanPracticeSnapshot(local, todayProblemIds, today)) return
      setResumeChecked(true)
      return
    }

    let timer: number | undefined

    void (async () => {
      // Always go through resolve so pickBestPending can prefer a newer revision
      // from another device; the sync local read is only the timeout fallback.
      const pending = await Promise.race([
        resolveMathPracticeSnapshot(userId, 'plan'),
        new Promise<null>((resolve) => {
          timer = window.setTimeout(() => resolve(null), 2000)
        }),
      ])
      if (timer !== undefined) window.clearTimeout(timer)
      if (cancelled) return
      const winner = pending ?? local
      // Scope `queue:plan` only — and only if it is still today's required set.
      if (winner) tryResume(winner)
      setResumeChecked(true)
    })()

    return () => {
      cancelled = true
      if (timer !== undefined) window.clearTimeout(timer)
    }
  }, [
    autoStart,
    practiceActive,
    isLoading,
    resumeChecked,
    userId,
    problemSets,
    practiceCount,
    resume,
    weeklyPlan,
    activePlans,
    today,
  ])

  // Practice route: jump straight into today's first unfinished required problem.
  useEffect(() => {
    if (
      !canAutoEnterMathPlanPractice(autoStart) ||
      autoStartDoneRef.current ||
      !resumeChecked ||
      isLoading ||
      !weeklyPlan
    ) {
      return
    }
    if (practiceActive) {
      autoStartDoneRef.current = true
      return
    }
    // start() / resume() no-op without auth — retry when user is ready.
    if (!user) return

    // 「执行计划」always means today's required queue, not the calendar selection.
    const todayProblems = activePlans.flatMap(
      (plan) => plan.days.find((d) => d.date === today)?.problems ?? [],
    )
    if (todayProblems.length === 0) {
      autoStartDoneRef.current = true
      return
    }
    const undone = todayProblems.filter((problem) => {
      for (const plan of activePlans) {
        const day = plan.days.find((candidate) => candidate.date === today)
        if (day?.problems.includes(problem)) {
          return !isPlanProblemDone(problem, today, plan.progress[today]?.doneKeys ?? [])
        }
      }
      return true
    })
    const params = new URLSearchParams(location.search)
    if (params.has('assignment')) {
      const plan = activePlans.find((p) => p.id === params.get('plan'))
      const target = plan?.days.find((d) => d.date === today)?.problems.find((p) => p.assignmentId === params.get('assignment'))
      if (target) beginPractice([target], target.problemId)
      autoStartDoneRef.current = true
      return
    }
    const firstUndone = undone[0]
    // All required problems done — stay on the plan page; do not re-enter practice.
    if (!firstUndone) {
      autoStartDoneRef.current = true
      return
    }

    const started = beginPractice(undone, firstUndone.problemId, '今日计划', true, true)
    if (!started) return
    autoStartDoneRef.current = true
  }, [
    autoStart,
    resumeChecked,
    isLoading,
    weeklyPlan,
    activePlans,
    today,
    beginPractice,
    practiceActive,
    user,
  ])

  const allPlanProblems: MathPlanProblem[] = useMemo(() => {
    const cur = weeklyPlan
      ? weeklyPlan.days.flatMap((d) => [...d.problems, ...d.optionalProblems])
      : []
    const prior = Object.values(priorProblemMap)
    const seen = new Set<string>()
    return [...cur, ...prior].filter((p) => {
      if (seen.has(p.key)) return false
      seen.add(p.key)
      return true
    })
  }, [weeklyPlan, priorProblemMap])

  // Combined map for review item lookup: prior weeks + current week
  const allProblemMap = useMemo(() => {
    const map: Record<string, MathPlanProblem> = { ...priorProblemMap }
    if (weeklyPlan) {
      for (const day of weeklyPlan.days) {
        for (const p of [...day.problems, ...day.optionalProblems]) {
          map[p.key] = p
        }
      }
    }
    return map
  }, [weeklyPlan, priorProblemMap])

  const activePlanLessonIds = useMemo(
    () => (weeklyPlan ? (weeklyPlan.lessonIds ?? [weeklyPlan.lessonId]) : []),
    [weeklyPlan],
  )

  const problemIdMap = useMemo(
    () => buildProblemIdMap(problemSets, activePlanLessonIds),
    [problemSets, activePlanLessonIds],
  )

  /** Wrong problems in plan scope, excluding same-day 必做题 to avoid duplicate cards. */
  const wrongByDay = useMemo(() => {
    if (!weeklyPlan) return {} as Record<string, MathPlanProblem[]>
    const result: Record<string, MathPlanProblem[]> = {}
    for (const day of weeklyPlan.days) {
      const requiredIds = new Set(day.problems.map((p) => p.problemId))
      result[day.date] = [...wrongIds]
        .map((id) => problemIdMap.get(id))
        .filter((p): p is MathPlanProblem => p != null && !requiredIds.has(p.problemId))
        .sort((a, b) => {
          const lc = compareLessonIds(a.lessonId, b.lessonId)
          if (lc !== 0) return lc
          return a.key.localeCompare(b.key)
        })
    }
    return result
  }, [weeklyPlan, wrongIds, problemIdMap])

  // All prior lesson problems (lessonId < current), skipping lessons with no problems (e.g. pure animation)
  const priorLessonProbs = useMemo(() => {
    if (!weeklyPlan) return {} as Record<string, MathPlanProblem[]>
    const result: Record<string, MathPlanProblem[]> = {}
    for (const [id, ps] of Object.entries(problemSets)) {
      if (compareLessonIds(id, weeklyPlan.lessonId) >= 0) continue
      const probs = [
        ...ps.lesson.map((p, i) => makeProblem(id, 'lesson', p, i + 1)),
        ...ps.homework.map((p, i) => makeProblem(id, 'homework', p, i + 1)),
        ...ps.pretest.map((p, i) => makeProblem(id, 'pretest', p, i + 1)),
      ]
      if (probs.length > 0) result[id] = probs
    }
    return result
  }, [problemSets, weeklyPlan])

  const dailyRequiredCounts = useMemo(() => {
    if (!weeklyPlan) return {} as Record<string, number>
    return Object.fromEntries(weeklyPlan.days.map((d) => [d.date, d.problems.length]))
  }, [weeklyPlan])

  // Legacy review state belongs to one regular plan per account.
  const reviewPlan = activePlans.find((p) => !p.randomMode) ?? (weeklyPlan?.randomMode ? null : weeklyPlan)
  const showingReviewPlan = Boolean(reviewPlan && reviewPlan === weeklyPlan)
  const {
    reviewProblems: rotatingReviews,
    markReviewDone,
    isCompletedToday,
  } = useMathRotatingReview(
    reviewPlan ? user : null,
    reviewPlan?.lessonId ?? '',
    showingReviewPlan ? selectedDate : null,
    priorLessonProbs,
    masteryMap,
    dailyRequiredCounts,
    weeklyPlan?.problemsPerDay ?? 3,
  )

  // Detect rotating review completions
  useEffect(() => {
    if (!showingReviewPlan || weeklyPlan?.lessonId !== '1-36') return
    for (const prob of rotatingReviews) {
      if ((correctCount[prob.problemId] ?? 0) > 0 && !isCompletedToday(prob.key)) {
        markReviewDone(prob.key)
      }
    }
  }, [correctCount, rotatingReviews, showingReviewPlan, weeklyPlan?.lessonId, isCompletedToday, markReviewDone])

  const rotatingReviewKeys = useMemo(
    () => new Set(rotatingReviews.map((p) => p.key)),
    [rotatingReviews],
  )

  const {
    todayProblem: weeklyLessonProblem,
    todayLessonId: weeklyLessonId,
    reviewCounts: weeklyLessonReviewCounts,
    isDone: weeklyLessonIsDone,
    isSkipped: weeklyLessonIsSkipped,
    markDone: markWeeklyLessonDone,
    markSkipped: markWeeklyLessonSkipped,
  } = useMathWeeklyLessonReview(
    reviewPlan ? user : null,
    reviewPlan?.lessonId ?? '',
    showingReviewPlan ? selectedDate : null,
    priorLessonProbs,
    rotatingReviewKeys,
  )

  // Detect weekly lesson review completions
  useEffect(() => {
    if (!showingReviewPlan || !weeklyLessonProblem || weeklyLessonIsDone) return
    if ((correctCount[weeklyLessonProblem.problemId] ?? 0) > 0) {
      markWeeklyLessonDone(weeklyLessonProblem.key)
    }
  }, [showingReviewPlan, correctCount, weeklyLessonProblem, weeklyLessonIsDone, markWeeklyLessonDone])

  // One batched draft-presence load for the selected day (avoids N per-card fetches).
  // Must stay above early returns (Rules of Hooks).
  const dayDraftProblemIds = useMemo(() => {
    if (!weeklyPlan || !selectedDate) return [] as string[]
    const day = weeklyPlan.days.find((d) => d.date === selectedDate)
    if (!day) return [] as string[]
    const ids: string[] = [
      ...day.problems.map((p) => p.problemId),
      ...day.optionalProblems.map((p) => p.problemId),
      ...(wrongByDay[selectedDate] ?? []).map((p) => p.problemId),
      ...rotatingReviews.map((p) => p.problemId),
    ]
    for (const key of reviewKeys[selectedDate] ?? []) {
      const found = allProblemMap[key]
      if (found) ids.push(found.problemId)
    }
    if (weeklyLessonProblem) ids.push(weeklyLessonProblem.problemId)
    return ids
  }, [
    weeklyPlan,
    selectedDate,
    wrongByDay,
    rotatingReviews,
    reviewKeys,
    allProblemMap,
    weeklyLessonProblem,
  ])

  const [draftRefreshKey, setDraftRefreshKey] = useState(0)
  const wasPracticeActive = useRef(false)
  useEffect(() => {
    if (wasPracticeActive.current && !practiceActive) {
      setDraftRefreshKey((k) => k + 1)
    }
    wasPracticeActive.current = practiceActive
  }, [practiceActive])

  const { draftProblemIds } = useViewableDraftIds(user, dayDraftProblemIds, draftRefreshKey)

  const overdueItems = useMemo(
    () =>
      allPlans
        .flatMap((plan) => collectOverduePlanProblems(plan, today))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [allPlans, today],
  )
  const overdueUndoneItems = overdueItems
  const overduePool = useMemo(
    () => overdueUndoneItems.map((item) => item.problem),
    [overdueUndoneItems],
  )

  // Reset overdue page when list shrinks
  const overdueTotalPages = Math.max(1, Math.ceil(overdueUndoneItems.length / OVERDUE_PAGE_SIZE))
  useEffect(() => {
    if (overduePage >= overdueTotalPages) setOverduePage(0)
  }, [overdueTotalPages, overduePage])
  const overduePageItems = useMemo(
    () =>
      overdueUndoneItems.slice(
        overduePage * OVERDUE_PAGE_SIZE,
        (overduePage + 1) * OVERDUE_PAGE_SIZE,
      ),
    [overdueUndoneItems, overduePage],
  )

  // Always-fresh checker: pool comes from beginPractice / resume; correctCount
  // from this render so celebration never sees a stale closure.
  useEffect(() => {
    remainingCheckerRef.current = () => {
      const cfg = remainingPoolRef.current
      if (!cfg || cfg.pool.length === 0) return null
      const remaining = cfg.pool.filter((problem) => {
        const ref = mathPlanAssignment(problem)
        if (!ref) return (correctCount[problem.problemId] ?? 0) === 0
        const plan = allPlans.find((p) => p.id === ref.planStart)
        const day = plan?.days.find((d) => d.date === ref.date)
        if (!day || !plan || plan.randomStatus === 'paused') return false
        return day.problems.some((p) => p.assignmentId === ref.assignmentId) &&
          !isPlanProblemDone(problem, ref.date, plan.progress[ref.date]?.doneKeys ?? [])
      })
      if (remaining.length === 0) return null
      return {
        count: remaining.length,
        onStart: () => {
          const first = remaining[0]
          if (first) {
            beginPractice(remaining, first.problemId, cfg.title, cfg.preserveOrder, true)
          }
        },
      }
    }
  }, [correctCount, beginPractice, allPlans])

  // ── Loading overlay ──────────────────────────────────────────────────────────
  if (isLoading) {
    return (
      <div
        className="fixed inset-0 z-40 flex flex-col items-center justify-center gap-4"
        style={{ background: 'rgba(255,248,240,0.75)' }}
      >
        <div className="animate-bounce-slow text-5xl">⭐</div>
        <div className="text-[14px] font-bold text-orange-400">正在加载中…</div>
      </div>
    )
  }

  if (loadError) return <p role="alert">无法读取数学计划，请刷新后重试。</p>

  // ── Empty-state View (no current-week plan) ─────────────────────────────────
  if (!weeklyPlan) {
    const today = todayStr()
    const inactivePlans = allPlans.filter((p) => !activePlans.includes(p))

    return (
      <>
        <div className="mx-auto w-full px-4 py-6 md:px-6">
          <div
            className="mb-5 rounded-2xl px-5 py-10 text-center"
            style={{
              background: 'rgba(255,248,240,0.65)',
              border: '2px dashed rgba(251,146,60,.35)',
            }}
          >
            <div className="mb-3 text-5xl">📅</div>
            <div className="mb-2 text-[16px] font-extrabold text-orange-800">
              {allPlans.length === 0 ? '当前还没有进行中的计划' : '今天没有进行中的计划'}
            </div>
            <div className="mb-5 text-[12px] text-gray-500">
              {allPlans.length === 0
                ? '请家长在管理后台创建数学计划，然后回来做题吧'
                : inactivePlans.length > 0
                  ? `共有 ${allPlans.length} 个计划，今天没有已启用的题单`
                  : '请家长在管理后台检查计划日期'}
            </div>
            <Link
              href="/setting/plans/math"
              className="inline-block rounded-xl px-6 py-3 text-[14px] font-extrabold text-white no-underline transition-all hover:scale-105"
              style={{
                background: '#f97316',
                boxShadow: '0 3px 0 rgba(249,115,22,.4)',
              }}
            >
              {allPlans.length === 0 ? '前往计划管理' : '查看 / 调整计划'}
            </Link>
          </div>

          {inactivePlans.length > 0 && (
            <div
              className="rounded-xl px-4 py-3"
              style={{ background: 'rgba(255,255,255,.8)', border: '1.5px solid rgba(0,0,0,.06)' }}
            >
              <div className="mb-2 text-[11px] font-extrabold tracking-wide text-gray-400 uppercase">
                已有计划
              </div>
              <ul className="space-y-2">
                {inactivePlans.map((plan) => {
                  const end = planEndDate(plan)
                  const notStarted = today < plan.weekStart
                  const expired = today > end
                  return (
                    <li
                      key={plan.id ?? plan.weekStart}
                      className="flex items-center justify-between gap-2 text-[12px] text-gray-600"
                    >
                      <span>
                        {plan.randomMode ? mathPlanDisplayName(plan) : fmtPlanRange(plan.weekStart, end)}
                        <span className="ml-1.5 text-[10px] font-bold text-gray-400">
                          {plan.randomMode ? (plan.randomStatus === 'completed' ? '已完成' : '待启用') : notStarted ? '未开始' : expired ? '已过期' : '—'}
                        </span>
                      </span>
                      <Link
                        href="/setting/plans/math"
                        className="shrink-0 text-[11px] font-bold text-orange-500 no-underline"
                      >
                        管理 →
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>

        {allPlanProblems.length > 0 && (
          <div className="mt-4">
            <ProblemMasteryPanel
              problems={allPlanProblems}
              masteryMap={masteryMap}
              problemSets={problemSets}
            />
          </div>
        )}
      </>
    )
  }

  // ── Week View ───────────────────────────────────────────────────────────────
  const planLessonIds = activePlanLessonIds
  const lessonInfo =
    MATH_PLAN_LESSONS.find((l) => l.id === weeklyPlan.lessonId) ?? MATH_PLAN_LESSONS[0]
  const headerTitle = mathPlanDisplayName(weeklyPlan)
  const headerEmoji = planLessonIds.length === 1 ? lessonInfo.emoji : '📚'
  const dayPlan = selectedDate ? weeklyPlan.days.find((d) => d.date === selectedDate) : null
  const dayProgress = weeklyPlan.progress[selectedDate ?? ''] ?? { doneKeys: [] }
  const doneKeys = new Set(dayProgress.doneKeys)

  const todayRequired = dayPlan?.problems ?? []
  const todayDone = todayRequired.filter((p) =>
    isPlanProblemDone(p, selectedDate ?? '', doneKeys),
  ).length
  const pct = todayRequired.length > 0 ? Math.round((todayDone / todayRequired.length) * 100) : 0

  return (
    <>
      <div className="mx-auto w-full px-4 py-6 md:px-6">
        {activePlans.length > 1 && <div className="mb-3 flex flex-wrap gap-2" aria-label="选择数学计划">
          {activePlans.map((plan) => <Button key={plan.id} variant={weeklyPlan.id === plan.id ? 'solid' : 'soft'}
            onClick={() => setSelectedPlanId(plan.id)}>{mathPlanDisplayName(plan)}</Button>)}
        </div>}
        {/* Week header — merged with today's progress */}
        <div
          className="mb-5 rounded-2xl px-5 py-4"
          style={{
            background: `${lessonInfo.bg}`,
            border: `2px solid ${lessonInfo.border}`,
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="shrink-0 text-3xl">{headerEmoji}</span>
              <div className="min-w-0">
                <div className="truncate text-[16px] font-extrabold text-gray-800">
                  {headerTitle}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-gray-500">
                  {weeklyPlan.randomMode ? (weeklyPlan.randomMode === 'rotation' ? '讲次轮换' : '每讲一题') : fmtPlanRange(weeklyPlan.weekStart, planEndDate(weeklyPlan))}
                  <span className="mx-1 text-gray-300">·</span>
                  每天约 {weeklyPlan.problemsPerDay} 题
                  {weeklyPlan.originalPlanEnd &&
                    planEndDate(weeklyPlan) > weeklyPlan.originalPlanEnd && (
                      <>
                        <span className="mx-1 text-gray-300">·</span>
                        <span className="font-bold text-violet-600">
                          已延期{' '}
                          {calendarDayDiff(weeklyPlan.originalPlanEnd, planEndDate(weeklyPlan))} 天
                        </span>
                      </>
                    )}
                </div>
              </div>
            </div>
            {!autoStart && activePlans.length > 0 && (
              <Link
                href={MATH_PLAN_PRACTICE_HREF}
                className="shrink-0 rounded-full px-3.5 py-1.5 text-[12px] font-extrabold text-white no-underline transition-all hover:scale-105 sm:px-4 sm:text-[13px]"
                style={{
                  background: '#ea580c',
                  boxShadow: '0 3px 0 rgba(234,88,12,.35)',
                }}
              >
                执行计划
              </Link>
            )}
          </div>
          {/* Inline progress — selected day with required problems (week map only) */}
          {dayPlan && todayRequired.length > 0 && mapMode === 'week' && (
            <div className="mt-3 border-t border-white/40 pt-3">
              {justCompleted ? (
                <div className="flex items-center justify-center gap-3 py-1">
                  <span className="animate-star-pop inline-block text-2xl">🎉</span>
                  <div>
                    <div className="text-[15px] font-extrabold text-green-600">
                      {selectedDate === today ? '今天全部完成啦！' : '这天全部完成啦！'}
                    </div>
                    <div className="text-[12px] font-medium text-green-500">
                      {weeklyPlan.randomStatus === 'completed' ? '整个随机计划都完成啦！' : selectedDate === today ? '你真棒！明天继续加油 ⭐' : '你真棒！继续加油 ⭐'}
                    </div>
                  </div>
                  <span
                    className="animate-star-pop inline-block text-2xl"
                    style={{ animationDelay: '.15s' }}
                  >
                    ⭐
                  </span>
                </div>
              ) : (
                <>
                  <div className="mb-1.5 flex items-center justify-between">
                    <div className="text-[12px] font-extrabold text-gray-500">
                      {selectedDate === today ? '今日进度' : '当日进度'}
                    </div>
                    <div
                      className="text-[13px] font-extrabold"
                      style={{ color: pct === 100 ? '#16a34a' : '#f97316' }}
                    >
                      {todayDone}/{todayRequired.length} 题
                    </div>
                  </div>
                  <div
                    className="relative h-4 w-full overflow-hidden rounded-full"
                    style={{ background: 'rgba(0,0,0,.06)' }}
                  >
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all duration-700"
                      style={{
                        width: `${pct}%`,
                        background: '#f97316',
                        boxShadow: pct > 0 ? '0 3px 0 rgba(249,115,22,.5)' : 'none',
                      }}
                    />
                    {/* Star runner */}
                    {pct > 5 && pct < 100 && (
                      <div
                        className="absolute top-1/2 -translate-y-1/2 text-[12px] transition-all duration-700"
                        style={{ left: `calc(${pct}% - 10px)` }}
                      >
                        ⭐
                      </div>
                    )}
                  </div>
                  {pct > 0 && pct < 100 && (
                    <div className="mt-1.5 text-[11px] font-medium text-orange-400">
                      再做 {todayRequired.length - todayDone} 题就完成啦！
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Plan map: week (Mon–Sun) / month calendar */}
        <MathPlanMap
          plan={weeklyPlan}
          problemSets={problemSets}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          today={today}
          mode={mapMode}
          onModeChange={setMapMode}
          onPracticeProblem={weeklyPlan.randomMode && selectedDate !== today ? undefined : (prob, dayProblems) => {
            beginPractice(dayProblems, prob.problemId, '每日一练', true, true)
          }}
          headerExtra={
            selectedDate !== today && weeklyPlan.days.some((d) => d.date === today) ? (
              <Button
                type="button"
                onClick={() => setSelectedDate(today)}
                variant="soft"
                color="orange"
                size="1"
                radius="full"
              >
                📍 跳到今天
              </Button>
            ) : undefined
          }
        />

        {/* Plan-scoped overdue make-up — independent of selected day / calendar mode */}
        {overdueUndoneItems.length > 0 && (
          <div className="mb-5">
            <CollapsibleSection
              icon="⏰"
              label="待补做"
              count={overdueUndoneItems.length}
              accent="#ef4444"
              defaultExpanded={false}
              headerRight={
                <div className="grid w-40 grid-cols-2 gap-1.5 sm:w-44">
                  <Button
                    type="button"
                    onClick={() => {
                      const first = overduePool[0]
                      if (first) beginPractice(overduePool, first.problemId, '待补做', true, true)
                    }}
                    variant="solid"
                    color="red"
                    size="1"
                    radius="full"
                    className="min-w-0"
                  >
                    一键补做
                  </Button>
                  <Button
                    type="button"
                    disabled={isPostponing}
                    loading={isPostponing}
                    onClick={async () => {
                      const dates = new Set(
                        overdueUndoneItems.map((item) => `${item.planStart}::${item.date}`),
                      )
                      const preview = allPlans.flatMap((plan) => {
                        const batchDates = new Set(
                          overdueUndoneItems
                            .filter((item) => item.planStart === (plan.id ?? plan.weekStart))
                            .map((item) => item.date),
                        )
                        if (batchDates.size === 0) return []
                        const currentEnd = planEndDate(plan)
                        const start = addPlanDays(currentEnd < today ? today : currentEnd, 1)
                        const nextEnd = addPlanDays(start, batchDates.size - 1)
                        const originalEnd = plan.originalPlanEnd ?? currentEnd
                        return [
                          `${mathPlanDisplayName(plan)}：延期至 ${fmtDate(nextEnd)}（累计 ${calendarDayDiff(originalEnd, nextEnd)} 天）`,
                        ]
                      })
                      if (
                        !window.confirm(
                          `将 ${overdueUndoneItems.length} 道欠题按 ${dates.size} 个任务日追加到各计划末尾，现有题单不会重排。\n\n${preview.join('\n')}\n\n确认延期吗？`,
                        )
                      )
                        return
                      setIsPostponing(true)
                      try {
                        await postponeAllOverdue()
                      } finally {
                        setIsPostponing(false)
                      }
                    }}
                    variant="solid"
                    color="violet"
                    size="1"
                    radius="full"
                    className="min-w-0"
                  >
                    {isPostponing ? '延期中' : '一键延期'}
                  </Button>
                </div>
              }
            >
              <p className="mb-2.5 px-1 text-[12px] font-medium text-gray-500">
                过去日期尚未完成的必做题；做完后进度仍记回原来的那天。
              </p>
              <div className="space-y-2.5">
                {overduePageItems.map(({ planStart, date, problem }) => (
                  <ProblemCard
                    key={`${planStart}::${date}::${problem.key}`}
                    prob={problem}
                    done={false}
                    isWrong={wrongIds.has(problem.problemId)}
                    overdueDate={date}
                    problemSets={problemSets}
                    hasDraft={draftProblemIds.has(problem.problemId)}
                    onPractice={() =>
                      beginPractice(overduePool, problem.problemId, '待补做', true, true)
                    }
                  />
                ))}
              </div>
              {overdueTotalPages > 1 && (
                <div className="flex items-center justify-center gap-3 pt-1">
                  <Button
                    type="button"
                    disabled={overduePage === 0}
                    onClick={() => setOverduePage((p) => Math.max(0, p - 1))}
                    variant="soft"
                    color="red"
                    size="1"
                    radius="full"
                  >
                    ← 上一页
                  </Button>
                  <span className="text-[12px] font-bold text-gray-400">
                    {overduePage + 1} / {overdueTotalPages}
                  </span>
                  <Button
                    type="button"
                    disabled={overduePage >= overdueTotalPages - 1}
                    onClick={() => setOverduePage((p) => Math.min(overdueTotalPages - 1, p + 1))}
                    variant="soft"
                    color="red"
                    size="1"
                    radius="full"
                  >
                    下一页 →
                  </Button>
                </div>
              )}
            </CollapsibleSection>
          </div>
        )}

        {/* Day detail — 必做题 list shared by week & month */}
        {dayPlan && (
          <div className="space-y-5">
            {/* Day section header */}
            <div className="flex items-center gap-2.5">
              <span className="text-[12px] font-extrabold tracking-widest text-gray-400 uppercase">
                {dayLabel(selectedDate!)} · {fmtDate(selectedDate!)}
              </span>
              <div className="h-px flex-1 bg-black/6" />
            </div>

            {/* Required problems */}
            <CollapsibleSection icon="🎯" label="必做题" count={dayPlan.problems.length}>
              {dayPlan.problems.length > 0 ? (
                <div className="space-y-2.5">
                  {dayPlan.problems.map((prob) => (
                    <ProblemCard
                      key={planAssignmentId(prob, selectedDate!)}
                      prob={prob}
                      done={isPlanProblemDone(prob, selectedDate!, doneKeys)}
                      isWrong={wrongIds.has(prob.problemId)}
                      deferredSource={(weeklyPlan.deferredBatches ?? []).some((batch) =>
                        batch.sourceAssignmentIds.includes(planAssignmentId(prob, selectedDate!)),
                      )}
                      overdueDate={
                        selectedDate &&
                        !weeklyPlan.randomMode && selectedDate < today &&
                        !isPlanProblemDone(prob, selectedDate, doneKeys)
                          ? selectedDate
                          : undefined
                      }
                      problemSets={problemSets}
                      hasDraft={draftProblemIds.has(prob.problemId)}
                      onPractice={
                        (weeklyPlan.randomMode && selectedDate !== today) ||
                        isPlanProblemDone(prob, selectedDate!, doneKeys) ||
                        (weeklyPlan.deferredBatches ?? []).some((batch) =>
                          batch.sourceAssignmentIds.includes(planAssignmentId(prob, selectedDate!)),
                        )
                          ? undefined
                          : () =>
                              beginPractice(
                                dayPlan.problems,
                                prob.problemId,
                                '每日一练',
                                true,
                                true,
                              )
                      }
                    />
                  ))}
                </div>
              ) : (
                <EmptyDay />
              )}
            </CollapsibleSection>

            {/* Wrong-answer reinforcement */}
            {(() => {
              if (weeklyPlan.randomMode) return null
              const extraWrong = wrongByDay[selectedDate!] ?? []
              const wrongInRequired = dayPlan.problems.filter((p) =>
                wrongIds.has(p.problemId),
              ).length
              if (extraWrong.length === 0 && wrongInRequired === 0) return null
              return (
                <CollapsibleSection
                  icon="📕"
                  label="错题巩固"
                  count={extraWrong.length + wrongInRequired}
                  accent="#ef4444"
                >
                  {extraWrong.length > 0 ? (
                    <div className="space-y-2.5">
                      {extraWrong.map((prob) => (
                        <ProblemCard
                          key={prob.key}
                          prob={prob}
                          done={!wrongIds.has(prob.problemId)}
                          isWrong
                          problemSets={problemSets}
                          hasDraft={draftProblemIds.has(prob.problemId)}
                          onPractice={
                            wrongIds.has(prob.problemId)
                              ? () => beginPractice(extraWrong, prob.problemId, '错题巩固')
                              : undefined
                          }
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="px-1 text-[12px] leading-relaxed font-medium text-gray-500">
                      今日 {wrongInRequired} 道错题已在必做题中，请优先完成标注「错题」的题目。
                    </p>
                  )}
                </CollapsibleSection>
              )
            })()}

            {/* Review problems */}
            {showingReviewPlan && weeklyPlan?.lessonId === '1-36'
              ? rotatingReviews.length > 0 && (
                  <CollapsibleSection
                    icon="🔄"
                    label="知识点复习"
                    count={rotatingReviews.length}
                    accent="#f59e0b"
                  >
                    <div className="space-y-2.5">
                      {rotatingReviews.map((prob) => (
                        <ProblemCard
                          key={prob.key}
                          prob={prob}
                          done={isCompletedToday(prob.key)}
                          isReview
                          problemSets={problemSets}
                          hasDraft={draftProblemIds.has(prob.problemId)}
                          onPractice={
                            isCompletedToday(prob.key)
                              ? undefined
                              : () => beginPractice(rotatingReviews, prob.problemId, '知识点复习')
                          }
                        />
                      ))}
                    </div>
                  </CollapsibleSection>
                )
              : (reviewKeys[selectedDate!]?.length ?? 0) > 0 && (
                  <CollapsibleSection
                    icon="🔄"
                    label="旧讲复习"
                    count={reviewKeys[selectedDate!].length}
                    accent="#f59e0b"
                  >
                    <div className="space-y-2.5">
                      {reviewKeys[selectedDate!].map((key) => {
                        const found = allProblemMap[key]
                        if (!found) return null
                        const reviewPool = reviewKeys[selectedDate!]
                          .map((k) => allProblemMap[k])
                          .filter((p): p is MathPlanProblem => p != null)
                        return (
                          <ProblemCard
                            key={key}
                            prob={found}
                            done={doneKeys.has(key)}
                            isReview
                            problemSets={problemSets}
                            hasDraft={draftProblemIds.has(found.problemId)}
                            onPractice={
                              doneKeys.has(key)
                                ? undefined
                                : () => beginPractice(reviewPool, found.problemId, '旧讲复习')
                            }
                          />
                        )
                      })}
                    </div>
                  </CollapsibleSection>
                )}

            {/* Weekly lesson review */}
            {showingReviewPlan && weeklyLessonProblem && !weeklyLessonIsSkipped && (
              <WeeklyLessonSection
                problem={weeklyLessonProblem}
                lessonId={weeklyLessonId!}
                reviewCount={weeklyLessonReviewCounts[weeklyLessonProblem.key] ?? 0}
                coveredCount={
                  (priorLessonProbs[weeklyLessonId!] ?? []).filter(
                    (p) => (weeklyLessonReviewCounts[p.key] ?? 0) > 0,
                  ).length
                }
                totalCount={(priorLessonProbs[weeklyLessonId!] ?? []).length}
                isDone={weeklyLessonIsDone}
                onSkip={markWeeklyLessonSkipped}
                problemSets={problemSets}
                hasDraft={draftProblemIds.has(weeklyLessonProblem.problemId)}
                onPractice={
                  weeklyLessonIsDone
                    ? undefined
                    : () =>
                        beginPractice(
                          [weeklyLessonProblem],
                          weeklyLessonProblem.problemId,
                          '本周旧讲',
                        )
                }
              />
            )}

            {/* Optional problems */}
            {dayPlan.optionalProblems.length > 0 && (
              <OptionalSection
                problems={dayPlan.optionalProblems}
                doneKeys={doneKeys}
                date={selectedDate!}
                problemSets={problemSets}
                draftProblemIds={draftProblemIds}
                onPractice={(prob) =>
                  beginPractice(dayPlan.optionalProblems, prob.problemId, '选做题')
                }
              />
            )}
          </div>
        )}

        {/* Mastery panel — same width as plan content above */}
        {allPlanProblems.length > 0 && (
          <div className="mt-6">
            <ProblemMasteryPanel
              problems={allPlanProblems}
              masteryMap={masteryMap}
              problemSets={problemSets}
            />
          </div>
        )}
      </div>
    </>
  )
}
