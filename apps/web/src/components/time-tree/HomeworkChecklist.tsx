'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { Check, CircleMinus, StickerCard, Timer } from '@rosie/ui'
import { Button, Checkbox, Flex, IconButton, SegmentedControl, Switch, Text, Tooltip } from '@rosie/ui/themes'
import { bubbleSubject } from '@/components/tree-demo/garden/model'
import { cycleAvailableFrom, homeworkCycleKey, isCycleHomework } from '@/lib/time-tree/cycleHomework'
import { savedCountFlowerToday, weeklyHomeworkStart } from '@/lib/time-tree/flowers'
import { isTimedTodayHomework, isTodayHomework } from './todayHomework'
import { previewPractice } from '@/lib/time-tree/practicePreview'
import { boardProgressRecorded } from '@/lib/time-tree/homeworkBoardUnits'
import { earnedHomeworkRewards } from '@/lib/time-tree/rewards'
import { dayPlanLabel, pendingPlanDate } from '@/components/homework-board/dailyPlan'
import { useHomeworkDayPlanData } from '@/components/homework-board/useHomeworkDayPlans'
import { isInstantHomework, timeZone, type TreeAction, type TreeData, type WorkStep } from '@/lib/time-tree/types'
import { homeworkCardSummary } from './homeworkCardSummary'
import { availableCourseContent, boardPlanProgress, isDailyCalcHomework, periodicProgressLabel } from './kidStepCopy'
import { StepPanel } from './StepPanel'
import { useSkippedHomework, type SkippedHomeworkStep } from './useSkippedHomework'
import type { TreeController } from './useTimeTree'

const monthDay = new Intl.DateTimeFormat('zh-CN', { timeZone, month: 'long', day: 'numeric' })
const yearMonthDay = new Intl.DateTimeFormat('zh-CN', { timeZone, year: 'numeric', month: 'long', day: 'numeric' })
const weekday = new Intl.DateTimeFormat('zh-CN', { timeZone, weekday: 'short' })
const subjectTone = { english: 'sky', math: 'violet', chinese: 'peach', life: 'mint' } as const

type QuickAction = 'complete' | 'skip'

function canQuickAct(step: WorkStep, today: string) {
  if (step.start || step.end || step.skipped || !step.planned) return false
  if (step.subject === 'life') return step.scheduled === today
  return !homeworkCycleKey(step) || cycleAvailableFrom(step) <= today
}

function taskOrder(step: WorkStep) {
  return step.end ? 2 : step.start ? 0 : 1
}

export default function HomeworkChecklist({ api, tree, onFinished, onRewards }: {
  api: TreeController
  tree: TreeData
  onFinished: (step: WorkStep) => void
  onRewards: (steps: WorkStep[]) => void
}) {
  const { steps, today } = tree
  const [view, setView] = useState<'today' | 'pending' | 'skipped'>('today')
  const [showHabits, setShowHabits] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set())
  const [saving, setSaving] = useState<{ action: QuickAction; batch: boolean } | { action: 'unskip'; batch: false; id: string } | null>(null)
  const [feedback, setFeedback] = useState<{ text: string; error?: true } | null>(null)
  const submitting = useRef(false)
  const activeFilter = useRef<HTMLButtonElement>(null)
  const batchToolbar = useRef<HTMLDivElement>(null)
  const listId = useId()
  const { plans, homework: { data: homework }, loading: isLoading } = useHomeworkDayPlanData(tree)
  const templates = useMemo(() => new Map(homework.map(item => [item.id, item])), [homework])
  const skipped = useSkippedHomework(api)
  const skippedGroups = useMemo(() => {
    const groups = new Map<string, { step: SkippedHomeworkStep; firstDay: string; lastDay: string; parts: number }>()
    for (const step of skipped.steps) {
      const day = step.planned ?? step.scheduled
      const group = groups.get(step.occurrence)
      if (group) {
        group.parts++
        if (day < group.firstDay) group.firstDay = day
        if (day > group.lastDay) group.lastDay = day
      } else groups.set(step.occurrence, { step, firstDay: day, lastDay: day, parts: 1 })
    }
    return [...groups.values()].sort((a, b) => b.lastDay.localeCompare(a.lastDay) || a.step.id.localeCompare(b.step.id))
  }, [skipped.steps])
  const { todaySteps, extraPractice, pendingSteps, runningOccurrences, pendingPartCounts } = useMemo(() => {
    const runningOccurrences = new Set<string>()
    const pendingPartCounts = new Map<string, number>()
    for (const step of steps) {
      if (step.end || step.skipped) continue
      if (step.start) runningOccurrences.add(step.occurrence)
      pendingPartCounts.set(step.occurrence, (pendingPartCounts.get(step.occurrence) ?? 0) + 1)
    }
    return {
      todaySteps: steps.filter(step => isTodayHomework(step, today, plans, showHabits))
        .sort((a, b) => taskOrder(a) - taskOrder(b)),
      extraPractice: steps.filter(step => savedCountFlowerToday(step, today) && step.planned && step.planned <= today &&
        !plans.get(step.id)?.days.has(today)),
      pendingSteps: steps.flatMap(step => {
        if (step.subject === 'life' || step.skipped || step.end) return []
        const cycle = isCycleHomework(step)
        if (cycle && step.deadline >= today) return []
        const plan = plans.get(step.id)
        const day = plan ? pendingPlanDate(plan) : cycle ? step.deadline : step.planned
        return day && day < today ? [{ step, day }] : []
      }).sort((a, b) => a.day.localeCompare(b.day)),
      runningOccurrences,
      pendingPartCounts,
    }
  }, [steps, today, showHabits, plans])

  const cards = (view === 'today' ? todaySteps.map(step => ({ step, day: today })) : view === 'pending' ? pendingSteps : []).map(({ step, day }) => {
    const eligible = canQuickAct(step, today)
    const plan = plans.get(step.id)
    const unitIds = plan?.days.get(day)?.available ?? []
    return { step, day, unitIds, canComplete: eligible && (plan ? unitIds.length > 0 : !step.periodic && !step.flowers),
      canSkip: eligible && !runningOccurrences.has(step.occurrence) }
  })
  const selected = cards.filter(({ step, canComplete, canSkip }) => selectedIds.has(step.id) && (canComplete || canSkip))
  const selectedSteps = selected.map(card => card.step)
  const canCompleteSelected = selected.length > 0 && selected.every(card => card.canComplete)
  const canSkipSelected = selected.length > 0 && selected.every(card => card.canSkip)
  const hasSelectedSplit = selectedSteps.some(step => (pendingPartCounts.get(step.occurrence) ?? 0) > 1)
  const busy = api.busy || !!saving
  const detail = steps.find(step => step.id === detailId)
  const detailPlan = detail && plans.get(detail.id)
  const detailDay = cards.find(card => card.step.id === detailId)?.day ?? today
  const emptyMessage = view === 'pending' ? '没有待办作业。'
    : showHabits ? '今天没有排入作业。' : '今天没有学科作业。'

  function cardButtonId(id: string) {
    return `${listId}-${id}`
  }

  function restoreFocus(id?: string) {
    requestAnimationFrame(() => {
      const target = (id ? document.getElementById(cardButtonId(id)) : batchToolbar.current) ?? activeFilter.current
      target?.focus({ preventScroll: true })
    })
  }

  async function undoSkip(step: SkippedHomeworkStep) {
    if (busy || submitting.current) return
    submitting.current = true
    setSaving({ action: 'unskip', batch: false, id: step.id })
    setFeedback(null)
    try {
      const result = await api.run({ kind: 'unskip', id: step.id })
      setFeedback(result ? { text: `已撤销「${step.name}」的不做标记。` }
        : { text: `「${step.name}」撤销失败，请重试。`, error: true })
    } finally {
      submitting.current = false
      setSaving(null)
      restoreFocus(step.id)
    }
  }

  function skipDate(day: string) {
    return (day.slice(0, 4) === today.slice(0, 4) ? monthDay : yearMonthDay).format(new Date(`${day}T12:00:00Z`))
  }

  async function save(targets: WorkStep[], action: QuickAction, batch = false) {
    if (busy || submitting.current || !targets.length) return
    submitting.current = true
    setSaving({ action, batch })
    setFeedback(null)
    const targetIds = new Set(targets.map(step => step.id))
    const processed = new Set<string>()
    const rewards: WorkStep[] = []
    try {
      for (const step of targets) {
        if (processed.has(step.id)) continue
        const kind = action === 'skip' ? 'skip' : step.subject === 'life' || isInstantHomework(step) ? 'pop' : 'completeUntimed'
        const unitIds = action === 'complete' ? cards.find(card => card.step.id === step.id)?.unitIds : undefined
        const command: TreeAction = unitIds?.length ? { kind: 'boardProgress', id: step.id, boardProgress: { unitIds, complete: true } } : { kind, id: step.id }
        const before = api.getCommittedScene()?.tree ?? tree
        const result = await api.run(command)
        const saved = result?.steps.find(item => item.id === step.id)
        const recorded = result && saved && (unitIds?.length
          ? boardProgressRecorded(saved, result.steps.filter(peer => peer.occurrence === step.occurrence), unitIds, true)
          : action === 'skip' ? saved.skipped : saved.end)
        if (!result || !saved || !recorded) {
          const progress = batch ? `已处理 ${processed.size}/${targets.length} 项。` : ''
          setFeedback({ text: `${progress}「${step.name}」保存失败，请重试。`, error: true })
          return
        }
        const affectedIds = action === 'skip' ? result.steps
          .filter(item => item.occurrence === step.occurrence && item.skipped).map(item => item.id) : [step.id]
        for (const id of affectedIds) {
          if (targetIds.has(id)) processed.add(id)
        }
        setSelectedIds(current => {
          const next = new Set(current)
          for (const id of affectedIds) next.delete(id)
          return next
        })
        if (action === 'complete') rewards.push(...earnedHomeworkRewards(before, result, step.occurrence))
      }
      if (batch) {
        setFeedback({ text: action === 'complete' ? `已记录 ${processed.size} 项作业的完成进度。` : `已标记 ${processed.size} 项作业不用做。` })
      }
    } finally {
      if (rewards.length) onRewards(rewards)
      submitting.current = false
      setSaving(null)
      restoreFocus(batch ? undefined : targets[0].id)
    }
  }

  return (
    <>
      <Flex align="center" gap={{ initial: '2', sm: '3' }} className="min-w-0 overflow-x-auto px-0.5 py-1 whitespace-nowrap">
        <SegmentedControl.Root size={{ initial: '1', sm: '2' }} className="shrink-0" aria-label="作业清单" value={view} disabled={busy}
          onValueChange={value => {
            if ((value === 'today' || value === 'pending' || value === 'skipped') && value !== view) {
              setView(value)
              setSelectedIds(new Set())
              setFeedback(null)
            }
          }}>
          <SegmentedControl.Item value="today" ref={view === 'today' ? activeFilter : undefined}>今日作业</SegmentedControl.Item>
          <SegmentedControl.Item value="pending" ref={view === 'pending' ? activeFilter : undefined}>
            待办作业 {pendingSteps.length}
          </SegmentedControl.Item>
          <SegmentedControl.Item value="skipped" ref={view === 'skipped' ? activeFilter : undefined}>
            不做 {!skipped.loading && !skipped.error && skippedGroups.length}
          </SegmentedControl.Item>
        </SegmentedControl.Root>
        {view === 'today' && (
          <Flex asChild align="center" gap="2" flexShrink="0">
            <label>
              <Switch aria-label="显示习惯" checked={showHabits} disabled={busy} onCheckedChange={checked => {
                setShowHabits(checked)
                if (!checked) {
                  setSelectedIds(current => {
                    const next = new Set(current)
                    for (const step of todaySteps) {
                      if (step.subject === 'life') next.delete(step.id)
                    }
                    return next
                  })
                }
              }} />
              <Text size="2">显示习惯</Text>
            </label>
          </Flex>
        )}
        {(selected.length > 0 || saving?.batch) && (
          <Flex ref={batchToolbar} tabIndex={-1} align="center" gap="2" className="ml-auto shrink-0"
            role="group" aria-label="批量处理作业">
            <Text size="2" role="status">已选 {selected.length} 项</Text>
            <Button type="button" size={{ initial: '1', sm: '2' }} color="green" disabled={busy || !canCompleteSelected}
              loading={saving?.batch && saving.action === 'complete'} onClick={() => void save(selectedSteps, 'complete', true)}>
              批量完成
            </Button>
            <Button type="button" size={{ initial: '1', sm: '2' }} variant="soft" color="gray" disabled={busy || !canSkipSelected}
              loading={saving?.batch && saving.action === 'skip'} onClick={() => void save(selectedSteps, 'skip', true)}>
              批量不用做
            </Button>
          </Flex>
        )}
      </Flex>
      {selected.length > 0 && !busy && (
        <>
          {!canCompleteSelected && <Text size="2" color="gray">所选含需在详情完成的作业。</Text>}
          {!canSkipSelected && <Text size="2" color="gray">所选含无法标记「不用做」的作业。</Text>}
          {canSkipSelected && hasSelectedSplit && <Text size="2" color="gray">对拆分作业标记「不用做」会处理本次所有未完成分段。</Text>}
        </>
      )}
      {feedback && !detail && <Text size="2" color={feedback.error ? 'red' : 'green'} role={feedback.error ? 'alert' : 'status'}>
        {feedback.text}{feedback.error && api.message && ` ${api.message}`}
      </Text>}
      {!feedback && !saving && !detail && api.message && <Text size="2" color="red" role="alert">{api.message}</Text>}
      {view === 'skipped' ? <>
        <Text size="2" color="gray">仅显示最近 7 天标记为不做的作业。</Text>
        {skipped.error ? <Flex align="center" gap="2" wrap="wrap">
          <Text size="2" color="red" role="alert">{skipped.error}</Text>
          <Button type="button" size="1" variant="soft" disabled={busy || skipped.loading} onClick={skipped.retry}>重试</Button>
        </Flex> : skipped.loading && <Text size="2" color="gray" role="status">正在读取不做的作业…</Text>}
        {skippedGroups.length > 0 ? (
          <ul aria-label="不做的作业" className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-3">
            {skippedGroups.map(({ step, firstDay, lastDay, parts }) => (
              <StickerCard as="li" key={step.occurrence} tone={subjectTone[step.subject]} size="none" elevation="sm" radius="md"
                className="flex min-w-0 items-center justify-between gap-2 p-3">
                <Flex direction="column" gap="1" minWidth="0">
                  <Text size="3" weight="bold" className="wrap-anywhere">{step.name}</Text>
                  <Text size="2" color="gray">
                    {bubbleSubject(step).label} · 排期 <time dateTime={firstDay}>{skipDate(firstDay)}</time>
                    {lastDay !== firstDay && <> 至 <time dateTime={lastDay}>{skipDate(lastDay)}</time></>}
                    {parts > 1 && ` · ${parts} 个分段`}
                  </Text>
                </Flex>
                <Button type="button" size="2" variant="soft" className="shrink-0" id={cardButtonId(step.id)}
                  aria-label={`撤销不做，${step.name}，${skipDate(firstDay)}`} disabled={busy}
                  loading={saving?.action === 'unskip' && saving.id === step.id} onClick={() => void undoSkip(step)}>撤销不做</Button>
              </StickerCard>
            ))}
          </ul>
        ) : !skipped.loading && !skipped.error && <Text size="2" color="gray">没有标记为不做的作业。</Text>}
      </> : cards.length > 0 ? (
        <ul aria-label={view === 'today' ? '今日作业' : '待办作业'}
          className="grid min-w-0 grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))] gap-3">
          {cards.map(({ step, day, canComplete, canSkip }) => {
            const plan = plans.get(step.id)
            const slice = plan?.days.get(day)
            const complete = slice ? slice.done === slice.total : !!step.end
            const selectable = canComplete || canSkip
            const parts = pendingPartCounts.get(step.occurrence) ?? 0
            const skipLabel = parts > 1 ? `本次作业未完成的 ${parts} 段都不用做` : '本次作业不用做'
            const date = new Date(`${day}T12:00:00Z`)
            const duration = plan ? dayPlanLabel(plan, day, today) : step.periodic ? periodicProgressLabel(step) : boardPlanProgress(step, tree.steps)?.label ??
              `${weeklyHomeworkStart(step) ? '周目标' : '预计'} ${step.minutes} 分钟`
            const template = templates.get(step.occurrence.split('/')[0])
            const preview = availableCourseContent(step, previewPractice(tree, step, template), today)
            const canTime = view === 'today' && !isLoading && !runningOccurrences.size &&
              isTimedTodayHomework(step, today, plans) && !isDailyCalcHomework(step, preview, template)
            const summary = homeworkCardSummary(preview, step.scheduled)
            const words = summary?.wordGroups[0]
            const content = summary?.labels[0] || [words?.scope, words?.words.slice(0, 3).join('、')].filter(Boolean).join('，') ||
              step.notes.trim() || step.planNote?.trim()
            return (
              <StickerCard as="li" key={step.id} tone={subjectTone[step.subject]} size="none" elevation="sm" radius="md" interactive
                className="flex min-w-0 items-start gap-1 p-2">
                <label className={`grid size-10 shrink-0 place-items-center ${selectable && !busy ? 'cursor-pointer' : 'cursor-default'}`}>
                  <Checkbox size="3" checked={selectable && selectedIds.has(step.id)} disabled={busy || !selectable}
                    aria-label={`选择${step.name}，${monthDay.format(date)}`}
                    onCheckedChange={checked => setSelectedIds(current => {
                      const next = new Set(current)
                      if (checked === true) next.add(step.id)
                      else next.delete(step.id)
                      return next
                    })} />
                </label>
                {/* native-ok: 多行卡片正文有独立详情入口，悬停反馈由 StickerCard 提供。 */}
                <button type="button" id={cardButtonId(step.id)}
                  aria-haspopup="dialog" disabled={busy} onClick={() => setDetailId(step.id)}
                  className="flex min-h-10 min-w-0 flex-1 cursor-pointer flex-col items-stretch self-stretch rounded-xl px-1.5 py-1 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-8)] disabled:cursor-default">
                  <Text as="span" size="3" weight="bold" className="block wrap-anywhere">
                    {step.name}{step.start && !step.end && (step.pausedAt ? ' · 已暂停' : ' · 🍅 计时中')}
                  </Text>
                  <Text as="span" size="2" color="gray" className="block wrap-anywhere">
                    <time dateTime={day}>{monthDay.format(date)}（{weekday.format(date)}）</time> · {duration}
                  </Text>
                  {content && <Text as="span" size="2" color="gray" className="line-clamp-2 wrap-anywhere">
                    {bubbleSubject(step).label} · {content}
                  </Text>}
                </button>
                {(complete || canTime || canComplete || canSkip) && <Flex align="center" gap="1" className="shrink-0 pt-1">
                  {canTime && <Tooltip content="开始番茄计时">
                    <IconButton type="button" size="2" variant="ghost" color="tomato" disabled={busy}
                      aria-label={`开始番茄计时：${step.name}`} className="size-8" style={{ boxSizing: 'border-box', margin: 0 }}
                      onClick={() => {
                        setDetailId(step.id)
                        void api.run({ kind: 'start', id: step.id }, api.revision)
                      }}>
                      <Timer size={19} aria-hidden="true" />
                    </IconButton>
                  </Tooltip>}
                  {complete && <span className="grid size-8 place-items-center text-[var(--green-11)]" role="img" aria-label={step.end ? '已完成' : '当日已完成'}>
                    <Check size={19} aria-hidden="true" />
                  </span>}
                  {canComplete && <Tooltip content={plan ? '完成当日计划量' : '完成'}>
                    <IconButton type="button" size="2" variant="ghost" color="green" disabled={busy}
                      aria-label={`完成${step.name}${plan ? '当日计划量' : ''}`} className="size-8" style={{ boxSizing: 'border-box', margin: 0 }} onClick={() => void save([step], 'complete')}>
                      <Check size={19} aria-hidden="true" />
                    </IconButton>
                  </Tooltip>}
                  {canSkip && <Tooltip content={skipLabel}>
                    <IconButton type="button" size="2" variant="ghost" color="gray" disabled={busy}
                      aria-label={`${step.name}，${skipLabel}`} className="size-8" style={{ boxSizing: 'border-box', margin: 0 }} onClick={() => void save([step], 'skip')}>
                      <CircleMinus size={19} aria-hidden="true" />
                    </IconButton>
                  </Tooltip>}
                </Flex>}
              </StickerCard>
            )
          })}
        </ul>
      ) : (
        <Text size="2" color="gray">{emptyMessage}</Text>
      )}
      {view === 'today' && extraPractice.length > 0 && <Flex gap="2" wrap="wrap" aria-label="今天已收工的作业">
        {extraPractice.map(step => <Button key={step.id} type="button" size="2" variant="soft" disabled={busy}
          id={cardButtonId(step.id)} onClick={() => setDetailId(step.id)}>再做一次 · {step.name}</Button>)}
      </Flex>}
      {detail && <StepPanel key={detail.id} api={api} step={detail} select={setDetailId} close={() => {
        setDetailId(null)
        restoreFocus(detail.id)
      }} onFinished={onFinished} planLabel={detailPlan && !detail.skipped ? dayPlanLabel(detailPlan, detailDay, today) : undefined}
        planDate={detailPlan ? detailDay : undefined} planUnitIds={detailPlan?.days.get(detailDay)?.unitIds} homework />}
    </>
  )
}
