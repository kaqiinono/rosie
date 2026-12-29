'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { WeeklyPlan, WordEntry, WordMasteryMap } from '@rosie/core'
import {
  fmtDate,
  findWordByKey,
  englishPlanDisplayName,
  getOldReviewWords,
  wordKey,
} from '../../utils/english-helpers'
import MasteryStatusPanel from './MasteryStatusPanel'
import OldReviewSession from './OldReviewSession'
import { businessDate, useAuth, useTodayStr } from '@rosie/core'
import { useWordsContext } from '../../WordsContext'
import { useWeeklyPlan } from '../../hooks/useWeeklyPlan'
import { useAdaptiveWordPlan } from '../../hooks/useAdaptiveWordPlan'
import { buildDailyTask, type AdaptiveDailyTask } from '../../utils/adaptivePlanScheduler'
import {
  ADAPTIVE_MASTERED_STAGE,
  ADAPTIVE_NOT_STARTED_STAGE,
  ADAPTIVE_PENDING_STAGE,
  adaptiveBoxStage,
} from '../../utils/adaptivePlanStages'
import type { AdaptivePlanWordProgress, AdaptiveWordPlan } from '../../utils/adaptivePlanTypes'
import { planDayCount, planEndDate, daysUntilExpiry } from './english-weekly-plan-shared'
import AdaptivePlanCardCalendar from './AdaptivePlanCardCalendar'
import AdaptivePlanUnitProgress from './AdaptivePlanUnitProgress'
import { simulateAdaptivePlan } from '../../utils/adaptivePlanSimulate'
import { AppDialog, List } from '@rosie/ui'
import { Button, IconButton } from '@rosie/ui/themes'
import SavedPlanWords from './SavedPlanWords'

interface Props {
  vocab: WordEntry[]
  stage: string
}

type PlanCardKind = 'weekly' | 'adaptive'

type UnifiedPlanCard = {
  key: string
  kind: PlanCardKind
  sortDate: string
  weekly?: WeeklyPlan
  adaptive?: AdaptiveWordPlan
}

type PlanDaySnapshot = {
  dailyTask: AdaptiveDailyTask
  mastered: number
  total: number
}

type DailyWordCapsule = {
  wordKey: string
  word: string
  boxEmoji: string
  kind: 'new' | 'review' | 'boss'
}

const CAPSULE_KIND_CLASS: Record<DailyWordCapsule['kind'], string> = {
  new: 'border-[rgba(139,92,246,.4)] bg-[rgba(139,92,246,.1)] text-[#c4b5fd]',
  review: 'border-[rgba(96,165,250,.35)] bg-[rgba(96,165,250,.08)] text-[#93c5fd]',
  boss: 'border-[rgba(245,158,11,.4)] bg-[rgba(245,158,11,.1)] text-[#fbbf24]',
}

function progressStats(rows: AdaptivePlanWordProgress[]) {
  const activeRows = rows.filter((row) => row.archivedAt == null)
  const total = activeRows.length
  const mastered = activeRows.filter((row) => row.status === 'MASTERED').length
  return { total, mastered }
}

function boxEmojiForRow(row: AdaptivePlanWordProgress | undefined): string {
  if (!row) return ADAPTIVE_NOT_STARTED_STAGE.emoji
  if (row.status === 'MASTERED') return ADAPTIVE_MASTERED_STAGE.emoji
  if (row.status === 'LEARNING_PENDING') return ADAPTIVE_PENDING_STAGE.emoji
  if (row.status === 'NOT_STARTED') return ADAPTIVE_NOT_STARTED_STAGE.emoji
  return adaptiveBoxStage(row.boxIndex).emoji
}

function buildDailyWordCapsules(
  dailyTask: AdaptiveDailyTask,
  rows: AdaptivePlanWordProgress[],
  vocab: WordEntry[],
): DailyWordCapsule[] {
  const byKey = new Map(
    rows.filter((row) => row.archivedAt == null).map((row) => [row.wordKey, row]),
  )
  const seen = new Set<string>()
  const capsules: DailyWordCapsule[] = []

  const add = (keys: string[], kind: DailyWordCapsule['kind']) => {
    for (const key of keys) {
      if (seen.has(key)) continue
      seen.add(key)
      const entry = findWordByKey(vocab, key)
      const word = entry?.word ?? key.split('::').pop() ?? key
      capsules.push({
        wordKey: key,
        word,
        boxEmoji: boxEmojiForRow(byKey.get(key)),
        kind,
      })
    }
  }

  add(dailyTask.activateKeys, 'new')
  add(dailyTask.reviewKeys, 'review')
  add(dailyTask.bossKeys, 'boss')
  return capsules
}

function isWeeklyIncomplete(plan: WeeklyPlan): boolean {
  if (plan.weekCompletion) return false
  const totalDays = planDayCount(plan)
  if (totalDays === 0) return true
  const doneDays = plan.days.filter((d) => plan.progress[d.date]?.quizDone === true).length
  return doneDays < totalDays
}

function adaptivePlanMatchesStage(
  plan: AdaptiveWordPlan,
  stage: string,
  lessonKeys: Set<string>,
): boolean {
  if (!stage) return true
  const stages = plan.scope.stages ?? []
  if (stages.length > 0) return stages.includes(stage)

  const scopedLessons = plan.scope.lessonKeys ?? []
  if (scopedLessons.length > 0) {
    return scopedLessons.some((key) => lessonKeys.has(key))
  }

  // Legacy plans may have neither field; keep them visible rather than making
  // an existing plan unreachable.
  return true
}

function weeklyPlanMatchesStage(plan: WeeklyPlan, stage: string, wordKeys: Set<string>): boolean {
  if (plan.dailySelection) return plan.dailySelection.lessons.some(lesson => lesson.stage === stage)
  const plannedKeys = plan.days.flatMap((day) => day.newWordKeys)
  return plannedKeys.some((key) => wordKeys.has(key))
}

function cardShellClass(kind: PlanCardKind, isCurrent: boolean): string {
  const base =
    'group flex h-full flex-col rounded-[16px] border bg-[var(--wm-surface2)] transition-all'
  if (isCurrent) {
    return kind === 'weekly'
      ? `${base} border-[rgba(245,158,11,.75)] bg-[rgba(245,158,11,.08)] shadow-sticker-sm`
      : `${base} border-[rgba(139,92,246,.75)] bg-[rgba(139,92,246,.1)] shadow-sticker-sm`
  }
  return kind === 'weekly'
    ? `${base} border-[rgba(245,158,11,.22)] hover:border-[rgba(245,158,11,.5)] hover:bg-[var(--wm-surface)]`
    : `${base} border-[rgba(139,92,246,.22)] hover:border-[rgba(139,92,246,.5)] hover:bg-[var(--wm-surface)]`
}

export default function EnglishWeeklyPlanSession({ vocab, stage }: Props) {
  const router = useRouter()
  const { user } = useAuth()
  const today = useTodayStr()
  const { masteryMap } = useWordsContext()
  const { allPlans, weeklyPlan, isLoading: weeklyLoading } = useWeeklyPlan(user)
  const {
    plans: adaptivePlans,
    isLoading: adaptiveLoading,
    loadProgress,
    loadProgressForPlans,
  } = useAdaptiveWordPlan(user)
  const [showOldReview, setShowOldReview] = useState(false)
  const [progress, setProgress] = useState<{
    plans: object
    days: Record<string, PlanDaySnapshot>
    rows: Record<string, AdaptivePlanWordProgress[]>
  } | null>(null)

  const stageWordKeys = useMemo(() => new Set(vocab.map(wordKey)), [vocab])
  const stageLessonKeys = useMemo(
    () => new Set(vocab.map((word) => `${word.unit}::${word.lesson}`)),
    [vocab],
  )

  const visibleWeeklyPlans = useMemo(
    () => allPlans.filter((plan) => weeklyPlanMatchesStage(plan, stage, stageWordKeys)),
    [allPlans, stage, stageWordKeys],
  )

  const visibleWeeklyPlan = useMemo(
    () => (weeklyPlan && weeklyPlanMatchesStage(weeklyPlan, stage, stageWordKeys) ? weeklyPlan : null),
    [weeklyPlan, stage, stageWordKeys],
  )

  const visibleAdaptivePlans = useMemo(
    () =>
      adaptivePlans.filter(
        (plan) =>
          (plan.status === 'active' || plan.status === 'completed') &&
          adaptivePlanMatchesStage(plan, stage, stageLessonKeys),
      ),
    [adaptivePlans, stage, stageLessonKeys],
  )

  const activeAdaptive = useMemo(
    () => visibleAdaptivePlans.find((plan) => plan.status === 'active') ?? null,
    [visibleAdaptivePlans],
  )

  /** Prefer this week's multi-day plan; otherwise the active adaptive plan. */
  const currentActiveKey = useMemo(() => {
    const daily = visibleWeeklyPlans.find(plan => plan.planKind === 'daily' && plan.weekStart === today)
    if (daily) return `weekly:${daily.id ?? daily.weekStart}`
    if (visibleWeeklyPlan && isWeeklyIncomplete(visibleWeeklyPlan)) {
      return `weekly:${visibleWeeklyPlan.id ?? visibleWeeklyPlan.weekStart}`
    }
    if (activeAdaptive) return `adaptive:${activeAdaptive.id}`
    if (visibleWeeklyPlan) {
      return `weekly:${visibleWeeklyPlan.id ?? visibleWeeklyPlan.weekStart}`
    }
    return null
  }, [visibleWeeklyPlans, visibleWeeklyPlan, activeAdaptive, today])

  const unifiedCards = useMemo(() => {
    const cards: UnifiedPlanCard[] = []

    for (const plan of visibleWeeklyPlans) {
      cards.push({
        key: `weekly:${plan.id ?? plan.weekStart}`,
        kind: 'weekly',
        sortDate: plan.weekStart,
        weekly: plan,
      })
    }

    for (const plan of visibleAdaptivePlans) {
      cards.push({
        key: `adaptive:${plan.id}`,
        kind: 'adaptive',
        sortDate: businessDate(plan.createdAt),
        adaptive: plan,
      })
    }

    cards.sort((a, b) => b.sortDate.localeCompare(a.sortDate))

    return cards
  }, [visibleWeeklyPlans, visibleAdaptivePlans])

  const currentAndNextWeekPlans = useMemo(() => {
    const sorted = visibleWeeklyPlans.filter(plan => plan.planKind !== 'daily')
      .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    let currentIdx = -1
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].weekStart <= today) {
        currentIdx = i
        break
      }
    }
    const result: WeeklyPlan[] = []
    if (currentIdx >= 0) result.push(sorted[currentIdx])
    if (currentIdx + 1 < sorted.length) result.push(sorted[currentIdx + 1])
    return result
  }, [visibleWeeklyPlans, today])

  const oldReviewWords = useMemo(
    () => getOldReviewWords(vocab, masteryMap, currentAndNextWeekPlans),
    [vocab, masteryMap, currentAndNextWeekPlans],
  )

  const activeAdaptiveIds = useMemo(
    () => visibleAdaptivePlans.filter((plan) => plan.status === 'active').map((plan) => plan.id),
    [visibleAdaptivePlans],
  )

  const dayByPlanId = progress?.plans === activeAdaptiveIds ? progress.days : {}
  const rowsByPlanId = progress?.plans === activeAdaptiveIds ? progress.rows : {}
  useEffect(() => {
    if (activeAdaptiveIds.length === 0) return
    let cancelled = false
    const activePlans = visibleAdaptivePlans.filter((p) => p.status === 'active')

    void loadProgressForPlans(activeAdaptiveIds)
      .then((rowsMap) => {
        if (cancelled) return
        const entries = activePlans.map((plan) => {
          const rows = rowsMap[plan.id] ?? []
          const stats = progressStats(rows)
          const dailyTask = buildDailyTask(plan, rows, today)
          return [
            plan.id,
            {
              dailyTask,
              mastered: stats.mastered,
              total: stats.total,
            } satisfies PlanDaySnapshot,
          ] as const
        })
        setProgress({ plans: activeAdaptiveIds, days: Object.fromEntries(entries), rows: rowsMap })
      })
      .catch((err) => {
        console.error('[adaptive_word_plan] practice list progress load failed', err)
      })

    return () => {
      cancelled = true
    }
  }, [activeAdaptiveIds, loadProgressForPlans, visibleAdaptivePlans, today])

  if (showOldReview) {
    return (
      <OldReviewSession
        words={oldReviewWords}
        vocab={vocab}
        onBack={() => setShowOldReview(false)}
      />
    )
  }

  if (weeklyLoading || adaptiveLoading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--wm-text-dim)]">
        加载中…
      </div>
    )
  }

  return (
    <>
      <div className="mx-auto max-w-[1280px] px-4 pt-5 pb-3">
        <div className="rounded-[20px] border border-[var(--wm-border)] bg-[var(--wm-surface)] p-5 sm:p-7">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="font-fredoka text-2xl text-[#8b5cf6]">练习计划</div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              {oldReviewWords.length > 0 && (
                <Button
                  type="button"
                  onClick={() => setShowOldReview(true)}
                  variant="soft"
                  color="violet"
                  size="2"
                >
                  📚 旧词复习
                  <span className="rounded-full bg-[rgba(167,139,250,.25)] px-1.5 py-0.5 text-[.72rem] font-black text-[#a78bfa]">
                    {oldReviewWords.length}
                  </span>
                </Button>
              )}
              <Link
                href="/setting/plans/english"
                className="font-nunito rounded-[10px] border border-[rgba(96,165,250,.35)] bg-[rgba(96,165,250,.08)] px-3 py-2.5 text-[.75rem] font-extrabold text-[#93c5fd] no-underline"
              >
                计划管理
              </Link>
            </div>
          </div>

          {unifiedCards.length === 0 ? (
            <div className="py-12 text-center text-sm text-[var(--wm-text-dim)]">
              <div className="flex flex-col items-center gap-3">
                <span>暂无练习计划</span>
                <span className="text-[.75rem]">请家长在计划管理中创建练习计划</span>
                <Link
                  href="/setting/plans/english"
                  className="font-nunito rounded-[10px] border border-[rgba(96,165,250,.4)] bg-[rgba(96,165,250,.08)] px-4 py-2 text-[.8rem] font-extrabold text-[#93c5fd] no-underline"
                >
                  前往计划管理
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {unifiedCards.map((card) => {
                const isCurrent = card.key === currentActiveKey
                if (card.kind === 'weekly' && card.weekly) {
                  return (
                    <WeeklyPlanCard
                      key={card.key}
                      plan={card.weekly}
                      vocab={vocab}
                      isCurrent={isCurrent}
                      onOpen={() => {
                        if (card.weekly?.id) router.push(`/english/words/weekly/${card.weekly.id}`)
                      }}
                    />
                  )
                }
                if (card.kind === 'adaptive' && card.adaptive) {
                  return (
                    <AdaptivePlanCard
                      key={card.key}
                      plan={card.adaptive}
                      isCurrent={isCurrent}
                      daySnapshot={dayByPlanId[card.adaptive.id]}
                      rows={rowsByPlanId[card.adaptive.id]}
                      vocab={vocab}
                      masteryMap={masteryMap}
                      userId={user?.id}
                      loadCalendarRows={() => loadProgress(card.adaptive!.id)}
                      onOpen={() => router.push(`/english/words/adaptive/${card.adaptive!.id}`)}
                    />
                  )
                }
                return null
              })}
            </div>
          )}
        </div>
      </div>
      <div className="mx-auto max-w-[1280px]">
        <MasteryStatusPanel vocab={vocab} masteryMap={masteryMap} panelTitle="全局词汇学习状态" />
      </div>
    </>
  )
}

function PlanWordsButton({ plan, vocab, rows }: {
  plan: WeeklyPlan | AdaptiveWordPlan
  vocab: WordEntry[]
  rows?: AdaptivePlanWordProgress[]
}) {
  const weekly = 'days' in plan
  const label = weekly ? englishPlanDisplayName(plan) : plan.title
  return (
    <AppDialog title="单词列表" description={label} presentation="bottom-drawer"
      compactBottomDrawer centerBottomDrawerOnDesktop
      trigger={
        <Button type="button" size="3" color={weekly ? 'blue' : 'violet'} variant="soft"
          aria-label={`${label}的单词列表`}>
          <List size={16} aria-hidden className="hidden @min-[16rem]:block" />单词列表
        </Button>
      }>
      <SavedPlanWords plan={plan} stageVocab={vocab} rows={rows} />
    </AppDialog>
  )
}

function WeeklyPlanCard({
  plan,
  vocab,
  isCurrent,
  onOpen,
}: {
  plan: WeeklyPlan
  vocab: WordEntry[]
  isCurrent: boolean
  onOpen: () => void
}) {
  const doneDays = plan.days.filter((d) => plan.progress[d.date]?.quizDone === true).length
  const showWeekExpiry = !plan.weekCompletion
  const totalDays = planDayCount(plan)
  const remaining = showWeekExpiry ? daysUntilExpiry(planEndDate(plan)) : 0
  const isExpired = showWeekExpiry && remaining < 0
  const weekEnd = planEndDate(plan)
  const lessonLabel = englishPlanDisplayName(plan)
  const isDailyPlan = plan.planKind === 'daily'

  return (
    <div className={cardShellClass('weekly', isCurrent)}>
      <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
        type="button"
        onClick={onOpen}
        className="min-h-0 min-w-0 flex-1 cursor-pointer rounded-t-[16px] px-4 py-4 text-left"
      >
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-[rgba(245,158,11,.4)] bg-[rgba(245,158,11,.12)] px-2 py-0.5 text-[.62rem] font-extrabold text-[#fbbf24]">
            {isDailyPlan ? '日计划' : '多日计划'}
          </span>
          {isCurrent && (
            <span className="rounded-full border border-[rgba(245,158,11,.55)] bg-[rgba(245,158,11,.22)] px-2 py-0.5 text-[.62rem] font-extrabold text-[#fcd34d] shadow-[0_0_12px_rgba(245,158,11,.25)]">
              当前 · 需练习
            </span>
          )}
          {plan.weekCompletion && (
            <span className="rounded-full border border-[rgba(74,222,128,.35)] bg-[rgba(74,222,128,.1)] px-2 py-0.5 text-[.62rem] font-extrabold text-[#86efac]">
              已结课
            </span>
          )}
        </div>
        <div className="mb-1 text-[1rem] leading-snug font-bold text-[var(--wm-text)]">
          {lessonLabel}
        </div>
        <div className="flex flex-col gap-1 text-[.72rem] text-[var(--wm-text-dim)]">
          <span>
            {isDailyPlan ? fmtDate(plan.weekStart) : `${fmtDate(plan.weekStart)} – ${fmtDate(weekEnd)}`}
          </span>
          <span>
            {doneDays}/{totalDays} 天完成
            {showWeekExpiry && (
              <span className={`ml-2 ${isExpired ? 'text-[#f87171]' : 'text-[#fbbf24]'}`}>
                {isExpired ? `已过期 ${Math.abs(remaining)} 天` : `还剩 ${remaining} 天`}
              </span>
            )}
          </span>
        </div>
      </button>
      <div className="@container mt-auto grid grid-cols-2 items-center gap-2 px-4 pb-4">
        {plan.weekCompletion && plan.id && (
          <Button asChild color="gray" variant="soft" className="col-span-2">
            <Link href={`/english/words/weekly/${plan.id}/report`}>结课报告</Link>
          </Button>
        )}
        <PlanWordsButton plan={plan} vocab={vocab} />
        {plan.id && (
          <Button asChild size="3" color="amber" variant="soft">
            <Link href={`/english/words/weekly/${plan.id}`}>
              开始练习 <span aria-hidden className="hidden @min-[16rem]:inline">→</span>
            </Link>
          </Button>
        )}
      </div>
    </div>
  )
}

function AdaptivePlanCard({
  plan,
  isCurrent,
  daySnapshot,
  rows,
  vocab,
  masteryMap,
  userId,
  loadCalendarRows,
  onOpen,
}: {
  plan: AdaptiveWordPlan
  isCurrent: boolean
  daySnapshot: PlanDaySnapshot | undefined
  rows: AdaptivePlanWordProgress[] | undefined
  vocab: WordEntry[]
  masteryMap: WordMasteryMap
  userId: string | undefined
  loadCalendarRows: () => Promise<AdaptivePlanWordProgress[]>
  onOpen: () => void
}) {
  const [calendarOpen, setCalendarOpen] = useState(false)
  const [unitProgressOpen, setUnitProgressOpen] = useState(false)
  const [calendarRows, setCalendarRows] = useState<AdaptivePlanWordProgress[] | null>(null)
  const [calendarLoading, setCalendarLoading] = useState(false)
  const [calendarError, setCalendarError] = useState<string | null>(null)
  const capsules =
    plan.status === 'active' && daySnapshot && rows
      ? buildDailyWordCapsules(daySnapshot.dailyTask, rows, vocab)
      : []
  const showStudy = capsules.length > 0

  const today = useTodayStr()
  const effectiveCalendarRows = calendarRows ?? rows ?? null
  const calendarSimulation = useMemo(() => {
    if (!effectiveCalendarRows) return null
    const activeRows = effectiveCalendarRows.filter((row) => row.archivedAt == null)
    return simulateAdaptivePlan({
      plan,
      vocab,
      wordKeys: activeRows.map((row) => row.wordKey),
      initialRows: activeRows,
      startDate: today,
      maxDays: 500,
      allCorrect: true,
    })
  }, [effectiveCalendarRows, plan, today, vocab])

  const loadDetailRows = () => {
    if (calendarRows || rows || calendarLoading) return
    setCalendarLoading(true)
    setCalendarError(null)
    void loadCalendarRows()
      .then(setCalendarRows)
      .catch((error) => {
        console.error('[adaptive_word_plan] calendar progress load failed', error)
        setCalendarError('计划日历加载失败，请稍后重试。')
      })
      .finally(() => setCalendarLoading(false))
  }

  const openCalendar = () => {
    setCalendarOpen(true)
    loadDetailRows()
  }

  const openUnitProgress = () => {
    setUnitProgressOpen(true)
    loadDetailRows()
  }

  useEffect(() => {
    if (!unitProgressOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUnitProgressOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [unitProgressOpen])

  return (
    <div className={cardShellClass('adaptive', isCurrent)}>
      <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
        type="button"
        onClick={onOpen}
        className="min-h-0 min-w-0 flex-1 cursor-pointer rounded-t-[16px] px-4 py-4 text-left"
      >
        <div className="mb-2 flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border border-[rgba(139,92,246,.4)] bg-[rgba(139,92,246,.12)] px-2 py-0.5 text-[.62rem] font-extrabold text-[#c4b5fd]">
            自适应计划
          </span>
          {isCurrent && (
            <span className="rounded-full border border-[rgba(139,92,246,.55)] bg-[rgba(139,92,246,.22)] px-2 py-0.5 text-[.62rem] font-extrabold text-[#ddd6fe] shadow-[0_0_12px_rgba(139,92,246,.25)]">
              当前 · 需练习
            </span>
          )}
          <span
            className={`rounded-full border px-2 py-0.5 text-[.62rem] font-extrabold ${
              plan.status === 'completed'
                ? 'border-[rgba(74,222,128,.35)] bg-[rgba(74,222,128,.1)] text-[#86efac]'
                : 'border-[rgba(96,165,250,.35)] bg-[rgba(96,165,250,.1)] text-[#93c5fd]'
            }`}
          >
            {plan.status === 'completed' ? '已完成' : '进行中'}
          </span>
        </div>
        <div className="mb-1 text-[1rem] leading-snug font-bold text-[var(--wm-text)]">
          {plan.title}
        </div>
        <div className="flex flex-col gap-1 text-[.72rem] text-[var(--wm-text-dim)]">
          <span>
            每日新词 {plan.newWordsPerDay} · 复习上限 {plan.reviewCap}
          </span>
          {plan.status === 'active' && daySnapshot && (
            <span>
              已掌握 {daySnapshot.mastered}/{daySnapshot.total} · 今日新学{' '}
              {daySnapshot.dailyTask.activateKeys.length} · 复习{' '}
              {daySnapshot.dailyTask.reviewKeys.length}
            </span>
          )}
        </div>
        {plan.status === 'active' && (
          <div className="mt-2.5">
            {!daySnapshot || !rows ? (
              <div className="text-[.72rem] text-[var(--wm-text-dim)]">加载今日单词…</div>
            ) : capsules.length === 0 ? (
              <div className="text-[.72rem] text-[var(--wm-text-dim)]">今日暂无待练单词</div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {capsules.slice(0, 8).map((capsule) => (
                  <span
                    key={capsule.wordKey}
                    className={`inline-flex items-center rounded-2xl border-[1.5px] px-2 py-0.5 text-[0.78rem] leading-tight font-bold ${CAPSULE_KIND_CLASS[capsule.kind]}`}
                  >
                    <span className="mr-1 text-[.7rem] leading-none">{capsule.boxEmoji}</span>
                    {capsule.word}
                  </span>
                ))}
                {capsules.length > 8 && (
                  <span className="text-[.7rem] font-bold text-[var(--wm-text-dim)]">
                    +{capsules.length - 8}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </button>
      <div className="@container mt-auto grid grid-cols-2 gap-2 px-4 pb-4">
        <Button
          type="button"
          aria-expanded={calendarOpen}
          onClick={openCalendar}
          variant="soft"
          color="gray"
          size="2"
          loading={calendarOpen && calendarLoading}
        >
          批次轨迹
        </Button>
        <Button asChild variant="soft" color="gray" size="2">
          <Link href={`/english/words/adaptive/${plan.id}/preview`}>轨迹预览</Link>
        </Button>
        {showStudy && (
          <Button asChild variant="soft" color="gray" size="2">
            <Link href={`/english/words/adaptive/${plan.id}/practice`}>学习</Link>
          </Button>
        )}
        <Button
          type="button"
          aria-expanded={unitProgressOpen}
          onClick={openUnitProgress}
          variant="soft"
          color="gray"
          size="2"
          className={showStudy ? undefined : 'col-span-2'}
          loading={unitProgressOpen && calendarLoading}
        >
          单元进度
        </Button>
        <PlanWordsButton plan={plan} vocab={vocab} rows={effectiveCalendarRows ?? undefined} />
        <Button asChild variant="solid" color="violet" size="3">
          <Link href={`/english/words/adaptive/${plan.id}`}>
            开始练习 <span aria-hidden className="hidden @min-[16rem]:inline">→</span>
          </Link>
        </Button>
      </div>
      {calendarOpen && userId && (
        <AdaptivePlanCardCalendar
          plan={plan}
          vocab={vocab}
          masteryMap={masteryMap}
          userId={userId}
          trajectoryDays={calendarSimulation?.days ?? []}
          rangeStart={businessDate(plan.createdAt)}
          rangeEnd={
            calendarSimulation?.days.at(-1)?.date ??
            (plan.status === 'completed' ? businessDate(plan.updatedAt) : today)
          }
          onClose={() => setCalendarOpen(false)}
        />
      )}
      {unitProgressOpen && (
        <div
          role="presentation"
          onClick={() => setUnitProgressOpen(false)}
          className="fixed inset-0 z-[280] flex items-end justify-center bg-black/65 p-0 sm:items-center sm:p-5"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${plan.title}单元进度`}
            onClick={(event) => event.stopPropagation()}
            className="animate-pop-in shadow-sticker-lg max-h-[94dvh] w-full max-w-[760px] overflow-y-auto rounded-t-[26px] border border-[rgba(96,165,250,.4)] bg-[#111126] p-3 sm:rounded-[26px] sm:p-5"
          >
            <div className="mb-3 flex items-center justify-between gap-3 px-1">
              <div className="min-w-0 truncate text-[.78rem] font-bold text-[var(--wm-text-dim)]">
                {plan.title}
              </div>
              <IconButton
                type="button"
                autoFocus
                aria-label="关闭单元进度"
                onClick={() => setUnitProgressOpen(false)}
                variant="outline"
                color="gray"
                size="3"
                className="w-9 shrink-0"
              >
                ×
              </IconButton>
            </div>
            {calendarSimulation && effectiveCalendarRows ? (
              <AdaptivePlanUnitProgress
                rows={effectiveCalendarRows.filter((row) => row.archivedAt == null)}
                simulation={calendarSimulation}
              />
            ) : (
              <div className="px-4 py-8 text-center text-sm text-[var(--wm-text-dim)]">
                {calendarError ?? (calendarLoading ? '加载单元进度…' : '暂无单元进度')}
              </div>
            )}
          </div>
        </div>
      )}
      {calendarError && (
        <div className="px-4 pb-3 text-right text-[.68rem] font-bold text-rose-300">
          {calendarError}
        </div>
      )}
    </div>
  )
}
