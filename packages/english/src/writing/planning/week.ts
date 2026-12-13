import { getWeekStart, shiftCalendarDay } from '@rosie/core/calendar'
import type { Grade } from '../types'

export interface WritingPlan {
  week_start: string
  grade: Grade
  goals: number[]
  revision: number
}

export const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export function writingMonday(date: string) {
  return getWeekStart(date, 1)
}

// A date occurs once per completed lesson, including multiple lessons on one day.
export function writingProgress(plan: WritingPlan, dates: string[]) {
  const days = plan.goals.map((goal, index) => {
    const date = shiftCalendarDay(plan.week_start, index)
    const count = dates.filter(value => value === date).length
    return { date, goal, count, remaining: Math.max(0, goal - count), done: goal > 0 && count >= goal }
  })
  return {
    days,
    scheduled: days.filter(day => day.goal > 0).length,
    checked: days.filter(day => day.done).length,
  }
}
