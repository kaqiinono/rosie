import { act, renderHook } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  businessDate,
  businessDayRange,
  calendarDayCount,
  getWeekStart,
  localDateStr,
  shiftCalendarDay,
  todayStr,
} from '../../../packages/core/src/calendar'
import { createTodaySessionStore, useTodayStr } from '../../../packages/core/src/useTodayStr'
import { ensureStageInit } from '../../../packages/core/src/masteryUtils'
import { weeklyAggregates } from '../../../packages/calc/src/utils/calc-report-stats'

afterEach(() => {
  vi.useRealTimers()
})

describe('Shanghai learning days', () => {
  it('groups instants on the correct side of midnight and preserves plain calendar values', () => {
    expect(businessDate('2026-12-12T15:59:59.999Z')).toBe('2026-12-12')
    expect(businessDate('2026-12-12T16:00:00.000Z')).toBe('2026-12-13')
    expect(businessDate('2026-12-12T23:30:00-05:00')).toBe('2026-12-13')
    expect(businessDate('2026-12-12')).toBe('2026-12-12')
    expect(localDateStr(new Date(2026, 11, 12, 23, 30))).toBe('2026-12-12')
    expect(businessDayRange('2026-12-13')).toEqual({
      start: '2026-12-12T16:00:00.000Z',
      end: '2026-12-13T16:00:00.000Z',
    })
  })

  it('respects the default Thursday and configurable week boundaries', () => {
    expect(getWeekStart(new Date('2026-12-16T15:59:59Z'))).toBe('2026-12-10')
    expect(getWeekStart(new Date('2026-12-16T16:00:00Z'))).toBe('2026-12-17')
    expect(getWeekStart('2026-12-17', 1)).toBe('2026-12-14')
    expect(getWeekStart('2027-01-01')).toBe('2026-12-31')
  })

  it('uses whole days for plan spans and mastery even in a device DST transition', () => {
    expect(shiftCalendarDay('2024-02-28', 1)).toBe('2024-02-29')
    expect(shiftCalendarDay('2027-01-01', -1)).toBe('2026-12-31')
    expect(calendarDayCount('2026-03-07', '2026-03-10')).toBe(4)
    expect(calendarDayCount('2026-11-02', '2026-11-01')).toBe(0)
    const info = ensureStageInit({
      correct: 0, incorrect: 0, lastSeen: '2026-12-12T23:30:00Z',
    }, '2026-12-14')
    expect(info.nextReviewDate).toBe('2026-12-14')
  })

  it('anchors report periods to the business day even near the year boundary', () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-12-31T16:00:00Z'))
    expect(todayStr()).toBe('2027-01-01')
    const periods = weeklyAggregates([])
    expect(periods.day.at(-1)?.label).toBe('1/1')
    expect(periods.month.at(-1)?.label).toBe('1月')
    expect(periods.week.at(-1)?.label).toBe('12/W5')
  })
})

describe('today session cache', () => {
  const user = { id: 'learner' } as User

  it('deduplicates a new day read across mounted views and reloads after sleep', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-12-16T15:59:59Z'))
    const fetchDay = vi.fn(async (_owner: string, day: string) => [day])
    const store = createTodaySessionStore<string[]>('test-day-cache', [], fetchDay)
    await store.ensureLoaded(user.id)
    const first = renderHook(() => store.useSessionData(user))
    const second = renderHook(() => store.useSessionData(user))
    try {
      expect(first.result.current.data).toEqual(['2026-12-16'])
      await act(async () => { await vi.advanceTimersByTimeAsync(1_000) })
      expect(fetchDay).toHaveBeenCalledTimes(2)
      expect(first.result.current.data).toEqual(['2026-12-17'])
      expect(second.result.current.data).toEqual(['2026-12-17'])

      vi.setSystemTime(new Date('2026-12-19T02:00:00Z'))
      await act(async () => { window.dispatchEvent(new Event('pageshow')) })
      expect(fetchDay).toHaveBeenCalledTimes(3)
      expect(first.result.current.data).toEqual(['2026-12-19'])
    } finally {
      first.unmount()
      second.unmount()
    }
  })

  it('drops pre-midnight responses even if they finish after the new read', async () => {
    vi.useFakeTimers().setSystemTime(new Date('2026-12-16T15:59:59Z'))
    let resolveYesterday!: (data: string[]) => void
    const yesterday = new Promise<string[]>(resolve => { resolveYesterday = resolve })
    const store = createTodaySessionStore<string[]>('test-day-race', [], async (_, day) =>
      day === '2026-12-16' ? yesterday : [day],
    )
    const hook = renderHook(() => ({ day: useTodayStr(), state: store.useSessionData(user) }))
    try {
      await act(async () => { await vi.advanceTimersByTimeAsync(1_000) })
      await act(async () => { resolveYesterday(['2026-12-16']) })
      expect(hook.result.current.day).toBe('2026-12-17')
      expect(hook.result.current.state.data).toEqual(['2026-12-17'])
    } finally {
      hook.unmount()
    }
  })
})
