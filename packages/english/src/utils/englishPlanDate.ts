import type { WeeklyPlan } from '@rosie/core'

export type DatedEnglishPlan = Pick<WeeklyPlan, 'id' | 'weekStart' | 'days' | 'planKind'>

const beijingDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' })

export function englishPlanToday(now = new Date()): string {
  return beijingDate.format(now)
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
