import type { TimetableData, TimetableOccurrence, TimetablePreferences, TimetableRule, CourseOccurrence } from './types'
import type { CourseRule, HomeworkTimeRange, HomeworkTimeScope, HomeworkTimeSettings, RuleInput } from './types'
import { atTime, dateAfter } from './time'

export const DEFAULT_TIMETABLE_PREFERENCES: TimetablePreferences = { week_start: 1, show_weekends: true, start_hour: 7, end_hour: 22, hour_height: 64, hour12: false, show_teacher: true, show_location: true, default_reminder_minutes: 10 }
const DAY_MS = 86400000
type ScheduleRule = Omit<TimetableRule, 'id' | 'user_id' | 'course_id' | 'start_time' | 'end_time'>
const dayNumber = (date: string) => Math.floor(Date.parse(`${date}T00:00:00Z`) / DAY_MS)
const monday = (date: string) => dayNumber(date) - (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7
export function ruleOccursOn(rule: ScheduleRule, date: string): boolean {
  if (date < rule.valid_from || (rule.valid_until && date > rule.valid_until) || (rule.disabled_from && date >= rule.disabled_from)) return false
  if (new Date(`${date}T00:00:00Z`).getUTCDay() !== rule.weekday) return false
  const anchor = rule.anchor_date || rule.valid_from
  if (rule.recurrence === 'once') return date === anchor
  const week = Math.floor((monday(date) - monday(anchor)) / 7)
  if (week < 0) return false
  return rule.recurrence === 'weeks' ? (rule.teaching_weeks || []).includes(week + 1) : week % (rule.interval_weeks || 1) === 0
}

function hasOccurrenceFrom(rule: ScheduleRule, from: string): boolean {
  const start = from < rule.valid_from ? rule.valid_from : from
  const anchor = rule.anchor_date || rule.valid_from
  if (rule.recurrence === 'once') return anchor >= start && ruleOccursOn(rule, anchor)

  const anchorWeek = monday(anchor)
  const weekdayOffset = (rule.weekday + 6) % 7
  // Use the same Monday-based week numbers as ruleOccursOn.
  const firstWeek = Math.max(0, Math.ceil((dayNumber(start) - anchorWeek - weekdayOffset) / 7))
  if (!Number.isFinite(firstWeek)) return false

  const occursInWeek = (week: number) => {
    const date = new Date((anchorWeek + week * 7 + weekdayOffset) * DAY_MS)
    return ruleOccursOn(rule, date.toISOString().slice(0, 10))
  }
  if (rule.recurrence === 'weeks')
    return (rule.teaching_weeks ?? []).some((week) => week - 1 >= firstWeek && occursInWeek(week - 1))

  const interval = rule.interval_weeks || 1
  return occursInWeek(Math.ceil(firstWeek / interval) * interval)
}

export function automaticCourseEffectiveDate(
  rules: readonly ScheduleRule[],
  preferred: string,
  today: string,
): string | null {
  const canApplyFrom = (date: string) =>
    !rules.some(
      (rule) =>
        rule.recurrence === 'once' &&
        (!rule.disabled_from || rule.disabled_from > date) &&
        (!rule.valid_until || rule.valid_until >= date) &&
        (rule.anchor_date || rule.valid_from) < date,
    ) && rules.some((rule) => hasOccurrenceFrom(rule, date))

  if (preferred > today && canApplyFrom(preferred)) return preferred
  return canApplyFrom(today) ? today : null
}

export function previewCourseDates(rules: RuleInput[], from: string, to: string): string[] {
  if (from > to || dayNumber(to) - dayNumber(from) > 3660) return []
  const dates: string[] = []
  for (let date = from; date <= to; date = dateAfter(date, 1)) if (rules.some(rule => ruleOccursOn(rule, date))) dates.push(date)
  return dates
}

/** Calendar browsing is pure: no RPC, occurrence writes or task generation. */
export function previewOccurrences(data: Pick<TimetableData, 'courses' | 'exceptions'> & { rules: (TimetableRule | CourseRule)[] }, from: string, to: string): TimetableOccurrence[] {
  if (from > to || dayNumber(to) - dayNumber(from) > 3660) return []
  const result = new Map<string, TimetableOccurrence>()
  const exceptions = new Map(data.exceptions.map(e => [`${e.rule_id}:${e.original_date}`, e]))
  const inRange = (start: string, end: string) => +new Date(end) > +new Date(atTime(from, '00:00')) && +new Date(start) < +new Date(atTime(dateAfter(to, 1), '00:00'))
  for (const rule of data.rules) {
    if (rule.start_time == null || rule.end_time == null) continue
    if (data.courses.find(c => c.id === rule.course_id)?.archived_at) continue
    const dates = new Set<string>()
    for (let d = from; d <= to; d = dateAfter(d, 1)) if (ruleOccursOn(rule, d)) dates.add(d)
    for (const e of data.exceptions) if (e.rule_id === rule.id && ruleOccursOn(rule, e.original_date) && e.starts_at && e.ends_at && inRange(e.starts_at, e.ends_at)) dates.add(e.original_date)
    for (const d of dates) {
      const key = `${rule.id}:${d}`, e = exceptions.get(key)
      const starts_at = e?.starts_at || atTime(d, rule.start_time), ends_at = e?.ends_at || atTime(d, rule.end_time)
      const value: TimetableOccurrence = { id: `preview:${key}`, user_id: rule.user_id, course_id: rule.course_id, rule_id: rule.id, original_date: d, starts_at, ends_at, status: e?.cancelled ? 'cancelled' : 'scheduled' }
      if (inRange(value.starts_at, value.ends_at)) result.set(key, value)
    }
  }
  return [...result.values()].sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at) || a.id.localeCompare(b.id))
}

const defaultHomeworkTime: HomeworkTimeRange = { start: '18:00', end: '21:30' }
const clockTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export function isHomeworkTimeRange(range: HomeworkTimeRange | undefined): range is HomeworkTimeRange {
  return !!range && typeof range.start === 'string' && typeof range.end === 'string' &&
    clockTime.test(range.start) && clockTime.test(range.end) && range.start < range.end
}

type HomeworkTimetable = Parameters<typeof previewOccurrences>[0] & Partial<Pick<TimetableData, 'preferences'>>

export function homeworkTimeRange(data: Partial<Pick<TimetableData, 'preferences'>>, date: string): HomeworkTimeRange {
  const settings = data.preferences?.[0]?.settings.homework_time
  const day = settings?.days?.[date]
  if (isHomeworkTimeRange(day)) return day
  const defaults = settings?.defaults ?? {}
  const effective = Object.keys(defaults).sort().reverse().find(from => from <= date && isHomeworkTimeRange(defaults[from]))
  return effective ? defaults[effective] : defaultHomeworkTime
}

export function withHomeworkTimeRange(
  settings: HomeworkTimeSettings | undefined, date: string, range: HomeworkTimeRange, scope: HomeworkTimeScope,
): HomeworkTimeSettings {
  if (scope === 'today') return { ...settings, days: { ...settings?.days, [date]: range } }
  const earlier = (ranges: HomeworkTimeSettings['defaults']) =>
    Object.fromEntries(Object.entries(ranges ?? {}).filter(([from]) => from < date))
  return { defaults: { ...earlier(settings?.defaults), [date]: range }, days: earlier(settings?.days) }
}

/** Beijing homework availability after clipping class and travel intervals to the window. */
export function homeworkAvailabilityWindows(data: HomeworkTimetable, date: string) {
  const range = homeworkTimeRange(data, date)
  const start = Date.parse(atTime(date, range.start))
  const end = Date.parse(atTime(date, range.end))
  const minute = 60_000
  const courses = new Map(data.courses.map(course => [course.id, course]))
  const occupied = previewOccurrences(data, dateAfter(date, -1), dateAfter(date, 1))
    .filter(occurrence => occurrence.status !== 'cancelled')
    .flatMap(occurrence => {
      const course = courses.get(occurrence.course_id)
      if (!course) return []
      const from = Math.max(start, Date.parse(occurrence.starts_at) - (course.travel_outbound_minutes ?? 0) * minute)
      const to = Math.min(end, Date.parse(occurrence.ends_at) + (course.travel_return_minutes ?? 0) * minute)
      return from < to ? [{ from, to }] : []
    })
    .sort((a, b) => a.from - b.from)
  const windows: { from: number; to: number }[] = []
  let through = start
  for (const { from, to } of occupied) {
    if (through < from) windows.push({ from: through, to: from })
    through = Math.max(through, to)
  }
  if (through < end) windows.push({ from: through, to: end })
  return windows
}

export function homeworkAvailabilityMinutes(data: HomeworkTimetable, date: string): number {
  const availableMs = homeworkAvailabilityWindows(data, date).reduce((total, { from, to }) => total + to - from, 0)
  return Math.floor(availableMs / 60_000)
}
export function recurrenceLabel(rule: Omit<TimetableRule, 'id' | 'user_id' | 'course_id' | 'start_time' | 'end_time'>): string {
  if (rule.recurrence === 'once') return '仅一次'
  if (rule.recurrence === 'weeks') return `第 ${(rule.teaching_weeks || []).join('、')} 周`
  return (rule.interval_weeks || 1) === 1 ? '每周' : `每隔 ${(rule.interval_weeks || 1) - 1} 周`
}
export type PositionedOccurrence<T extends CourseOccurrence = CourseOccurrence> = { occurrence: T; column: number; columns: number }
export function layoutOccurrences<T extends CourseOccurrence>(occurrences: T[]): PositionedOccurrence<T>[] {
  const sorted = occurrences.filter(o => o.status !== 'cancelled').slice().sort((a, b) => +new Date(a.starts_at) - +new Date(b.starts_at))
  const output: PositionedOccurrence<T>[] = []
  let group: PositionedOccurrence<T>[] = [], ends: number[] = [], groupEnd = 0
  const flush = () => { for (const item of group) item.columns = ends.length; output.push(...group); group = []; ends = [] }
  for (const occurrence of sorted) {
    const start = +new Date(occurrence.starts_at), end = +new Date(occurrence.ends_at)
    if (start >= groupEnd) flush()
    let column = ends.findIndex(e => e <= start)
    if (column < 0) column = ends.length
    ends[column] = end; groupEnd = Math.max(group.length ? groupEnd : 0, end)
    group.push({ occurrence, column, columns: 1 })
  }
  flush(); return output
}
export function timetableStats(occurrences: CourseOccurrence[]) {
  const active = occurrences.filter(o => o.status !== 'cancelled')
  const conflicts = active.filter((o, index) => active.some((p, other) => other !== index && +new Date(o.starts_at) < +new Date(p.ends_at) && +new Date(p.starts_at) < +new Date(o.ends_at))).length
  return { courses: new Set(active.map(o => o.course_id)).size, occurrences: active.length, minutes: active.reduce((n, o) => n + (+new Date(o.ends_at) - +new Date(o.starts_at)) / 60000, 0), conflicts }
}
