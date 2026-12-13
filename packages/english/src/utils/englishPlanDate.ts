import { businessDate } from '@rosie/core/calendar'
import type { WeeklyPlan } from '@rosie/core'

export type DatedEnglishPlan = Pick<WeeklyPlan, 'id' | 'weekStart' | 'days' | 'planKind'>

export function englishPlanToday(now = new Date()): string {
  return businessDate(now)
}

export function englishPlanDayCompleted(
  plan: Pick<WeeklyPlan, 'days' | 'wordKinds' | 'progress' | 'practice'>, date: string,
): boolean {
  const words = plan.days.find(day => day.date === date)?.newWordKeys
  const progress = plan.progress[date]
  if (!words?.length || !progress) return false
  if (!plan.practice) return progress.quizDone === true
  return words.some(key => plan.wordKinds?.[key] !== 'preview')
    ? progress.consolidateDone === true
    : progress.previewDone === true
}

export function weeklyPlanForDate<Plan extends DatedEnglishPlan>(
  plans: readonly Plan[],
  date: string,
): Plan | undefined {
  let multiDayPlan: Plan | undefined
  for (const plan of plans) {
    if (!plan.id || !plan.days.some(day => day.date === date && day.newWordKeys.length > 0)) continue
    if (plan.planKind === 'daily') return plan
    if (!multiDayPlan || plan.weekStart > multiDayPlan.weekStart) multiDayPlan = plan
  }
  return multiDayPlan
}
