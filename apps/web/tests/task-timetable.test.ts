import { describe, expect, it } from 'vitest'
import { automaticCourseEffectiveDate, DEFAULT_TIMETABLE_PREFERENCES, homeworkAvailabilityMinutes, homeworkAvailabilityWindows, layoutOccurrences, previewOccurrences, ruleOccursOn, timetableStats, withHomeworkTimeRange } from '../../../packages/tasks/src/timetable'
import { atTime } from '../../../packages/tasks/src/time'
import type { CourseOccurrence, TimetableCourse, TimetableData, TimetableRule } from '../../../packages/tasks/src/types'

const course: TimetableCourse = { id: 'english', user_id: 'u', name: '英语', subject: 'english', created_at: atTime('2026-10-01', '08:00') }
const rule: TimetableRule = { id: 'r1', user_id: 'u', course_id: course.id, weekday: 5, start_time: '10:00', end_time: '10:45', valid_from: '2026-10-23', valid_until: null, recurrence: 'weekly', interval_weeks: 2, anchor_date: '2026-10-19' }
const data = (rules: TimetableRule[] = [rule]): Pick<TimetableData, 'courses' | 'rules' | 'exceptions'> => ({ courses: [course], rules, exceptions: [] })
const occurrence = (id: string, start: string, end: string, status: CourseOccurrence['status'] = 'scheduled'): CourseOccurrence => ({ id, user_id: 'u', course_id: course.id, rule_id: rule.id, original_date: '2026-10-23', starts_at: atTime('2026-10-23', start), ends_at: atTime('2026-10-23', end), status })

describe('timetable recurrence and identity', () => {
  it('falls back to today when the preferred date is after the last scheduled class', () => {
    const bounded = { ...rule, valid_until: '2026-11-08' }
    expect(automaticCourseEffectiveDate([bounded], '2026-11-05', '2026-11-01')).toBe('2026-11-05')
    expect(automaticCourseEffectiveDate([bounded], '2026-11-07', '2026-11-01')).toBe('2026-11-01')
    expect(automaticCourseEffectiveDate([bounded], '2026-11-08', '2026-11-07')).toBeNull()
  })

  it('checks teaching weeks, one-off dates, and disabled rules when selecting an effective date', () => {
    const teaching = { ...rule, recurrence: 'weeks' as const, teaching_weeks: [3, 6] }
    expect(automaticCourseEffectiveDate([teaching], '2026-11-10', '2026-11-01')).toBe('2026-11-10')
    expect(automaticCourseEffectiveDate([{ ...teaching, disabled_from: '2026-11-06' }], '2026-11-10', '2026-11-01')).toBeNull()
    const single = { ...rule, recurrence: 'once' as const, anchor_date: '2026-11-06' }
    expect(automaticCourseEffectiveDate([rule, single], '2026-11-07', '2026-11-01')).toBe('2026-11-01')
  })

  it('anchors alternating weeks and includes both validity boundaries', () => {
    expect(ruleOccursOn(rule, '2026-10-23')).toBe(true)
    expect(ruleOccursOn(rule, '2026-10-30')).toBe(false)
    expect(ruleOccursOn({ ...rule, valid_until: '2026-11-06' }, '2026-11-06')).toBe(true)
    expect(ruleOccursOn({ ...rule, valid_until: '2026-11-06' }, '2026-11-20')).toBe(false)
  })

  it('interprets teaching week numbers relative to the anchor across New Year', () => {
    const specific = { ...rule, weekday: 1, valid_from: '2026-12-28', anchor_date: '2026-12-28', recurrence: 'weeks' as const, teaching_weeks: [1, 3, 6] }
    expect(ruleOccursOn(specific, '2026-12-28')).toBe(true)
    expect(ruleOccursOn(specific, '2027-01-04')).toBe(false)
    expect(ruleOccursOn(specific, '2027-01-11')).toBe(true)
    expect(ruleOccursOn(specific, '2027-02-01')).toBe(true)
  })

  it('shows a moved occurrence in its actual date range and keeps its original identity', () => {
    const moved = data()
    moved.exceptions = [{ id: 'e', user_id: 'u', rule_id: rule.id, original_date: '2026-10-23', cancelled: false, starts_at: atTime('2026-11-02', '11:00'), ends_at: atTime('2026-11-02', '11:45') }]
    expect(previewOccurrences(moved, '2026-10-23', '2026-10-23')).toEqual([])
    const result = previewOccurrences(moved, '2026-11-02', '2026-11-02')
    expect(result).toHaveLength(1)
    expect(result[0].original_date).toBe('2026-10-23')
  })

  it('places overlapping courses beside each other and ignores cancelled busy lanes', () => {
    const items = [occurrence('one', '08:00', '08:45'), occurrence('two', '08:00', '09:00'), occurrence('cancelled', '08:00', '10:00', 'cancelled'), occurrence('three', '09:00', '10:00')]
    const layout = layoutOccurrences(items)
    expect(layout).toHaveLength(3)
    expect(layout.slice(0, 2).map(item => item.column)).toEqual([0, 1])
    expect(layout.slice(0, 2).every(item => item.columns === 2)).toBe(true)
    expect(layout[2].columns).toBe(1)
    expect(timetableStats(items)).toEqual({ courses: 1, occurrences: 3, minutes: 165, conflicts: 2 })
  })
})

// The production regression here is passing date-only rules into atTime/grid layout.
it('excludes flexible rules from calendars while retaining their recurrence', () => {
 const flexible = { ...rule, kind: 'flexible' as const, start_time: null, end_time: null }
 expect(ruleOccursOn(flexible, '2026-10-23')).toBe(true)
 expect(previewOccurrences({ ...data(), rules: [flexible] }, '2026-10-23', '2026-10-23')).toEqual([])
})

it('clips outbound and return travel and merges overlaps in the homework window', () => {
  const date = '2026-10-23'
  const commute = { ...course, travel_outbound_minutes: 20, travel_return_minutes: 30 }
  const first = { ...rule, start_time: '17:30', end_time: '19:00' }
  const second = { ...rule, id: 'r2', start_time: '19:40', end_time: '20:00' }
  const late = { ...rule, id: 'r3', start_time: '21:10', end_time: '21:40' }
  expect(homeworkAvailabilityMinutes({ ...data([first]), courses: [commute] }, date)).toBe(120)
  expect(homeworkAvailabilityMinutes({ ...data([first, second, late]), courses: [commute] }, date)).toBe(20)
  const cancelled = { id: 'e', user_id: 'u', rule_id: first.id, original_date: date, cancelled: true, starts_at: null, ends_at: null }
  expect(homeworkAvailabilityMinutes({ ...data([first]), courses: [commute], exceptions: [cancelled] }, date)).toBe(210)
})

it('keeps the two evening gaps on either side of class and travel', () => {
  const date = '2026-10-23'
  const commute = { ...course, travel_outbound_minutes: 20, travel_return_minutes: 30 }
  const lesson = { ...rule, start_time: '18:50', end_time: '19:40' }
  expect(homeworkAvailabilityWindows({ ...data([lesson]), courses: [commute] }, date)).toEqual([
    { from: Date.parse(atTime(date, '18:00')), to: Date.parse(atTime(date, '18:30')) },
    { from: Date.parse(atTime(date, '20:10')), to: Date.parse(atTime(date, '21:30')) },
  ])
})

it('uses a one-day homework window to clip class and travel without changing tomorrow', () => {
  const date = '2026-10-23'
  const homework_time = withHomeworkTimeRange(undefined, date, { start: '18:45', end: '20:30' }, 'today')
  const schedule = {
    ...data([{ ...rule, start_time: '19:00', end_time: '19:30' }]),
    courses: [{ ...course, travel_outbound_minutes: 30, travel_return_minutes: 15 }],
    preferences: [{ id: 'p', user_id: 'u', settings: { ...DEFAULT_TIMETABLE_PREFERENCES, homework_time } }],
  }
  expect(homeworkAvailabilityMinutes(schedule, date)).toBe(45)
  expect(homeworkAvailabilityMinutes(schedule, '2026-10-24')).toBe(210)
})

it('applies a new default from today and keeps earlier defaults and overrides', () => {
  let homework_time = withHomeworkTimeRange(undefined, '2026-10-20', { start: '19:00', end: '21:00' }, 'all')
  homework_time = withHomeworkTimeRange(homework_time, '2026-10-21', { start: '20:00', end: '21:00' }, 'today')
  homework_time = withHomeworkTimeRange(homework_time, '2026-10-23', { start: '20:30', end: '21:00' }, 'today')
  homework_time = withHomeworkTimeRange(homework_time, '2026-10-23', { start: '17:00', end: '21:00' }, 'all')
  const schedule = {
    ...data([]),
    preferences: [{ id: 'p', user_id: 'u', settings: { ...DEFAULT_TIMETABLE_PREFERENCES, homework_time } }],
  }
  expect(homeworkAvailabilityMinutes(schedule, '2026-10-19')).toBe(210)
  expect(homeworkAvailabilityMinutes(schedule, '2026-10-20')).toBe(120)
  expect(homeworkAvailabilityMinutes(schedule, '2026-10-21')).toBe(60)
  expect(homeworkAvailabilityMinutes(schedule, '2026-10-23')).toBe(240)
  expect(homeworkAvailabilityMinutes(schedule, '2026-10-24')).toBe(240)
})
