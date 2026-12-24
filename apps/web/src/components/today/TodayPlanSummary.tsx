'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { businessDate, useTodayStr, useAuth } from '@rosie/core'
import { useWeeklyPlan } from '@rosie/english/hooks/useWeeklyPlan'
import { useAdaptiveTodayProgress } from '@rosie/english/hooks/useAdaptiveTodayProgress'
import { englishPlanDayCompleted, weeklyPlanForDate } from '@rosie/english/utils/englishPlanDate'
import { configuredPlanProgress } from '@rosie/english/utils/configuredEnglishPlan'
import WritingToday from '@rosie/english/writing/planning/WritingToday'
import { useMathWeeklyPlan } from '@rosie/math-kit/hooks/useMathWeeklyPlan'
import { mathAssignmentsForDate } from '@rosie/math-kit/utils/math-helpers'
import { useCalcDaily } from '@rosie/calc'
import {
  useChineseRoadmapProgress,
  useChineseRoadmapPlan,
  useChineseSpecialPlans,
  chineseSpecialPlanProgressStore,
  specialPracticeHref,
  chineseRoute,
  setActiveChineseBook,
  buildChinesePlanPracticeHref,
  currentBatchLessonKeys,
  orderedPlanLessonKeys,
  formatPlanQuizTypes,
} from '@rosie/chinese'
import { PlanCompanion } from '../spirit-pets/PlanCompanion'
import { buildTodayPlanCards, checkedHomeworkCard, TodayPlanOverviewCards } from './TodayPlanOverview'
import { useHomeworkCompletions } from '@/lib/time-tree/planSync'
import TodayProgressBackup from './TodayProgressBackup'
import { useAdaptiveDailyHistory } from './useAdaptiveDailyHistory'
import { ChevronDown, RotateCw } from '@rosie/ui'
import { Button, IconButton } from '@rosie/ui/themes'
import { useOfflinePreparation } from '@/components/offline/OfflinePreparation'
import { homeIllustrations } from '@/components/home/homeIllustrations'
import { completedChineseBatch } from '@/lib/home-study-progress'

export function useTodayPlanOverview(date?: string) {
  const { user } = useAuth()
  const { allPlans: englishPlans, isLoading: englishLoading } = useWeeklyPlan(user)
  const {
    activePlan: activeAdaptive,
    summary: adaptiveToday,
    isLoading: adaptiveLoading,
  } = useAdaptiveTodayProgress(user)
  const { allPlans: mathPlans, isLoading: mathLoading } = useMathWeeklyPlan(user)
  // `today` may be a historical date picked on the plan-calendar page; calc
  // stats are per-date, but live coins / adaptive summary are today-only.
  const businessToday = useTodayStr()
  const today = date ?? businessToday
  const isActualToday = today === businessToday
  const checked = useHomeworkCompletions(isActualToday ? user?.id : undefined, today)
  const englishPlan = weeklyPlanForDate(englishPlans, today) ?? null
  const calcDaily = useCalcDaily(user, today)
  const { history: adaptiveHistory, isLoading: adaptiveHistoryLoading } = useAdaptiveDailyHistory(
    user,
    !isActualToday && activeAdaptive ? activeAdaptive.id : null,
  )
  const adaptiveHistoryRow = adaptiveHistory?.get(today) ?? null
  const preferEnglishAssignment = englishPlan?.planKind === 'daily' || Boolean(englishPlan?.practice)
  const overviewAdaptive = !preferEnglishAssignment && (isActualToday || adaptiveHistoryRow)
    ? activeAdaptive : null
  const chinese = useChineseRoadmapProgress(user)
  const {
    activePlan: chineseActivePlan,
    completedPlan: chineseCompletedPlan,
    loadRunsForPlan,
    runsByPlanId,
    isLoading: chinesePlanLoading,
  } = useChineseRoadmapPlan(user)
  const { activeSpecialPlan, isLoading: chineseSpecialLoading } = useChineseSpecialPlans(isActualToday ? user : null)
  const special = chineseSpecialPlanProgressStore.useSessionData(activeSpecialPlan ? user : null)
  const specialProgress = activeSpecialPlan ? special.data[activeSpecialPlan.id] : undefined
  const specialDone = !!specialProgress && specialProgress.total > 0 && specialProgress.completed >= specialProgress.total
  const specialPracticed = !!specialProgress?.lastSubmittedAt && businessDate(specialProgress.lastSubmittedAt) === today
  const chinesePlanCleared = !activeSpecialPlan && !chineseActivePlan && !!chineseCompletedPlan

  const chineseFocusPlan = activeSpecialPlan ? null : chineseActivePlan ?? chineseCompletedPlan
  const chineseFocusBook = activeSpecialPlan?.book ?? chineseFocusPlan?.bookSlug
  const [failedRuns, setFailedRuns] = useState<string | null>(null)
  useEffect(() => {
    if (!chineseFocusPlan) return
    let active = true
    void loadRunsForPlan(chineseFocusPlan.id).then(
      () => { if (active) setFailedRuns(null) },
      () => { if (active) setFailedRuns(chineseFocusPlan.id) },
    )
    return () => { active = false }
  }, [chineseFocusPlan, loadRunsForPlan])

  useEffect(() => {
    if (chineseFocusBook) setActiveChineseBook(chineseFocusBook)
  }, [chineseFocusBook])

  const englishToday = englishPlan?.days.find((d) => d.date === today)
  const englishProgress = englishPlan?.progress[today]
  const newWordKeys = englishToday?.newWordKeys ?? []
  const configured = englishPlan?.practice ? configuredPlanProgress(englishPlan, today) : null
  const englishDone = englishPlan ? englishPlanDayCompleted(englishPlan, today) : false

  // Math: today's required problems
  const mathProblems = mathAssignmentsForDate(mathPlans, today)
  const mathDoneCount = mathProblems.filter((p) => p.done).length
  const mathAllDone = mathProblems.length > 0 && mathDoneCount >= mathProblems.length

  const chineseOrderedKeys = useMemo(
    () => orderedPlanLessonKeys(chinese.lessons, chineseActivePlan?.bookSlug ?? chinese.bookSlug),
    [chinese.lessons, chineseActivePlan?.bookSlug, chinese.bookSlug],
  )
  const chineseBatchKeys = useMemo(() => {
    if (!chineseActivePlan) return []
    return currentBatchLessonKeys(
      chineseOrderedKeys,
      chineseActivePlan.currentLessonKey,
      chineseActivePlan.lessonsPerBatch,
      new Set(chineseActivePlan.completedLessonKeys),
    )
  }, [chineseActivePlan, chineseOrderedKeys])
  const chinesePlanLesson = useMemo(() => {
    if (!chineseActivePlan) return null
    return chinese.lessons.find((l) => l.lessonKey === chineseActivePlan.currentLessonKey) ?? null
  }, [chineseActivePlan, chinese.lessons])

  const chineseRuns = chineseFocusPlan ? runsByPlanId[chineseFocusPlan.id] : undefined
  const chineseTodayRuns = useMemo(() => chineseRuns?.filter(run => businessDate(run.finishedAt) === today) ?? [],
    [chineseRuns, today])
  const chineseTodayRun = chineseTodayRuns[0] ?? null
  const chineseHasTodayRun = chineseTodayRun !== null
  const batchDone = completedChineseBatch(chineseTodayRuns)
  const runLoadFailed = !!chineseFocusPlan && failedRuns === chineseFocusPlan.id
  const reportLoadFailed = runLoadFailed || !!special.error

  const chineseDone = activeSpecialPlan ? specialDone : chineseActivePlan
    ? batchDone
    : chinesePlanCleared || chinese.allDone || chinese.lessonDone
  const chinesePct = activeSpecialPlan
    ? (specialProgress?.total ? Math.round(100 * specialProgress.completed / specialProgress.total) : 0)
    : chineseActivePlan
    ? batchDone
      ? 100
      : 0
    : chinesePlanCleared
      ? 100
      : chinese.total > 0
        ? Math.round((chinese.done / chinese.total) * 100)
        : chinese.allDone
          ? 100
          : 0

  const chinesePracticeHref = chineseActivePlan && chineseBatchKeys.length > 0
    ? buildChinesePlanPracticeHref(chineseActivePlan, chineseBatchKeys)
    : undefined
  const chineseHref = activeSpecialPlan ? specialPracticeHref(activeSpecialPlan, { start: true }) : chinesePlanCleared
    ? '/chinese/weekly'
    : chineseActivePlan && batchDone
      ? '/chinese/weekly'
      : chinesePracticeHref
        ? chinesePracticeHref
        : chinese.currentNode
          ? `${chineseRoute(chinese.bookSlug, 'chars/practice')}?lessons=${encodeURIComponent(chinese.currentNode.lessonKey)}`
          : chineseRoute(chinese.bookSlug, 'daily')

  const chineseRunLesson = chineseTodayRun
    ? (chinese.lessons.find((l) => l.lessonKey === chineseTodayRun.lessonKey) ?? null)
    : null
  const chineseSubtitle = activeSpecialPlan
    ? special.error ? '专项进度暂时无法读取' : activeSpecialPlan.title
    : chinesePlanCleared
    ? '计划通关 🎉'
    : chineseActivePlan
      ? chineseHasTodayRun
        ? `${chineseRunLesson?.lessonTitle ?? chineseTodayRun!.lessonKey} · ${batchDone ? '今日已完成' : '已练习'}`
        : `${chinesePlanLesson?.lessonTitle ?? chineseActivePlan.currentLessonKey} · ${formatPlanQuizTypes(chineseActivePlan.quizTypes)}`
      : chinese.allDone
        ? '本册通关 🎉'
        : chinese.lessonDone
          ? '本关完成 🎉'
          : (chinese.currentNode?.lessonTitle ?? '当前关卡')

  const loadingHistory = !preferEnglishAssignment && !isActualToday && !!activeAdaptive && adaptiveHistoryLoading
  const subjectLoading = {
    calc: calcDaily.isLoading,
    english: englishLoading || (!preferEnglishAssignment && isActualToday && adaptiveLoading) || loadingHistory,
    math: mathLoading,
    chinese: chinesePlanLoading || chineseSpecialLoading || special.isLoading ||
      (!!chineseFocusPlan && !chineseRuns && !runLoadFailed) ||
      (!activeSpecialPlan && chinese.isCharDataLoading && !chinese.isCharDataReady),
  }

  const hasMath = mathProblems.length > 0
  const hasEnglish = !!(englishPlan && newWordKeys.length > 0) || !!overviewAdaptive
  // 自适应计划的详情由 AdaptivePlanTodayCard 独立展示。
  const hasWeeklyEnglish = !!(englishPlan && newWordKeys.length > 0)
  const hasChinese = !!activeSpecialPlan || !!chineseActivePlan || chinesePlanCleared || chinese.hasChinese
  const calcDoneCount = calcDaily.todayDone
  const calcTargetCount = calcDaily.todayTarget
  const calcAllDone = calcDoneCount >= calcTargetCount && calcTargetCount > 0
  const calcAccuracy =
    calcDoneCount > 0 ? Math.round((calcDaily.todayCorrect / calcDoneCount) * 100) : 0

  const englishPlanHref = overviewAdaptive
    ? `/english/words/adaptive/${overviewAdaptive.id}`
    : englishPlan?.id
      ? `/english/words/weekly/${englishPlan.id}`
      : undefined
  const englishPracticeHref = englishPlanHref &&
    (overviewAdaptive ? `${englishPlanHref}/practice` : `${englishPlanHref}/practice?date=${today}`)
  const englishPlanDone = overviewAdaptive ? adaptiveToday?.allDone : englishDone
  const englishHref = (englishPlanDone ? englishPlanHref : englishPracticeHref) ?? '/english/words/daily'

  const allOverviewCards = buildTodayPlanCards({
    calc: {
      done: calcDoneCount,
      target: calcTargetCount,
      coins: isActualToday ? calcDaily.todayCoins : 0,
      accuracy: calcAccuracy,
      allDone: calcAllDone,
      href: '/calc/session?mode=daily&start=1',
    },
    english: {
      doneCount: overviewAdaptive
        ? isActualToday
          ? (adaptiveToday?.done ?? 0)
          : (adaptiveHistoryRow?.newDone ?? 0) + (adaptiveHistoryRow?.reviewDone ?? 0)
        : configured
          ? (configured.requiredToday ? configured.requiredPractised : configured.previewPractised)
          : englishDone
          ? newWordKeys.length
          : 0,
      total: overviewAdaptive
        ? isActualToday
          ? (adaptiveToday?.total ?? overviewAdaptive.newWordsPerDay)
          : (adaptiveHistoryRow?.newGoal ?? 0) + (adaptiveHistoryRow?.reviewGoal ?? 0)
        : configured
          ? (configured.requiredToday || configured.previewToday)
          : newWordKeys.length,
      lastScore: overviewAdaptive ? undefined : englishProgress?.lastScore,
      allDone: overviewAdaptive
        ? isActualToday
          ? (adaptiveToday?.allDone ?? false)
          : (adaptiveHistoryRow?.allDone ?? false)
        : englishDone,
      href: englishHref,
      resumeHref: englishPracticeHref,
      subtitle: overviewAdaptive
        ? isActualToday
          ? adaptiveToday
            ? `自适应 · ${adaptiveToday.subtitle}`
            : `自适应 · 每日约 ${overviewAdaptive.newWordsPerDay} 词`
          : adaptiveHistoryRow
            ? `自适应 · 新学 ${adaptiveHistoryRow.newDone}/${adaptiveHistoryRow.newGoal} · 复习 ${adaptiveHistoryRow.reviewDone}/${adaptiveHistoryRow.reviewGoal}`
            : undefined
        : configured
          ? [
            englishPlan?.planKind === 'daily' ? '日计划' : '多日计划',
            ...(configured.requiredTotal ? [englishPlan?.planKind === 'daily'
              ? `独立默写 ${configured.requiredSpelled}/${configured.requiredToday}`
              : `必做达标 ${configured.requiredMastered}/${configured.requiredTotal}`] : []),
            ...(configured.previewTotal ? [`预习覆盖 ${configured.previewCovered}/${configured.previewTotal}`] : []),
          ].join(' · ')
          : englishPlan?.planKind === 'daily' ? '日计划' : undefined,
    },
    math: {
      done: mathDoneCount,
      total: mathProblems.length,
      allDone: mathAllDone,
      href: mathAllDone ? '/math/ny/plan' : '/math/ny/plan/practice',
    },
    chinese: {
      done:
        activeSpecialPlan ? specialProgress?.completed ?? null : chinesePlanCleared || (!chineseActivePlan && chinese.allDone)
          ? '✓'
          : chineseActivePlan
            ? batchDone
              ? '✓'
              : ''
            : chinese.done,
      total:
        activeSpecialPlan ? specialProgress?.total ?? null : chinesePlanCleared || (!chineseActivePlan && chinese.allDone)
          ? null
          : chineseActivePlan
            ? null
            : chinese.total,
      subtitle: chineseSubtitle,
      pct: chinesePct,
      allDone: chineseDone,
      href: chineseHref,
      resumeHref: activeSpecialPlan ? null : chinesePracticeHref,
    },
  })

  const subjectHasPlan = {
    calc: true,
    english: hasEnglish,
    math: !!hasMath,
    chinese: hasChinese,
  }
  const practiceCards = allOverviewCards.map((card) => {
    if (subjectLoading[card.key]) {
      return {
        ...card,
        href: card.key !== 'chinese' && subjectHasPlan[card.key] ? card.href : null,
        resumeHref: card.key === 'chinese' ? null : card.resumeHref,
        done: null,
        total: null,
        subtitle: '正在读取进度…',
        pct: 0,
      }
    }
    if (subjectHasPlan[card.key]) return card
    const hasWeeklyPlan =
      (card.key === 'english' && englishPlan) || (card.key === 'math' && hasMath)
    const subtitle = hasWeeklyPlan ? '当天没有安排练习' : '暂无计划'
    return { ...card, href: null, done: '', total: null, subtitle, pct: 0 }
  })

  // A manual check-in can satisfy a plan without producing answers, a score or mastery.
  const englishId = overviewAdaptive?.id ?? englishPlan?.id
  const chineseId = activeSpecialPlan?.id ?? chineseActivePlan?.id
  const homeworkDone = {
    calc: checked.calc?.includes('daily'),
    english: !!englishId && checked.english?.includes(englishId),
    math: hasMath && mathProblems.every(problem => problem.done || checked.math?.includes(problem.planId)),
    chinese: !!chineseId && checked.chinese?.includes(chineseId),
  }
  const overviewCards = practiceCards.map(card =>
    subjectHasPlan[card.key] && !subjectLoading[card.key] && !card.allDone && homeworkDone[card.key]
      ? checkedHomeworkCard(card) : card)

  const loadingDetails = englishLoading || mathLoading || subjectLoading.chinese || loadingHistory
  const planSummary = !isActualToday || loadingDetails || reportLoadFailed || Object.values(subjectLoading).some(Boolean)
    ? null : {
      day: today,
      subjects: practiceCards.filter(card => subjectHasPlan[card.key] && (card.key !== 'calc' || calcTargetCount > 0))
        .map(card => ({
          subject: card.key,
          status: card.allDone ? 'practice' as const : homeworkDone[card.key] ? 'checked' as const : 'pending' as const,
        })),
    }
  return {
    planSummary,
    today,
    isActualToday,
    overviewCards,
    practiceCards,
    homeworkDone,
    subjectHasPlan,
    offlineReady: !Object.values(subjectLoading).some(Boolean),
    loadingDetails,
    englishPlan,
    englishProgress,
    englishDone,
    overviewAdaptive,
    configured,
    newWordKeys,
    hasWeeklyEnglish,
    hasEnglish,
    mathProblems,
    mathDoneCount,
    mathAllDone,
    hasMath,
    chineseHref,
    chineseFocusBook,
    chineseLoading: subjectLoading.chinese,
    chineseTodayRun,
    chineseTodayRuns,
    activeSpecialPlan,
    specialProgress,
    specialPracticed,
    chineseDone,
    reportLoadFailed,
    chineseHasTodayRun,
    chineseRunLesson,
    chineseFocusPlan,
    calcAllDone,
    calcDoneCount,
    calcTargetCount,
    calcAccuracy,
    calcDaily,
  }
}

export default function TodayPlanSummary() {
  const { user } = useAuth()
  const { today, planSummary, overviewCards, subjectHasPlan, offlineReady, englishPlan, mathProblems } = useTodayPlanOverview()
  const homeCards = overviewCards.filter((card) => subjectHasPlan[card.key])
  const [resetToast, setResetToast] = useState<string | null>(null)
  const offline = useOfflinePreparation({
    day: today, cards: overviewCards, englishPlan,
    math: mathProblems,
  }, offlineReady)

  useEffect(() => {
    if (!resetToast) return
    const timer = window.setTimeout(() => setResetToast(null), 3200)
    return () => window.clearTimeout(timer)
  }, [resetToast])

  return <>
    <TodayProgressBackup renderHeader={(backupButton) => (
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-text-primary flex shrink-0 items-center gap-1.5 text-base leading-tight font-black sm:text-lg">
          <Image src={homeIllustrations.calendar} alt="" width={27} height={27} unoptimized />
          今日计划
        </h2>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {backupButton}
          <Button size="1" variant="soft" color="gray" radius="full" disabled={!offline.canSync} onClick={offline.sync}>
            <RotateCw size={14} aria-hidden="true" className={offline.busy ? 'motion-safe:animate-spin' : undefined} />
            {offline.busy ? '离线同步中…' : '离线同步'}
          </Button>
          <IconButton asChild size="1" variant="soft" color="gray" radius="full">
            <Link href="/today" aria-label="查看全部计划">
              <ChevronDown size={16} aria-hidden="true" className="-rotate-90" />
            </Link>
          </IconButton>
        </div>
      </div>
    )} />
    {resetToast && (
      <p className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"
        role="status">
        {resetToast}
      </p>
    )}
    <PlanCompanion plan={planSummary} />
    <TodayPlanOverviewCards
      cards={homeCards}
      className="grid grid-cols-2 gap-3 max-sm:[&>:last-child:nth-child(odd)]:col-span-full sm:grid-flow-col sm:auto-cols-fr sm:grid-cols-none"
      subjectIllustrations={homeIllustrations}
      linkable
      showProgressPercent
      allowReset
      onResetToast={setResetToast}
    />
    {user && <WritingToday owner={user.id} date={today} compact />}
    {(offline.saved || offline.error) && <p className="text-text-secondary mt-2 text-xs" role="status">
      {[offline.saved, offline.error].filter(Boolean).join(' · ')}
    </p>}
  </>
}
