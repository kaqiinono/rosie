import type { HomeworkDayPlans } from '../homework-board/dailyPlan'
import { cycleAvailableFrom, homeworkCycleKey, taskLeafDay } from '@/lib/time-tree/cycleHomework'
import { isWeeklyPartialReceipt, savedCountFlowerToday } from '@/lib/time-tree/flowers'
import type { WorkStep } from '@/lib/time-tree/types'

export function isTodayHomework(step: WorkStep, today: string, plans: HomeworkDayPlans, showHabits = false) {
  if (step.skipped || isWeeklyPartialReceipt(step) || (!showHabits && step.subject === 'life')) return false
  if (step.start && !step.end) return true
  const plan = plans.get(step.id)
  if (plan) return plan.days.has(today)
  return !!step.planned && taskLeafDay(step, today) === today && !savedCountFlowerToday(step, today)
}

export function isTimedTodayHomework(step: WorkStep, today: string, plans: HomeworkDayPlans) {
  if (step.end || step.minutes <= 0 || !isTodayHomework(step, today, plans)) return false
  if (step.start) return true
  if (!step.planned || (homeworkCycleKey(step) && cycleAvailableFrom(step) > today) ||
    (step.flowers?.availableFrom && step.flowers.availableFrom > today)) return false
  const day = plans.get(step.id)?.days.get(today)
  return !day || day.done < day.total && day.available.length > 0
}

export function timedTodayHomework(steps: WorkStep[], today: string, plans: HomeworkDayPlans) {
  return steps.filter(step => isTimedTodayHomework(step, today, plans))
    .sort((a, b) => Number(!!b.start) - Number(!!a.start) || a.priority.localeCompare(b.priority))
}
