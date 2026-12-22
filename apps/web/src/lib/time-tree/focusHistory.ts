import { clock, dayOf, type WorkStep } from './types'

export const FOCUS_HISTORY_LIMIT = 80

export type FocusReceipt = {
  id: string
  taskTitle: string
  dateKey: string
  timeLabel: string
  minutes: number | null
  tomatoes: number
}

export type FocusArchive = { dates: string[]; receipts: FocusReceipt[] }

export type FinishedWork = Pick<WorkStep, 'id' | 'name' | 'start' | 'end' | 'tomatoes'> & { elapsedMs?: number | null }

/** One award per saved step. A flower assignment's final receipt includes earlier sessions. */
export function focusReceipt(step: FinishedWork): FocusReceipt | undefined {
  if (!step.end || !step.tomatoes || step.tomatoes <= 0) return
  const dateKey = dayOf(step.end)
  const time = step.end.length > 10 ? ' ' + clock(step.end).slice(0, 5) : ''
  const duration = step.elapsedMs || (step.start ? Date.parse(step.end) - Date.parse(step.start) : null)
  return {
    id: 'homework:' + step.id, taskTitle: step.name, dateKey, timeLabel: dateKey.slice(5) + time,
    minutes: duration === null ? null : Math.ceil(Math.max(0, duration) / 60_000),
    tomatoes: step.tomatoes,
  }
}

export function newestFocusFirst(a: Pick<FocusReceipt, 'dateKey' | 'timeLabel'>, b: Pick<FocusReceipt, 'dateKey' | 'timeLabel'>) {
  return b.dateKey.localeCompare(a.dateKey) || b.timeLabel.localeCompare(a.timeLabel)
}
