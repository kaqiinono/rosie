import type { PracticeBinding, PracticeProgression } from './practiceEntries'
import { EMPTY_HOMEWORK, HOMEWORK_CYCLES, homeworkIncludesWeekends, validateHomework } from './homework'
import { homeworkDateAt, homeworkDayCount, homeworkOccurrenceWindow, homeworkPeriod, nextHomeworkDate, shiftHomeworkDate, WEEKLY_HOMEWORK_ORDINAL, type HomeworkSchedule } from './homeworkSchedule'
import { periodCourseGroups } from './periodCourseGroups'

const DAY = 86400000
const dateNumber = (day: string) => Date.parse(`${day}T00:00:00Z`)

export function defaultPracticeProgression(day: string, periodic = false): PracticeProgression {
  return { enabled: true, mode: periodic ? 'weekly' : 'daily', amount: 1, weekday: 1, anchorDate: day, skipWeekends: false }
}

export function validatePracticeProgression(rule: PracticeProgression): void {
  const amount = rule.amount ?? 1
  if (!Number.isSafeInteger(amount) || amount < 1) throw new Error('推进数量须为正整数。')
  const date = dateNumber(rule.anchorDate)
  if (typeof rule.enabled !== 'boolean' || typeof rule.skipWeekends !== 'boolean' ||
    !['daily', 'weekly', 'homework'].includes(rule.mode) || !Number.isInteger(rule.weekday) || rule.weekday < 0 || rule.weekday > 6 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(rule.anchorDate) || !Number.isFinite(date) || new Date(date).toISOString().slice(0, 10) !== rule.anchorDate) {
    throw new Error('课程推进设置无效，请重新设置。')
  }
  if (rule.mode === 'homework') {
    const schedule = rule.schedule
    if (!schedule || !Object.hasOwn(HOMEWORK_CYCLES, schedule.cycle) ||
      validateHomework({ ...EMPTY_HOMEWORK, ...schedule, name: '课程排期' }) ||
      (schedule.cycle === 'weekly' && [schedule.start_weekday, schedule.end_weekday].some(
        day => day == null || !Number.isInteger(day) || day < 0 || day > 6)) ||
      [schedule.start_date, schedule.end_date].some(day => day != null &&
        (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isFinite(dateNumber(day)) ||
          new Date(dateNumber(day)).toISOString().slice(0, 10) !== day))) {
      throw new Error('作业排期无效，请重新保存作业。')
    }
  }
}

/** Count recurrence windows, never executions or the mutable planned date. */
function homeworkOffset(schedule: HomeworkSchedule, anchor: string, day: string, occurrence?: string): number {
  const includeWeekends = homeworkIncludesWeekends(schedule)
  const [, cycle, periodStart, ordinalText] = occurrence?.split('/') ?? []
  if (cycle === schedule.cycle && /^\d{4}-\d{2}-\d{2}$/.test(periodStart ?? '')) {
    const period = homeworkPeriod(schedule, periodStart)
    const ordinal = Number(ordinalText)
    if (period && period.start === periodStart && Number.isInteger(ordinal) && ordinal >= 0 && ordinal < period.count) {
      day = homeworkOccurrenceWindow(period, includeWeekends, ordinal).start
    }
  }
  let count = 0
  let cursor = anchor
  if (schedule.start_date && schedule.start_date > cursor) cursor = schedule.start_date
  while (cursor <= day) {
    if (schedule.end_date && cursor > schedule.end_date) break
    const period = homeworkPeriod(schedule, cursor)
    if (!period) { cursor = shiftHomeworkDate(cursor, 1); continue }
    for (let ordinal = 0; ordinal < period.count; ordinal++) {
      const { start, end } = homeworkOccurrenceWindow(period, includeWeekends, ordinal)
      // Saving halfway through a window keeps its current occurrence as the first group.
      if (end >= anchor && start <= day) count++
    }
    if (period.end >= day) break
    cursor = schedule.cycle === 'weekly'
      ? shiftHomeworkDate(period.start, 7)
      : shiftHomeworkDate(period.end, 1)
  }
  return Math.max(0, count - 1)
}

function calendarPracticeOffset(rule: PracticeProgression, day: string): number {
  let anchor = dateNumber(rule.anchorDate)
  if (rule.skipWeekends) {
    while ([0, 6].includes(new Date(anchor).getUTCDay())) anchor += DAY
  }
  const days = Math.max(0, Math.floor((dateNumber(day) - anchor) / DAY))
  if (!Number.isFinite(days)) throw new Error('课程日期无效。')
  const weekday = new Date(anchor).getUTCDay()
  if (rule.mode === 'weekly') {
    const firstAdvance = ((rule.weekday - weekday + 6) % 7) + 1
    const firstDay = new Date(anchor + firstAdvance * DAY).toISOString().slice(0, 10)
    const advance = (dateNumber(nextHomeworkDate(firstDay, !rule.skipWeekends)) - anchor) / DAY
    return days < advance ? 0 : 1 + Math.floor((days - advance) / 7)
  }
  if (!rule.skipWeekends) return days
  let offset = Math.floor(days / 7) * 5
  for (let i = 1; i <= days % 7; i++) {
    if (![0, 6].includes((weekday + i) % 7)) offset++
  }
  return offset
}

/** The first batch opens at the start. Later weekly batches open on the chosen weekday. */
export function customHomeworkBatchDate(first: string, rule: PracticeProgression | undefined, batch: number, includeWeekends = !rule?.skipWeekends) {
  first = nextHomeworkDate(first, includeWeekends)
  if (batch === 0) return first
  if (!rule?.enabled || rule.mode === 'homework') return null
  if (rule.mode === 'daily') return homeworkDateAt(first, batch, includeWeekends)
  const weekday = new Date(dateNumber(first)).getUTCDay()
  const untilNext = (rule.weekday - weekday + 6) % 7 + 1
  return nextHomeworkDate(shiftHomeworkDate(first, untilNext + (batch - 1) * 7), includeWeekends)
}

function availableCalendarBatches(schedule: HomeworkSchedule, rule: PracticeProgression, end: string): number {
  const includeWeekends = homeworkIncludesWeekends(schedule)
  if (schedule.cycle === 'custom' && includeWeekends) {
    if (rule.mode === 'weekly') {
      // Repeating seven-day windows cannot skip a weekly advance.
      const last = homeworkPeriod(schedule, end)!
      const lastStart = shiftHomeworkDate(last.start, Math.floor((last.count - 1) * last.span / last.count))
      return calendarPracticeOffset(rule, lastStart) + 1
    }
    if ((schedule.times_per_cycle ?? schedule.times_per_week ?? 0) >= 7) return calendarPracticeOffset(rule, end) + 1
  }
  let batches = 0
  let day = rule.anchorDate
  while (day <= end) {
    const period = homeworkPeriod(schedule, day)
    if (!period) break
    for (let ordinal = 0; ordinal < period.count; ordinal++) {
      const { start, end: last } = homeworkOccurrenceWindow(period, includeWeekends, ordinal)
      if (last < day) continue
      const offset = calendarPracticeOffset(rule, nextHomeworkDate(start < day ? day : start, includeWeekends))
      // Calendar progression can skip a batch when homework is scheduled less often.
      // Size the initial consecutive batches so no items fall into that gap.
      if (offset > batches) return batches
      if (offset < batches) continue
      batches++
    }
    if (period.end >= end) break
    day = shiftHomeworkDate(period.end, 1)
  }
  return batches
}

export type PracticeAmountCalculation = { remaining: number; batches: number | null; amount: number; calendarDays?: number }

export function practiceAmountCalculation(binding: PracticeBinding, schedule: HomeworkSchedule, today: string): PracticeAmountCalculation | null {
  const rule = binding.progression
  if (!rule?.enabled || !binding.startId || validateHomework({ ...EMPTY_HOMEWORK, ...schedule, name: '课程排期' })) return null
  if ([schedule.start_date, schedule.end_date].some(day => day && !Number.isFinite(dateNumber(day)))) return null

  const singleCustom = schedule.cycle === 'custom' && !!schedule.completion_mode
  const groups = schedule.completion_mode && !singleCustom ? periodCourseGroups(binding.rows, binding.startId) : null
  const start = groups
    ? groups.findIndex(group => group.rows.some(row => row.id === binding.startId))
    : binding.rows.findIndex(row => row.id === binding.startId)
  if (start < 0) return null
  const remaining = (groups?.length ?? binding.rows.length) - start
  if (schedule.cycle === 'daily') return { remaining, batches: null, amount: 1 }
  const includeWeekends = homeworkIncludesWeekends(schedule)
  const anchor = nextHomeworkDate(schedule.start_date && schedule.start_date > today ? schedule.start_date : today, includeWeekends)
  let period = homeworkPeriod(schedule, anchor)
  if (schedule.cycle === 'weekly' && period && anchor > period.end) {
    period = homeworkPeriod(schedule, shiftHomeworkDate(period.start, 7))
  }
  if (!period) return null

  const end = schedule.cycle === 'custom' ? schedule.end_date! : period.end
  let batches = 1
  if (singleCustom) {
    const next = customHomeworkBatchDate(anchor, rule, 1, includeWeekends)
    if (rule.mode === 'daily') batches = homeworkDayCount(anchor, end, includeWeekends)
    else if (next && next <= end) batches += 1 + Math.floor((dateNumber(end) - dateNumber(next)) / (7 * DAY))
  } else if (groups) {
    if (rule.mode === 'weekly') {
      const firstWeek = Math.max(0, Math.floor((dateNumber(anchor) - dateNumber(period.start)) / (7 * DAY)))
      batches = Math.ceil(period.span / 7) - firstWeek
    }
  } else if (rule.mode === 'homework') {
    batches = 0
    for (let window: ReturnType<typeof homeworkPeriod> = period; window;) {
      for (let ordinal = 0; ordinal < window.count; ordinal++) {
        if (homeworkOccurrenceWindow(window, includeWeekends, ordinal).end >= anchor) batches++
      }
      if (window.end >= end) break
      window = homeworkPeriod(schedule, shiftHomeworkDate(window.end, 1))
    }
  } else if (schedule.cycle !== 'weekly') {
    batches = availableCalendarBatches(schedule, { ...rule, anchorDate: anchor, skipWeekends: !includeWeekends }, end)
  }
  batches = Math.max(1, batches)
  const calculation: PracticeAmountCalculation = { remaining, batches, amount: Math.ceil(remaining / batches) }
  if (schedule.cycle === 'custom' && rule.mode === 'daily') {
    calculation.calendarDays = homeworkDayCount(anchor, end, includeWeekends)
  }
  return calculation
}

export function suggestedPracticeAmount(binding: PracticeBinding, schedule: HomeworkSchedule, today: string): number | undefined {
  const rule = binding.progression
  if (!rule?.enabled || rule.amountSource !== 'auto') return rule?.amount
  return practiceAmountCalculation(binding, schedule, today)?.amount ?? 1
}

/** Pure date resolution: previews, generation and execution agree without consuming a cursor. */
export function scheduledPracticeRow(binding: PracticeBinding, day: string, occurrence?: string) {
  const rule = binding.progression
  if (!rule) throw new Error('尚未设置课程推进方式。')
  validatePracticeProgression(rule)
  if (!Number.isFinite(dateNumber(day))) throw new Error('课程日期无效。')
  let offset = 0
  let batches = 1
  if (rule.enabled && rule.mode === 'homework') {
    const schedule = rule.schedule!
    const [id, cycle, periodStart, ordinal] = occurrence?.split('/') ?? []
    const week = schedule.cycle === 'weekly' && cycle === 'weekly' && ordinal === WEEKLY_HOMEWORK_ORDINAL &&
      /^\d{4}-\d{2}-\d{2}$/.test(periodStart ?? '') ? homeworkPeriod(schedule, periodStart) : null
    if (week && week.start === periodStart) {
      // Keep the same consecutive groups that the former per-week subdivisions assigned.
      const first = Array.from({ length: week.count }, (_, index) => index).find(index =>
        homeworkOccurrenceWindow(week, homeworkIncludesWeekends(schedule), index).end >= rule.anchorDate)
      if (first !== undefined) {
        offset = homeworkOffset(schedule, rule.anchorDate, day, [id, cycle, periodStart, first].join('/'))
        batches = week.count - first
      }
    } else {
      offset = homeworkOffset(schedule, rule.anchorDate, day, occurrence)
    }
  } else if (rule.enabled) {
    offset = calendarPracticeOffset(rule, day)
  }
  if (!binding.rows.length) return { row: null, rows: [], exhausted: false }
  const start = binding.rows.findIndex((row) => row.id === binding.startId)
  if (start < 0) throw new Error('课程开始项不存在，请重新选择。')
  const amount = rule.amount ?? 1
  const first = start + offset * amount
  const rows = binding.rows.slice(first, first + amount * batches)
  return { row: rows[0] ?? null, rows, exhausted: rows.length === 0 }
}
