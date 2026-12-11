'use client'

import { useCallback, useMemo, useRef, useEffect } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, patchWeeklyPlanCloudProgress, supabase } from '@rosie/core'
import { getWeekStart } from '../utils/english-helpers'
import { decodeWeeklyPlanProgress, encodeWeeklyPlanProgress } from '../utils/weeklyPlanProgress'
import { parsePlanDataFromSupabase, serializePlanDataForSupabase } from '../utils/weeklyPlanPayload'
import { reconcileDailyPlanProgress } from '../utils/reconcileDailyPlanProgress'
import type { WeeklyPlan, WeekDayProgress } from '@rosie/core'

const SYSTEM_DEFAULTS = { weekStartDay: 4, newWordsPerDay: 3 }

const planColumns =
  'id, week_start, unit, lesson, week_start_day, new_words_per_day, plan_data, progress_data, plan_kind'

function planFromRow(row: {
  id: string
  week_start: string
  unit: string
  lesson: string
  week_start_day: number | null
  new_words_per_day: number | null
  plan_data: unknown
  progress_data: unknown
  plan_kind: string
}): WeeklyPlan {
  return {
    id: row.id,
    weekStart: row.week_start,
    unit: row.unit,
    lesson: row.lesson,
    weekStartDay: row.week_start_day ?? SYSTEM_DEFAULTS.weekStartDay,
    newWordsPerDay: row.new_words_per_day ?? SYSTEM_DEFAULTS.newWordsPerDay,
    ...parsePlanDataFromSupabase(row.plan_data),
    ...decodeWeeklyPlanProgress(row.progress_data),
    ...(row.plan_kind === 'daily' ? { planKind: 'daily' } : {}),
  }
}

async function loadAllPlansFromCloud(userId: string): Promise<WeeklyPlan[]> {
  const { data, error } = await supabase.from('weekly_plans').select(planColumns)
    .eq('user_id', userId).order('week_start', { ascending: false })
  if (error) throw error
  return (data ?? []).map(planFromRow)
}

function planProgressData(plan: WeeklyPlan) {
  return encodeWeeklyPlanProgress(plan.progress, plan.weekCompletion, plan.pendingSession ?? null)
}

export const englishWeeklyPlansStore = createUserSessionStore<WeeklyPlan[]>('weekly_plans', {
  fetch: loadAllPlansFromCloud,
  empty: [],
})

export function useWeeklyPlan(user: User | null) {
  const { data: allPlans, isLoading, error } = englishWeeklyPlansStore.useSessionData(user)
  const weeklyPlanRef = useRef<WeeklyPlan | null>(null)

  const defaultParams = useMemo(() => {
    const latestMultiDayPlan = allPlans.find(plan => plan.planKind !== 'daily')
    return latestMultiDayPlan ? {
      weekStartDay: latestMultiDayPlan.weekStartDay,
      newWordsPerDay: latestMultiDayPlan.newWordsPerDay,
    } : SYSTEM_DEFAULTS
  }, [allPlans])

  const currentWeekStart = useMemo(() => {
    return getWeekStart(undefined, defaultParams.weekStartDay)
  }, [defaultParams.weekStartDay])

  const weeklyPlan = useMemo(() => {
    return allPlans.find((p) => p.planKind !== 'daily' && p.weekStart === currentWeekStart) ?? null
  }, [allPlans, currentWeekStart])

  useEffect(() => {
    weeklyPlanRef.current = weeklyPlan
  }, [weeklyPlan])

  const selectPlan = useCallback((_plan: WeeklyPlan) => {
    /* kept for API compat — active plan is derived from currentWeekStart */
  }, [])

  const deletePlan = useCallback(
    async (id: string) => {
      if (!user) return
      const { error } = await supabase.from('weekly_plans').delete()
        .eq('user_id', user.id).eq('id', id)
      if (error) throw error
      englishWeeklyPlansPatch(user.id, plans => plans.filter(plan => plan.id !== id))
    },
    [user],
  )

  const renamePlan = useCallback(async (id: string, name: string) => {
    if (!user) throw new Error('请先登录')
    const trimmed = name.trim()
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data: row, error } = await supabase.from('weekly_plans').select('plan_data, updated_at')
        .eq('user_id', user.id).eq('id', id).single()
      if (error) throw error
      const payload: Record<string, unknown> = Array.isArray(row.plan_data) ? { days: row.plan_data } : { ...row.plan_data }
      if (trimmed) payload.name = trimmed
      else delete payload.name
      const write = supabase.from('weekly_plans').update({ plan_data: payload, updated_at: new Date().toISOString() })
        .eq('user_id', user.id).eq('id', id)
      const guarded = row.updated_at == null ? write.is('updated_at', null) : write.eq('updated_at', row.updated_at)
      const result = await guarded.select(planColumns).maybeSingle()
      if (result.error) throw result.error
      if (result.data) {
        const saved = planFromRow(result.data)
        englishWeeklyPlansPatch(user.id, plans => plans.map(plan => plan.id === id ? saved : plan))
        return
      }
    }
    throw new Error('计划刚刚更新，请重试。')
  }, [user])

  const savePlan = useCallback(
    async (plan: WeeklyPlan, saveProgress = false): Promise<WeeklyPlan> => {
      if (!user) throw new Error('请先登录')
      if (plan.id && plan.practice && saveProgress) {
        const saved = await patchWeeklyPlanCloudProgress(user.id, plan.id, progress => ({
          ...progress, ...encodeWeeklyPlanProgress({}, plan.weekCompletion),
        }))
        if (!saved) throw new Error('找不到这份英语计划。')
        const updated = { ...plan, ...decodeWeeklyPlanProgress(saved) }
        englishWeeklyPlansPatch(user.id, plans => plans.map(item => item.id === updated.id ? updated : item))
        return updated
      }
      const timestamp = new Date().toISOString()
      const table = supabase.from('weekly_plans')
      const fields = {
        week_start: plan.weekStart,
        unit: plan.unit,
        lesson: plan.lesson,
        week_start_day: plan.weekStartDay,
        new_words_per_day: plan.newWordsPerDay,
        plan_data: serializePlanDataForSupabase(plan),
        updated_at: timestamp,
      }
      if (plan.id && plan.planKind === 'daily' && !saveProgress) {
        for (let attempt = 0; attempt < 4; attempt++) {
          const { data: row, error } = await table.select(`${planColumns}, updated_at`)
            .eq('id', plan.id).eq('user_id', user.id).single()
          if (error) throw error
          const previous = planFromRow(row)
          const raw = row.progress_data && typeof row.progress_data === 'object' && !Array.isArray(row.progress_data)
            ? row.progress_data : {}
          // weekly_plans.updated_at is a UTC timestamp without a time zone.
          const previousTime = Date.parse(`${row.updated_at}Z`)
          const updatedAt = new Date(Math.max(Date.now(), Number.isFinite(previousTime) ? previousTime + 1 : 0)).toISOString()
          const write = table.update({ ...fields, updated_at: updatedAt,
            progress_data: reconcileDailyPlanProgress(previous, plan, raw),
          }).eq('id', plan.id).eq('user_id', user.id)
          const guarded = row.updated_at == null ? write.is('updated_at', null) : write.eq('updated_at', row.updated_at)
          const result = await guarded.select(planColumns).maybeSingle()
          if (result.error) throw result.error
          if (!result.data) continue
          const saved = planFromRow(result.data)
          englishWeeklyPlansPatch(user.id, plans =>
            [saved, ...plans.filter(item => item.id !== saved.id)].sort((a, b) => b.weekStart.localeCompare(a.weekStart)))
          return saved
        }
        throw new Error('计划进度刚刚更新，请重试。')
      }
      const write = plan.id
        ? table.update(saveProgress ? { progress_data: planProgressData(plan), updated_at: timestamp } : fields)
            .eq('id', plan.id).eq('user_id', user.id)
        : table.insert({
            ...fields,
            user_id: user.id,
            plan_kind: plan.planKind ?? 'multi',
            progress_data: planProgressData(plan),
          })
      const { data, error } = await write.select(planColumns).single()
      if (error) throw error
      const saved = planFromRow(data)
      englishWeeklyPlansPatch(user.id, plans =>
        [saved, ...plans.filter(item => item.id !== saved.id)].sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
      )
      return saved
    },
    [user],
  )

  const updateDayProgress = useCallback(
    async (date: string, progress: WeekDayProgress) => {
      const current = weeklyPlanRef.current
      if (!current?.id || !user) return
      if (current.practice) {
        const saved = await patchWeeklyPlanCloudProgress(user.id, current.id, raw => {
          const previous = decodeWeeklyPlanProgress(raw).progress[date]
          return { ...raw, [date]: { ...previous, quizDone: previous?.quizDone ?? false, readingDone: progress.readingDone } }
        }).catch(() => null)
        if (!saved) return
        const updated = { ...current, ...decodeWeeklyPlanProgress(saved) }
        weeklyPlanRef.current = updated
        englishWeeklyPlansPatch(user.id, plans => plans.map(plan => plan.id === updated.id ? updated : plan))
        return
      }
      const updated: WeeklyPlan = {
        ...current,
        progress: { ...current.progress, [date]: progress },
      }
      const { error } = await supabase.from('weekly_plans')
        .update({ progress_data: planProgressData(updated), updated_at: new Date().toISOString() })
        .eq('user_id', user.id).eq('id', current.id)
      if (error) return
      weeklyPlanRef.current = updated
      englishWeeklyPlansPatch(user.id, plans => plans.map(plan => plan.id === updated.id ? updated : plan))
    },
    [user],
  )

  return {
    weeklyPlan,
    allPlans,
    selectPlan,
    deletePlan,
    previousPlan: null,
    currentWeekStart,
    defaultParams,
    savePlan,
    renamePlan,
    updateDayProgress,
    isLoading,
    error,
  }
}

function englishWeeklyPlansPatch(userId: string, patch: (prev: WeeklyPlan[]) => WeeklyPlan[]): void {
  englishWeeklyPlansStore.patchSessionData(userId, patch)
}
