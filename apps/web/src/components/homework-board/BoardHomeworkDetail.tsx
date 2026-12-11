'use client'

import { useState, type ReactNode } from 'react'
import { homeworkPeriod, type Homework } from '@rosie/tasks'
import { AppDialog } from '@rosie/ui'
import { Button, Flex, Text } from '@rosie/ui/themes'
import BubbleTaskIcon from '@/components/tree-demo/garden/BubbleTaskIcon'
import HomeworkContentPanel from '@/components/time-tree/HomeworkContentPanel'
import HomeworkReadingScope, { HomeworkReadingAction } from '@/components/time-tree/HomeworkReadingScope'
import { StepPanel, TreeWait } from '@/components/time-tree/StepPanel'
import { treeDates, useTreeHistory, type TreeController } from '@/components/time-tree/useTimeTree'
import { previewPeriodicHomeworkPlan, previewPeriodicPractice, usesPeriodicHomework } from '@/lib/time-tree/periodicHomework'
import { homeworkCardWindow, homeworkContentRows, previewHomeworkPractice } from '@/lib/time-tree/practicePreview'
import type { WorkStep } from '@/lib/time-tree/types'
import { dayPlanLabel } from './dailyPlan'
import { useHomeworkDayPlans } from './useHomeworkDayPlans'

function pickStep(steps: WorkStep[]) {
  return steps.find(step => step.start && !step.end) ??
    steps.find(step => !step.end && !step.skipped) ?? steps.find(step => step.practice) ?? steps[0]
}

export default function BoardHomeworkDetail({ api, homework, date, planDate, planMinutes, cellSummary, boardStepId, allowSkip, actions, onClose }: {
  api: TreeController
  homework?: Homework
  date: string
  planDate?: string
  planMinutes?: number
  cellSummary?: string
  boardStepId?: string
  allowSkip: boolean
  actions: ReactNode
  onClose: () => void
}) {
  const [selectedStep, select] = useState<string>()
  // The tree schedules habits as daily occurrences regardless of the original template cycle.
  const schedule: Homework | undefined = homework?.subject === 'life'
    ? { ...homework, cycle: 'daily', include_weekends: true, practice_binding: null }
    : homework
  const period = schedule && homeworkPeriod(schedule, date)
  const custom = schedule?.cycle === 'custom' && !!schedule.completion_mode
  const history = useTreeHistory(api, period && date <= period.end
    ? custom ? [date, period.start, period.end] : treeDates(period.start, period.end) : [date])
  const tree = history.tree
  const plans = useHomeworkDayPlans(planDate ? tree : null)
  const window = tree && schedule ? homeworkCardWindow({ ...tree, today: date }, schedule) : null
  const peers = homework ? tree?.steps.filter(step => step.occurrence.startsWith(`${homework.id}/`)) ?? [] : []
  const originalStep = boardStepId ? tree?.steps.find(item => item.id === boardStepId)
    : pickStep(peers.filter(item => item.occurrence === window?.occurrence)) ?? pickStep(peers.filter(item => item.scheduled === date))
  const step = tree?.steps.find(item => item.id === selectedStep) ?? originalStep

  if (step && tree) {
    const plan = plans.get(step.id)
    const openedFromCell = step.id === originalStep?.id
    const scheduledDate = openedFromCell ? planDate : undefined
    return <StepPanel key={step.id} api={history} step={step} select={select} close={onClose}
      onFinished={onClose} allowSkip={allowSkip} planDate={scheduledDate} planMinutes={openedFromCell ? planMinutes : undefined}
      planUnitIds={scheduledDate ? plan?.days.get(scheduledDate)?.unitIds : undefined}
      planLabel={[openedFromCell && cellSummary, plan && scheduledDate && !step.skipped && dayPlanLabel(plan, scheduledDate, tree.today)]
        .filter(Boolean).join(' · ') || undefined}
      extraActions={openedFromCell ? actions : undefined} />
  }

  const binding = schedule?.practice_binding
  const activeOccurrence = binding && !binding.progression && binding.rows.length
    ? tree?.practiceProgress?.[binding.key]?.activeOccurrence : null
  const waitingForPrevious = !!activeOccurrence && activeOccurrence !== window?.occurrence
  const content = tree && window && schedule && date >= tree.today && (period && usesPeriodicHomework(schedule)
    ? custom ? previewPeriodicPractice(tree, schedule, period) : previewPeriodicHomeworkPlan(tree, schedule, period)?.practice
    : !waitingForPrevious && previewHomeworkPractice(tree, binding, window.practiceDay, window.occurrence))

  const preview = <AppDialog open title={homework?.name ?? '作业详情'} icon={homework && <BubbleTaskIcon subject={homework.subject} />}
    presentation="bottom-drawer" compactBottomDrawer centerBottomDrawerOnDesktop
    onOpenChange={open => { if (!open) onClose() }}>
    {!tree ? <TreeWait api={history} /> : <Flex direction="column" gap="3">
      <Text size="2" color="gray">原计划 {date}</Text>
      {cellSummary && <Text size="2" color="gray">{cellSummary}</Text>}
      {planMinutes !== undefined && <Text size="2" color="gray">当日预计 {planMinutes} 分钟</Text>}
      {homework?.notes && <Text className="whitespace-pre-wrap break-words">{homework.notes}</Text>}
      {content ? <HomeworkContentPanel name={content.name} row={content.row} href={content.href}
        items={content.items} exhausted={content.exhausted} scheduledDate={window?.practiceDay} />
        : <Text size="2" color="gray">{date < tree.today ? '未找到该日期的作业记录。'
          : waitingForPrevious ? '等待上次作业完成。' : '这项作业暂无已排定的练习内容。'}</Text>}
    </Flex>}
    <Flex justify="end" gap="2" mt="3" wrap="wrap">
      <HomeworkReadingAction />
      {actions}
      <Button variant="soft" onClick={onClose}>关闭</Button>
    </Flex>
  </AppDialog>
  return <HomeworkReadingScope rows={homeworkContentRows(content || null)}>{preview}</HomeworkReadingScope>
}
