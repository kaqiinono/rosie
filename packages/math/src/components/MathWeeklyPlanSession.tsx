'use client'

import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useAuth } from '@rosie/core'
import { mathPlanAssignment, useMathWeeklyPlan } from '@rosie/math-kit/hooks/useMathWeeklyPlan'
import { useProblemMastery } from '@rosie/math-kit/hooks/useProblemMastery'
import { useMathPracticeStats } from '@rosie/math-kit/hooks/useMathPracticeStats'
import {
  getMathReviewProblemsForDay,
  mathAssignmentsForDate,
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
import { BookOpen, LearningIcon, LoadingOverlay, Play, RotateCw, StickerCard, Target, Timer } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { mathLandingArt } from './mathLandingArt'
import ProblemMasteryPanel from './ProblemMasteryPanel'
import { todayStr, businessDate } from '@rosie/core'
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
          if (!correctAt || businessDate(new Date(correctAt)) !== day.date) continue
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

    const local = readMathPracticeSnapshot(userId, 'plan')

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

  if (isLoading) return <LoadingOverlay visible placement="content" appearance="quiet" />

  if (loadError) {
    return (
      <StickerCard tone="danger" role="alert" className="text-center">
        <p className="font-bold text-red-800">无法读取数学计划，请刷新后重试。</p>
      </StickerCard>
    )
  }

  if (!weeklyPlan) {
    const inactivePlans = allPlans.filter((plan) => !activePlans.includes(plan))
    return (
      <div className="space-y-5">
        <StickerCard as="section" tone="sky" className="flex flex-col items-center gap-4 py-8">
          <Image src={mathLandingArt.plan} alt="" width={92} height={92} unoptimized />
          <div className="space-y-1.5 text-center">
            <h2 className="text-xl font-bold text-indigo-950">
              {allPlans.length === 0 ? '还没有数学计划' : '今天没有进行中的计划'}
            </h2>
            <p className="text-text-secondary text-sm">
              {allPlans.length === 0 ? '和家长一起安排每天的练习吧。' : '可以查看已有计划，或调整练习日期。'}
            </p>
          </div>
          <Button asChild size="4" color="indigo">
            <Link href="/setting/plans/math">管理数学计划</Link>
          </Button>
        </StickerCard>

        {inactivePlans.length > 0 && (
          <StickerCard as="section">
            <h2 className="text-text-primary mb-2 text-lg font-bold">已有计划</h2>
            <ul className="divide-kid-line divide-y">
              {inactivePlans.map((plan) => {
                const end = planEndDate(plan)
                const status = plan.randomMode
                  ? plan.randomStatus === 'completed' ? '已完成' : '待启用'
                  : today < plan.weekStart ? '未开始' : today > end ? '已过期' : '未启用'
                return (
                  <li key={plan.id ?? plan.weekStart} className="flex items-center gap-3 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-text-primary font-bold wrap-anywhere">{mathPlanDisplayName(plan)}</p>
                      <div className="text-text-secondary mt-1 flex flex-wrap items-center gap-2 text-sm">
                        <Badge color="gray" radius="full">{status}</Badge>
                        {!plan.randomMode && fmtPlanRange(plan.weekStart, end)}
                      </div>
                    </div>
                    <Button asChild size="3" variant="soft" color="indigo">
                      <Link href="/setting/plans/math">管理</Link>
                    </Button>
                  </li>
                )
              })}
            </ul>
          </StickerCard>
        )}
        {allPlanProblems.length > 0 && (
          <ProblemMasteryPanel
            problems={allPlanProblems}
            masteryMap={masteryMap}
            problemSets={problemSets}
          />
        )}
      </div>
    )
  }

  // The practice link always covers today across all active plans.
  const assignments = mathAssignmentsForDate(activePlans, today)
  const remaining = assignments.filter((item) => !item.done).length
  const finishedToday = assignments.length > 0 && remaining === 0
  const end = planEndDate(weeklyPlan)
  const planTitle = mathPlanDisplayName(weeklyPlan)
  const planMode = weeklyPlan.randomMode === 'rotation' ? '讲次轮换' : '每讲一题'
  const dayPlan = weeklyPlan.days.find((day) => day.date === selectedDate)
  const doneKeys = new Set(weeklyPlan.progress[selectedDate ?? '']?.doneKeys ?? [])
  const selectedDone = dayPlan
    ? dayPlan.problems.filter((p) => isPlanProblemDone(p, dayPlan.date, doneKeys)).length
    : 0
  const justCompleted = selectedDone > 0 && selectedDone === dayPlan?.problems.length

  return (
    <div className="flex min-w-0 flex-col gap-5">
      <StickerCard
        as="section"
        tone={finishedToday ? 'mint' : 'sky'}
        size="none"
        className="relative isolate flex min-h-36 items-center overflow-hidden px-4 py-4 sm:px-6 sm:py-5"
      >
        <span
          aria-hidden
          className={`pointer-events-none absolute -right-8 -bottom-16 -z-10 size-48 rounded-full sm:right-0 sm:size-60 ${finishedToday ? 'bg-green-100' : 'bg-sky-100'}`}
        />
        <div className="flex w-[63%] flex-col items-start gap-3 sm:w-[73%] sm:flex-row sm:items-center sm:justify-between sm:gap-5">
          <div>
            <p className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-bold text-indigo-800">
              <time dateTime={today}>{fmtDate(today)} · {dayLabel(today)}</time>
              {activePlans.length > 1 && <Badge color="indigo" radius="full">{activePlans.length} 个计划</Badge>}
            </p>
            <h2 className="text-xl leading-tight font-bold text-indigo-950 sm:text-2xl md:text-3xl">
              {finishedToday
                ? '今天的必做题完成啦！'
                : remaining > 0
                  ? (
                    <>
                      今天{remaining < assignments.length ? '还剩' : '有'}{' '}
                      <span className="text-indigo-700">{remaining}</span> 道必做题
                    </>
                  )
                  : '今天没有必做题'}
            </h2>
          </div>
          {!autoStart && remaining > 0 && (
            <Button asChild color="indigo" size="4" radius="full">
              <Link href={MATH_PLAN_PRACTICE_HREF}>
                <Play aria-hidden size={18} fill="currentColor" />
                {remaining < assignments.length ? '继续今日练习' : '开始今日练习'}
              </Link>
            </Button>
          )}
        </div>
        <Image
          src={mathLandingArt.mascot}
          alt=""
          width={504}
          height={420}
          priority
          unoptimized
          className="pointer-events-none absolute right-0 bottom-0 h-[96%] w-[37%] object-contain object-right-bottom sm:right-5 sm:w-1/4"
        />
      </StickerCard>

      {activePlans.length > 1 && (
        <div role="group" aria-label="选择数学计划" className="flex flex-wrap gap-2">
          {activePlans.map((plan) => (
            <Button
              key={plan.id ?? plan.weekStart}
              color="indigo"
              size="3"
              variant={weeklyPlan.id === plan.id ? 'solid' : 'soft'}
              aria-pressed={weeklyPlan.id === plan.id}
              onClick={() => setSelectedPlanId(plan.id)}
              className="h-auto min-h-11 max-w-full py-2"
            >
              <span className="text-left wrap-anywhere whitespace-normal">{mathPlanDisplayName(plan)}</span>
            </Button>
          ))}
        </div>
      )}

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
        heading={
          <div className="flex items-start gap-2.5">
            <Image src={mathLandingArt.plan} alt="" width={40} height={40} unoptimized className="shrink-0" />
            <div className="min-w-0">
              <h2 className="text-lg leading-tight font-bold text-indigo-950 sm:text-xl">{planTitle}</h2>
              <div className="text-text-secondary mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                {weeklyPlan.randomMode
                  ? planTitle !== planMode && <span>{planMode}</span>
                  : <span>{fmtPlanRange(weeklyPlan.weekStart, end)}</span>}
                <span>每天约 {weeklyPlan.problemsPerDay} 题</span>
                {weeklyPlan.originalPlanEnd && end > weeklyPlan.originalPlanEnd && (
                  <Badge color="violet" radius="full">
                    已延期 {calendarDayDiff(weeklyPlan.originalPlanEnd, end)} 天
                  </Badge>
                )}
              </div>
            </div>
          </div>
        }
        headerExtra={
          selectedDate !== today && weeklyPlan.days.some((day) => day.date === today) ? (
            <Button type="button" onClick={() => setSelectedDate(today)} variant="soft" color="indigo" size="2">
              回到今天
            </Button>
          ) : undefined
        }
      />

      {dayPlan && (
        <CollapsibleSection
          icon={<Target aria-hidden size={21} className="text-indigo-700" />}
          label={`${fmtDate(dayPlan.date)} ${dayLabel(dayPlan.date)} · 必做题`}
          count={dayPlan.problems.length}
          doneCount={dayPlan.problems.length ? selectedDone : undefined}
          headerRight={dayPlan.problems.length > 0 && (
            justCompleted ? (
              <span role="status" className="flex items-center gap-1.5 text-sm font-bold text-green-800">
                <LearningIcon name="crown" size={22} />
                {weeklyPlan.randomStatus === 'completed' ? '整个随机计划都完成啦！' : '全部完成啦！'}
              </span>
            ) : (
              <Progress
                size="3"
                color="indigo"
                className="w-full sm:w-44"
                aria-label={`${fmtDate(dayPlan.date)} 必做题进度`}
                value={Math.round((selectedDone / dayPlan.problems.length) * 100)}
              />
            )
          )}
        >
          {dayPlan.problems.length > 0 ? (
            <div className="space-y-2.5">
              {dayPlan.problems.map((prob) => (
                <ProblemCard
                  key={planAssignmentId(prob, dayPlan.date)}
                  prob={prob}
                  done={isPlanProblemDone(prob, dayPlan.date, doneKeys)}
                  isWrong={wrongIds.has(prob.problemId)}
                  deferredSource={(weeklyPlan.deferredBatches ?? []).some((batch) =>
                    batch.sourceAssignmentIds.includes(planAssignmentId(prob, dayPlan.date)),
                  )}
                  overdueDate={
                    !weeklyPlan.randomMode && dayPlan.date < today &&
                    !isPlanProblemDone(prob, dayPlan.date, doneKeys)
                      ? dayPlan.date
                      : undefined
                  }
                  problemSets={problemSets}
                  hasDraft={draftProblemIds.has(prob.problemId)}
                  onPractice={
                    (weeklyPlan.randomMode && dayPlan.date !== today) ||
                    isPlanProblemDone(prob, dayPlan.date, doneKeys) ||
                    (weeklyPlan.deferredBatches ?? []).some((batch) =>
                      batch.sourceAssignmentIds.includes(planAssignmentId(prob, dayPlan.date)),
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
      )}

      {/* Plan-scoped overdue make-up — independent of selected day / calendar mode */}
      {overdueUndoneItems.length > 0 && (
        <CollapsibleSection
          icon={<Timer aria-hidden size={20} className="text-red-700" />}
          label="待补做"
          count={overdueUndoneItems.length}
          color="red"
          defaultExpanded={false}
          headerRight={
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                onClick={() => {
                  const first = overduePool[0]
                  if (first) beginPractice(overduePool, first.problemId, '待补做', true, true)
                }}
                variant="solid"
                color="red"
                size="3"
                radius="full"
                className="min-h-11 min-w-0"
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
                variant="soft"
                color="violet"
                size="3"
                radius="full"
                className="min-h-11 min-w-0"
              >
                {isPostponing ? '延期中' : '一键延期'}
              </Button>
            </div>
          }
        >
          <p className="text-text-secondary mb-3 px-1 text-sm">
            补做完成后，进度仍记在原来的日期。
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
                size="3"
                radius="full"
              >
                ← 上一页
              </Button>
              <span className="text-text-secondary text-sm font-bold tabular-nums">
                {overduePage + 1} / {overdueTotalPages}
              </span>
              <Button
                type="button"
                disabled={overduePage >= overdueTotalPages - 1}
                onClick={() => setOverduePage((p) => Math.min(overdueTotalPages - 1, p + 1))}
                variant="soft"
                color="red"
                size="3"
                radius="full"
              >
                下一页 →
              </Button>
            </div>
          )}
        </CollapsibleSection>
      )}

      {dayPlan && (
        <>
          {/* Wrong-answer reinforcement */}
          {(() => {
            if (weeklyPlan.randomMode) return null
            const extraWrong = wrongByDay[dayPlan.date] ?? []
            const wrongInRequired = dayPlan.problems.filter((p) =>
              wrongIds.has(p.problemId),
            ).length
            if (extraWrong.length === 0 && wrongInRequired === 0) return null
            return (
              <CollapsibleSection
                icon={<BookOpen aria-hidden size={20} className="text-red-700" />}
                label="错题巩固"
                count={extraWrong.length + wrongInRequired}
                color="red"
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
                  <p className="text-text-secondary px-1 text-sm leading-relaxed">
                    有 {wrongInRequired} 道错题已列入这天的必做题。
                  </p>
                )}
              </CollapsibleSection>
            )
          })()}

          {/* Review problems */}
          {showingReviewPlan && weeklyPlan?.lessonId === '1-36'
            ? rotatingReviews.length > 0 && (
                <CollapsibleSection
                  icon={<RotateCw aria-hidden size={20} className="text-amber-800" />}
                  label="知识点复习"
                  count={rotatingReviews.length}
                  color="amber"
                  defaultExpanded={false}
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
            : (reviewKeys[dayPlan.date]?.length ?? 0) > 0 && (
                <CollapsibleSection
                  icon={<RotateCw aria-hidden size={20} className="text-amber-800" />}
                  label="旧讲复习"
                  count={reviewKeys[dayPlan.date].length}
                  color="amber"
                  defaultExpanded={false}
                >
                  <div className="space-y-2.5">
                    {reviewKeys[dayPlan.date].map((key) => {
                      const found = allProblemMap[key]
                      if (!found) return null
                      const reviewPool = reviewKeys[dayPlan.date]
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
              date={dayPlan.date}
              problemSets={problemSets}
              draftProblemIds={draftProblemIds}
              onPractice={(prob) =>
                beginPractice(dayPlan.optionalProblems, prob.problemId, '选做题')
              }
            />
          )}
        </>
      )}

      {allPlanProblems.length > 0 && (
        <ProblemMasteryPanel
          problems={allPlanProblems}
          masteryMap={masteryMap}
          problemSets={problemSets}
        />
      )}
    </div>
  )
}
