import type { FormalBoardSeed } from './formalPlan'

type Unit = NonNullable<FormalBoardSeed['tasks'][number]['quantityUnit']>
type DayPlan = { total: number; done: number; minutes: number; doneMinutes: number; available: string[]; unitIds: string[]; unit: Unit }
type StepPlan = { unit: Unit; total: number; done: number; days: Map<string, DayPlan> }
export type HomeworkDayPlans = Map<string, StepPlan>

/** Use the same effective dates and unit receipts as the homework board. */
export function homeworkDayPlans({ tasks }: FormalBoardSeed): HomeworkDayPlans {
  const result: HomeworkDayPlans = new Map()
  for (const task of tasks) {
    if (task.optional) continue
    for (const cell of task.cells) {
      const unit = task.quantityUnit ?? (task.mode === 'duration' ? 'm' : '项')
      const plan: StepPlan = result.get(cell.boardStepId) ?? { unit, total: 0, done: 0, days: new Map() }
      result.set(cell.boardStepId, plan)
      const completed = new Set(cell.boardCompleted)
      const available = new Set(cell.boardAvailable)
      for (const id of cell.boardUnits) {
        const date = cell.boardSchedule?.[id]?.date ?? cell.date
        const day: DayPlan = plan.days.get(date) ?? { unit, total: 0, done: 0, minutes: 0, doneMinutes: 0, available: [], unitIds: [] }
        plan.days.set(date, day)
        day.unitIds.push(id)
        day.total++
        plan.total++
        day.minutes += cell.minutesPerUnit
        if (completed.has(id)) {
          plan.done++
          day.done++
          day.doneMinutes += cell.minutesPerUnit
        } else if (available.has(id)) day.available.push(id)
      }
    }
  }
  return result
}

export function pendingPlanDate(plan: StepPlan, today?: string) {
  const current = today ? plan.days.get(today) : undefined
  if (current && current.done < current.total) return today
  return [...plan.days].filter(([, day]) => day.done < day.total).map(([date]) => date).sort()[0]
}

export function dayPlanLabel(plan: StepPlan, date: string, today: string) {
  const day = plan.days.get(date)
  const time = date === today ? '今日' : '当日'
  const remaining = `总余 ${plan.total - plan.done}${plan.unit}`
  return day ? `${time} ${day.done}/${day.total}${day.unit} · ${remaining}` : `${time}无排期 · ${remaining}`
}
