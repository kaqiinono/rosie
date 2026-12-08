import { homeworkIncludesWeekends, type Homework } from './homework'

export const WEEKLY_HOMEWORK_ORDINAL = 'week'

/** The recurrence fields frozen with an occurrence-based course rule. */
export type HomeworkSchedule = Pick<Homework,
  'cycle' | 'completion_mode' | 'include_weekends' | 'schedule_include_weekends' | 'times_per_week' | 'times_per_cycle' |
  'start_weekday' | 'end_weekday' | 'start_date' | 'end_date'>

const diff = (a: string, b: string) => Math.round((Date.parse(a) - Date.parse(b)) / 86400000)
export const shiftHomeworkDate = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10)

const weekdayOf = (day: string) => new Date(`${day}T12:00Z`).getUTCDay()

export function isHomeworkWeekend(day: string) {
  const weekday = weekdayOf(day)
  return weekday === 0 || weekday === 6
}

export function nextHomeworkDate(day: string, includeWeekends: boolean) {
  if (includeWeekends || !isHomeworkWeekend(day)) return day
  return shiftHomeworkDate(day, weekdayOf(day) === 6 ? 2 : 1)
}

export function lastHomeworkDate(day: string, includeWeekends: boolean) {
  if (includeWeekends || !isHomeworkWeekend(day)) return day
  return shiftHomeworkDate(day, weekdayOf(day) === 6 ? -1 : -2)
}

export function homeworkDayCount(start: string, end: string, includeWeekends: boolean) {
  const days = Math.max(0, diff(end, start) + 1)
  if (includeWeekends) return days
  const first = weekdayOf(start)
  let count = Math.floor(days / 7) * 5
  for (let offset = 0; offset < days % 7; offset++) {
    const weekday = (first + offset) % 7
    if (weekday !== 0 && weekday !== 6) count++
  }
  return count
}

/** Zero-based working-day offset from the first eligible day. */
export function homeworkDateAt(start: string, offset: number, includeWeekends: boolean) {
  if (includeWeekends) return shiftHomeworkDate(start, offset)
  const first = nextHomeworkDate(start, false)
  return shiftHomeworkDate(first, offset + 2 * Math.floor((weekdayOf(first) - 1 + offset) / 5))
}

export function homeworkOccurrenceWindow(period: { start: string; end: string; count: number }, includeWeekends: boolean,
  ordinal: number, count = period.count) {
  const days = homeworkDayCount(period.start, period.end, includeWeekends)
  return {
    start: homeworkDateAt(period.start, Math.floor(ordinal * days / count), includeWeekends),
    end: homeworkDateAt(period.start, Math.max(Math.floor(ordinal * days / count), Math.floor((ordinal + 1) * days / count) - 1), includeWeekends),
  }
}

export function homeworkScheduleSnapshot(input: HomeworkSchedule): HomeworkSchedule {
  return {
    cycle: input.cycle,
    ...(input.completion_mode ? { completion_mode: input.completion_mode } : {}),
    include_weekends: input.include_weekends ?? true,
    ...(input.schedule_include_weekends != null && homeworkIncludesWeekends(input) !==
      homeworkIncludesWeekends({ ...input, schedule_include_weekends: null })
      ? { schedule_include_weekends: input.schedule_include_weekends } : {}),
    // A periodic homework has one occurrence per window. Its repetition goal lives on the template.
    times_per_week: input.completion_mode && input.cycle === 'weekly' ? 1 : input.times_per_week,
    times_per_cycle: input.completion_mode && input.cycle !== 'weekly' && input.cycle !== 'custom' ? 1 : input.times_per_cycle,
    start_weekday: input.start_weekday,
    end_weekday: input.end_weekday,
    start_date: input.start_date,
    end_date: input.end_date,
  }
}

/** Shared by garden generation and course selection; counts use identical windows. */
export function homeworkPeriod(t: HomeworkSchedule, day: string) {
  const weekday = weekdayOf(day)
  const includeWeekends = homeworkIncludesWeekends(t)
  if (t.cycle === 'daily' && !includeWeekends && isHomeworkWeekend(day)) return null
  let start = day
  let span = 1
  let count = 1
  if (t.cycle === 'weekly') {
    start = shiftHomeworkDate(day, -((weekday - t.start_weekday! + 7) % 7))
    span = ((t.end_weekday! - t.start_weekday! + 7) % 7) + 1
    count = t.times_per_week!
  } else if (t.cycle === 'monthly') {
    start = day.slice(0, 7) + '-01'
    span = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate()
    count = t.times_per_cycle!
  } else if (t.cycle !== 'daily') {
    const anchor = t.start_date!
    if (day < anchor || (t.end_date && day > t.end_date)) return null
    if (t.cycle === 'custom' && t.completion_mode && t.end_date) {
      return { start: anchor, end: t.end_date, span: diff(t.end_date, anchor) + 1, count: 1 }
    }
    span = t.cycle === 'custom' ? 7 : t.cycle === 'biweekly' ? 14 : 21
    start = shiftHomeworkDate(anchor, Math.floor(diff(day, anchor) / span) * span)
    if (t.end_date) span = Math.min(span, diff(t.end_date, start) + 1)
    count = t.times_per_cycle ?? t.times_per_week!
  }
  const end = shiftHomeworkDate(start, span - 1)
  return { start, end, count: Math.min(count, homeworkDayCount(start, end, includeWeekends)), span }
}
