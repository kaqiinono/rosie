import { useMemo, useState } from 'react'
import { dayPlanLabel } from '../homework-board/dailyPlan'
import { useHomeworkDayPlanData } from '../homework-board/useHomeworkDayPlans'
import { isDailyCalcHomework } from '../time-tree/kidStepCopy'
import { timedTodayHomework } from '../time-tree/todayHomework'
import { useTimeTree } from '../time-tree/useTimeTree'
import { previewPractice } from '@/lib/time-tree/practicePreview'
import { homeworkTomatoRoundCount } from '@/lib/time-tree/rewards'
import { growthDiary } from '@/lib/time-tree/growthDiary'
import { dayOf, type WorkStep } from '@/lib/time-tree/types'

export function useTomatoHomework() {
  const api = useTimeTree()
  const { tree } = api
  const { plans, homework, loading, error, retry } = useHomeworkDayPlanData(tree)
  const [detailId, select] = useState<string | null>(null)
  const active = tree?.steps.find(step => step.start && !step.end && !step.skipped && step.minutes > 0 && step.subject !== 'life')
  const data = useMemo(() => {
    if (!tree) return { items: [], diary: null, earned: 0 }
    const items = timedTodayHomework(tree.steps, tree.today, plans).map(step => {
      const plan = plans.get(step.id)
      const day = plan?.days.get(tree.today)
      const minutes = day && day.done < day.total ? Math.ceil(day.minutes - day.doneMinutes - 1e-9) : step.minutes
      return {
        step, minutes, rounds: homeworkTomatoRoundCount(minutes),
        label: plan && day ? dayPlanLabel(plan, tree.today, tree.today) : undefined,
      }
    })
    const diary = growthDiary(tree)
    // 自由专注已包含在计时器的 dailyStats 内，此处只合计作业收获。
    const earned = tree.steps.reduce((sum, step) => step.subject !== 'life' && !step.skipped &&
      step.end && dayOf(step.end) === tree.today ? sum + (step.tomatoes ?? 0) : sum, 0)
    return { items, diary, earned }
  }, [tree, plans])

  function start(step: WorkStep) {
    if (!tree || api.busy || active) return
    const template = homework.data.find(item => item.id === step.occurrence.split('/')[0])
    if (isDailyCalcHomework(step, step.practice ?? previewPractice(tree, step, template), template)) {
      select(step.id)
      return
    }
    void api.run({ kind: 'start', id: step.id }, api.revision)
  }

  function toggle() {
    if (!active?.start || api.busy) return
    void api.run({ kind: active.pausedAt ? 'resume' : 'pause', id: active.id, start: active.start }, api.revision)
  }

  const detail = tree?.steps.find(step => step.id === detailId)
  const plan = detail && plans.get(detail.id)
  const day = tree && plan?.days.get(tree.today)
  return {
    ...data, api, active, start, toggle, select, detail,
    detailProps: tree && day && plan ? {
      planLabel: dayPlanLabel(plan, tree.today, tree.today), planDate: tree.today,
      planMinutes: Math.ceil(day.minutes), planUnitIds: day.unitIds,
    } : {},
    loading: api.isLoading || loading,
    message: api.message || (error ? '今日作业读取失败，请重试。' : ''),
    retry() {
      api.retry()
      retry()
    },
  }
}

export type TomatoHomework = ReturnType<typeof useTomatoHomework>
