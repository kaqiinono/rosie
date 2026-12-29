'use client'

import Image from 'next/image'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { businessDate, PRACTICE_PENDING_CHANGED_EVENT, useTodayStr, useAuth } from '@rosie/core'
import { useWeeklyPlan } from '@rosie/english/hooks/useWeeklyPlan'
import { useAdaptiveTodayProgress } from '@rosie/english/hooks/useAdaptiveTodayProgress'
import { englishPlanDayCompleted, weeklyPlanForDate } from '@rosie/english/utils/englishPlanDate'
import { englishCardProgress } from './englishCardProgress'
import TodayMathList from './TodayMathList'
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
import { AppDialog, ChevronRight, Ellipsis, RotateCw } from '@rosie/ui'
import { Button, IconButton, Spinner } from '@rosie/ui/themes'
import { useOfflinePreparation } from '@/components/offline/OfflinePreparation'
import { homeIllustrations } from '@/components/home/homeIllustrations'
import { completedChineseBatch } from '@/lib/home-study-progress'

const SavedPlanWords = dynamic(() => import('@rosie/english/components/words/SavedPlanWords'), {
  loading: () => <span role="status" className="flex items-center gap-2"><Spinner />正在读取单词…</span>,
})

export function useTodayPlanOverview(date?: string) {
  const { user } = useAuth()
  const { allPlans: englishPlans, isLoading: englishLoading } = useWeeklyPlan(user)
  const {
    activePlan: activeAdaptive,
    summary: adaptiveToday,
    rows: adaptiveRows,
    isLoading: adaptiveLoading,
  } = useAdaptiveTodayProgress(user)
  const { allPlans: mathPlans, activePlans: activeMathPlans, isLoading: mathLoading } = useMathWeeklyPlan(user)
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
  // Clearing a device-only draft does not change the cloud plan object.
  const [, refreshDraft] = useState(0)
  useEffect(() => {
    if (!englishPlan?.practice || !user?.id) return
    const refresh = () => refreshDraft(value => value + 1)
    window.addEventListener('storage', refresh)
    window.addEventListener(PRACTICE_PENDING_CHANGED_EVENT, refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('storage', refresh)
      window.removeEventListener(PRACTICE_PENDING_CHANGED_EVENT, refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [englishPlan?.practice, user?.id])
  const configured = englishPlan?.practice ? englishCardProgress(englishPlan, today, user?.id) : null
  const englishDone = englishPlan ? englishPlanDayCompleted(englishPlan, today) : false

  // Math: today's required problems
  const mathProblems = mathAssignmentsForDate(isActualToday ? activeMathPlans ?? mathPlans : mathPlans, today)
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
          ? configured.doneCount
          : englishDone
          ? newWordKeys.length
          : 0,
      total: overviewAdaptive
        ? isActualToday
          ? (adaptiveToday?.total ?? overviewAdaptive.newWordsPerDay)
          : (adaptiveHistoryRow?.newGoal ?? 0) + (adaptiveHistoryRow?.reviewGoal ?? 0)
        : configured
          ? configured.total
          : newWordKeys.length,
      unit: configured?.unit,
      lastScore: overviewAdaptive || configured ? undefined : englishProgress?.lastScore,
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
        : configured?.subtitle ?? (englishPlan?.planKind === 'daily' ? '日计划' : undefined),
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
        loading: true,
        allDone: false,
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
    adaptiveRows,
    adaptiveDayDone: adaptiveToday?.allDone,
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
  const { today, planSummary, overviewCards, subjectHasPlan, offlineReady, englishPlan,
    overviewAdaptive, adaptiveRows, adaptiveDayDone, mathProblems } = useTodayPlanOverview()
  const wordPlan = overviewAdaptive ?? englishPlan
  const homeCards = overviewCards.filter((card) => subjectHasPlan[card.key])
  const [manage, setManage] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const remaining = planSummary?.subjects.filter(item => item.status === 'pending').length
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
    <TodayProgressBackup renderHeader={(backupButton, pendingCount, feedback) => (
      <>
        <div className="mb-1 flex min-h-11 flex-wrap items-center justify-between gap-x-2">
          <h2 className="text-text-primary text-lg font-black sm:text-xl">
            <Link href="/today" aria-label="查看全部今日计划"
              className="flex min-h-11 items-center gap-1.5 text-inherit no-underline">
              <Image src={homeIllustrations.calendar} alt="" width={25} height={25} unoptimized />
              今日计划 <ChevronRight size={16} aria-hidden className="text-text-secondary" />
            </Link>
          </h2>
          <div className="flex items-center gap-2">
            {pendingCount > 0 ? backupButton : planSummary && planSummary.subjects.length > 0 && (
              <span className="text-text-secondary text-[13px] font-bold">
                {remaining ? `还有 ${remaining} 科` : '全部完成'}
              </span>
            )}
            <IconButton ref={menuButton} aria-haspopup="dialog" aria-label="计划管理、备份和离线同步"
              size="3" radius="full" variant="soft" color="gray" onClick={() => setManage(true)}>
              <Ellipsis size={19} aria-hidden />
            </IconButton>
          </div>
        </div>
        {!manage && feedback}
        <AppDialog open={manage} onOpenChange={setManage} title="管理今日计划" returnFocusRef={menuButton}
          presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop>
          <div className="grid gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>将未完成的练习保存到云端</span>
              {backupButton}
            </div>
            {feedback}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>下载今日练习，方便离线使用</span>
              <Button size="2" variant="soft" color="gray" radius="full" disabled={!offline.canSync} onClick={offline.sync}>
                <RotateCw size={15} aria-hidden className={offline.busy ? 'motion-safe:animate-spin' : undefined} />
                {offline.busy ? '离线同步中…' : '离线同步'}
              </Button>
            </div>
            {(offline.saved || offline.error) && <p className="text-text-secondary text-xs" role="status">
              {[offline.saved, offline.error].filter(Boolean).join(' · ')}
            </p>}
            <Button asChild size="3"><Link href="/today">查看完整计划和记录</Link></Button>
          </div>
        </AppDialog>
      </>
    )} />
    {resetToast && (
      <p className="mb-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900"
        role="status">
        {resetToast}
      </p>
    )}
    <PlanCompanion plan={planSummary} compact />
    <TodayPlanOverviewCards
      cards={homeCards}
      weeklyPlan={overviewAdaptive ? null : englishPlan}
      homeDetails={{
        english: wordPlan && <SavedPlanWords plan={wordPlan} date={today}
          rows={adaptiveRows ?? undefined} dayDone={adaptiveDayDone} />,
        math: mathProblems.length > 0 && <TodayMathList problems={mathProblems} />,
      }}
      className="grid grid-cols-2 gap-2.5 max-md:[&>:last-child:nth-child(odd)]:col-span-full md:grid-flow-col md:auto-cols-fr md:grid-cols-none md:gap-3 md:max-lg:has-[>:nth-child(5)]:grid-flow-row md:max-lg:has-[>:nth-child(5)]:grid-cols-4 md:max-lg:[&>:nth-child(5)]:col-span-full"
      subjectIllustrations={homeIllustrations}
      linkable
      compactHome
      renderTrailingCard={footerDisplay => user && (
        <WritingToday owner={user.id} date={today} compact footerDisplay={footerDisplay} />
      )}
      allowReset
      onResetToast={setResetToast}
    />
    {offline.error && !manage && <p className="mt-2 text-sm text-rose-800" role="status">{offline.error}</p>}
  </>
}
