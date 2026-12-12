'use client'

import { useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { createTodaySessionStore, supabase, useTodayStr } from '@rosie/core'
import { useCalcWallet } from '@rosie/rewards'
import { calcSettingsStore } from './useCalcSettings'
import { calcPlannedQuestionCount } from '../utils/calc-planned-question-count'

export type CalcSessionSummaryRow = {
  date: string
  correct_count: number | null
  retry_count: number | null
  wrong_count: number | null
}

type CalcDailyData = {
  sessions: CalcSessionSummaryRow[]
}

async function fetchCalcDailyData(userId: string): Promise<CalcDailyData> {
  const sessions: CalcSessionSummaryRow[] = []
  const size = 500
  for (let start = 0; ; start += size) {
    const { data, error } = await supabase
      .from('calc_sessions')
      .select('date,correct_count,retry_count,wrong_count')
      .eq('user_id', userId)
      .order('id')
      .range(start, start + size - 1)
    if (error) throw error
    sessions.push(...(data ?? []))
    if (!data || data.length < size) break
  }
  return { sessions }
}

export const calcSessionSummariesStore = createTodaySessionStore<CalcDailyData>(
  'calc_session_summaries', { sessions: [] }, fetchCalcDailyData,
)

export function useCalcDaily(user: User | null, date?: string) {
  const { data: dailyData, isLoading: sessionsLoading } =
    calcSessionSummariesStore.useSessionData(user)
  const { data: settings, isLoading: settingsLoading } = calcSettingsStore.useSessionData(user)
  // Reuse StarHud wallet star_sessions — avoids a second today-coins query.
  const wallet = useCalcWallet(user)

  const today = useTodayStr()
  const target = date ?? today
  const summary = useMemo(() => {
    let done = 0
    let correct = 0
    for (const s of dailyData.sessions) {
      if (s.date !== target) continue
      done += (s.correct_count ?? 0) + (s.retry_count ?? 0) + (s.wrong_count ?? 0)
      correct += (s.correct_count ?? 0) + (s.retry_count ?? 0)
    }
    return {
      todayDone: done,
      todayCorrect: correct,
      todayTarget: calcPlannedQuestionCount(settings),
      todayCoins: wallet.todayCoinsEarned,
      isLoading: sessionsLoading || settingsLoading || wallet.isLoading,
    }
  }, [
    dailyData,
    settings,
    sessionsLoading,
    settingsLoading,
    wallet.todayCoinsEarned,
    wallet.isLoading,
    target,
  ])

  return summary
}

/**
 * All session summaries + current daily target — lets callers (e.g. the plan
 * calendar) compute per-date stats for any date, not just today.
 */
export function useCalcSessionSummaries(user: User | null) {
  const { data: dailyData, isLoading: sessionsLoading } =
    calcSessionSummariesStore.useSessionData(user)
  const { data: settings, isLoading: settingsLoading } = calcSettingsStore.useSessionData(user)

  return useMemo(
    () => ({
      sessions: dailyData.sessions,
      target: calcPlannedQuestionCount(settings),
      isLoading: sessionsLoading || settingsLoading,
    }),
    [dailyData, settings, sessionsLoading, settingsLoading],
  )
}
