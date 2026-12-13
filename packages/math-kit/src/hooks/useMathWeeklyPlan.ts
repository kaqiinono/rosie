'use client'

import { useCallback, useEffect, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { BUSINESS_TIME_ZONE, createUserSessionStore, useTodayStr, migrateLegacyPlanPending, getWeekStart, notifyPlanCompletion, supabase, todayStr } from '@rosie/core'
import type { MathWeeklyPlan, MathDayProgress, MathDeferredBatch, MathPlanProblem } from '@rosie/core'
import {
  addPlanDays,
  collectOverduePlanProblems,
  ensureMathPlanAssignmentIds,
  isExistingDayFullyComplete,
  normalizeMathPlanProgress,
  planEndDate,
} from '@rosie/math-kit/utils/math-helpers'

const SYSTEM_DEFAULTS = { weekStartDay: 4, problemsPerDay: 3 }

type PlanMeta = Pick<
  MathWeeklyPlan,
  'planEnd' | 'originalPlanEnd' | 'deferredBatches' | 'name' | 'lessonIds' | 'sectionFilters' | 'tagFilters'
>

type ProgressPayload = Record<string, MathDayProgress | PlanMeta | undefined> & {
  __planMeta?: PlanMeta
}

function stripPlanMeta(raw: ProgressPayload): { progress: MathWeeklyPlan['progress']; meta?: PlanMeta } {
  const entries = Object.entries(raw ?? {}).filter(([k]) => k !== '__planMeta')
  const progress = Object.fromEntries(entries) as MathWeeklyPlan['progress']
  return { progress, meta: raw?.__planMeta }
}

function withPlanMeta(plan: MathWeeklyPlan): ProgressPayload {
  return {
    ...plan.progress,
    __planMeta: {
      planEnd: plan.planEnd,
      originalPlanEnd: plan.originalPlanEnd,
      deferredBatches: plan.deferredBatches,
      name: plan.name,
      lessonIds: plan.lessonIds,
      sectionFilters: plan.sectionFilters,
      tagFilters: plan.tagFilters,
    },
  }
}

// Keep each in-memory problem bound to its original occurrence, including in an open
// practice queue that outlives a store refresh. Occurrence refs never enter plan_data.
type Assignment = { planStart: string; date: string; assignmentId: string }
const assignments = new WeakMap<MathPlanProblem, Assignment>()

export function mathPlanAssignment(problem: MathPlanProblem) {
  return assignments.get(problem)
}

const loadedDays = new Map<string, string>()
const rollovers = new Set<string>()

async function loadAllPlansFromCloud(userId: string): Promise<MathWeeklyPlan[]> {
  const loadedDay = todayStr()
  const prepared = await supabase.rpc('prepare_math_random_day', { p_timezone: BUSINESS_TIME_ZONE })
  if (prepared.error) throw prepared.error
  const { data, error } = await supabase.from('math_weekly_plans')
    .select('id, legacy_start, updated_at, random_mode, random_status, batch_index, lesson_id, week_start, week_start_day, problems_per_day, plan_data, progress_data')
    .eq('user_id', userId)
  if (error) throw error
  migrateLegacyPlanPending(userId, 'math', (data ?? []).map(row => row.id))
  loadedDays.set(userId, loadedDay)
  return data.map((row) => {
    const days = ensureMathPlanAssignmentIds(row.plan_data as MathWeeklyPlan['days'])
    for (const day of days) {
      for (const p of [...day.problems, ...day.optionalProblems]) {
        assignments.set(p, { planStart: row.id, date: day.date, assignmentId: p.assignmentId! })
      }
    }
    const { progress: rawProgress, meta } = stripPlanMeta((row.progress_data as ProgressPayload) ?? {})
    const progress = normalizeMathPlanProgress(days, rawProgress)
    return {
      id: row.id,
      legacyStart: row.legacy_start ?? undefined,
      updatedAt: row.updated_at,
      randomMode: row.random_mode ?? undefined,
      randomStatus: row.random_status ?? undefined,
      batchIndex: row.batch_index,
      weekStart: row.week_start,
      planEnd: meta?.planEnd,
      originalPlanEnd: meta?.originalPlanEnd,
      deferredBatches: meta?.deferredBatches,
      name: meta?.name,
      lessonId: row.lesson_id,
      lessonIds: meta?.lessonIds,
      sectionFilters: meta?.sectionFilters,
      tagFilters: meta?.tagFilters,
      weekStartDay: row.week_start_day ?? SYSTEM_DEFAULTS.weekStartDay,
      problemsPerDay: row.problems_per_day ?? SYSTEM_DEFAULTS.problemsPerDay,
      days,
      progress,
    }
  })
}

async function saveToCloud(userId: string, plan: MathWeeklyPlan, batches?: MathPlanProblem[][]) {
  const values = {
    user_id: userId, week_start: plan.weekStart, lesson_id: plan.lessonId,
    week_start_day: plan.weekStartDay, problems_per_day: plan.problemsPerDay,
    plan_data: plan.days, progress_data: withPlanMeta(plan), updated_at: new Date().toISOString(),
    ...(batches && { random_mode: plan.randomMode, random_status: 'paused', random_batches: batches }),
  }
  const query = plan.updatedAt
    ? supabase.from('math_weekly_plans').update(values).eq('id', plan.id).eq('user_id', userId).eq('updated_at', plan.updatedAt)
    : supabase.from('math_weekly_plans').insert({ ...values, id: plan.id })
  const { data, error } = await query.select('id').maybeSingle()
  if (error?.code === '23505' && !plan.updatedAt) {
    // A previous insert can have committed even if the client lost the response.
    const prior = await supabase.from('math_weekly_plans').select('id').eq('id', plan.id).eq('user_id', userId).maybeSingle()
    if (prior.data) return
  }
  if (error) throw error
  if (!data) throw new Error('计划已在其他设备更新，请刷新后重试')
}

export const mathWeeklyPlansStore = createUserSessionStore<MathWeeklyPlan[]>('math_weekly_plans', {
  fetch: loadAllPlansFromCloud,
  empty: [],
})

export function useMathWeeklyPlan(user: User | null) {
  const { data: plansState, isLoading, error } = mathWeeklyPlansStore.useSessionData(user)

  const today = useTodayStr()
  const owner = user?.id
  // The session store survives navigation. Also roll an open/sleeping tab into the new day.
  useEffect(() => {
    if (!owner) return
    const refresh = (force = false) => {
      if ((force || loadedDays.get(owner) !== todayStr()) && !rollovers.has(owner) && mathWeeklyPlansStore.getSnapshot(owner).status === 'ready') {
        rollovers.add(owner)
        void mathWeeklyPlansStore.refreshInBackground(owner).catch(() => undefined).finally(() => rollovers.delete(owner))
      }
    }
    const onFocus = () => refresh(true)
    window.addEventListener('focus', onFocus)
    refresh()
    return () => window.removeEventListener('focus', onFocus)
  }, [owner, today, plansState])

  const activePlans = useMemo(() => {
    const t = today
    return plansState
      .filter((plan) => plan.randomMode
        ? plan.randomStatus === 'active' || (plan.randomStatus === 'completed' && plan.days.at(-1)?.date === t)
        : plan.weekStart <= t && t <= planEndDate(plan))
      .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
  }, [plansState, today])
  const weeklyPlan = activePlans[0] ?? null

  const priorPlans = useMemo(
    () => plansState.filter((p) => p !== weeklyPlan),
    [plansState, weeklyPlan],
  )

  const defaultParams = useMemo((): { weekStartDay: number; problemsPerDay: number } => {
    if (plansState.length === 0) return SYSTEM_DEFAULTS
    const sorted = [...plansState].sort((a, b) => b.weekStart.localeCompare(a.weekStart))
    const recent = sorted[0]
    return {
      weekStartDay: recent.weekStartDay,
      problemsPerDay: recent.problemsPerDay,
    }
  }, [plansState])

  const currentWeekStart = getWeekStart(today, defaultParams.weekStartDay)

  const savePlan = useCallback(
    async (plan: MathWeeklyPlan, batches?: MathPlanProblem[][]) => {
      if (!user || !plan.id) throw new Error('请登录后保存计划')
      const assign = (p: MathPlanProblem, date: string) => ({
        ...p, assignmentId: p.assignmentId ?? `${plan.id}::${date}::${p.key}`,
      })
      const days = plan.days.map((d) => ({ ...d,
        problems: d.problems.map((p) => assign(p, d.date)),
        optionalProblems: d.optionalProblems.map((p) => assign(p, d.date)),
      }))
      await saveToCloud(user.id, { ...plan, days }, batches)
      await mathWeeklyPlansStore.refreshInBackground(user.id)
    }, [user],
  )

  const setRandomActive = useCallback(async (id: string, active: boolean) => {
    if (!user) return
    const { error } = await supabase.rpc('set_math_random_active', { p_id: id, p_active: active, p_timezone: BUSINESS_TIME_ZONE })
    if (error) throw error
    await mathWeeklyPlansStore.refreshInBackground(user.id)
  }, [user])

  const addDoneKey = useCallback(async (planKey: string, date: string, assignmentId: string) => {
    if (!user) return
    const plans = mathWeeklyPlansStore.getSnapshot(user.id).data
    const plan = plans.find((p) => p.id === planKey || p.legacyStart === planKey)
    if (!plan?.id) throw new Error('计划已更新，请重新打开练习')
    if (plan.progress[date]?.doneKeys.includes(assignmentId)) return
    const { error } = await supabase.rpc('complete_math_plan_assignment', {
      p_id: plan.id, p_date: date, p_assignment: assignmentId, p_timezone: BUSINESS_TIME_ZONE,
    })
    if (error) throw error
    await mathWeeklyPlansStore.refreshInBackground(user.id)
    const saved = mathWeeklyPlansStore.getSessionData(user.id)?.find(item => item.id === plan.id)
    const day = saved?.days.find(item => item.date === date)
    if (saved && day && isExistingDayFullyComplete(day, saved.progress) && !isExistingDayFullyComplete(day, plan.progress)) {
      notifyPlanCompletion(user.id, 'math', date)
    }
  }, [user])

  const postponeAllOverdue = useCallback(async (): Promise<{
    problemCount: number
    batchCount: number
    newEndDates: Record<string, string>
  }> => {
    if (!user) return { problemCount: 0, batchCount: 0, newEndDates: {} }
    const today = todayStr()
    const updatedPlans: MathWeeklyPlan[] = []
    let problemCount = 0
    let batchCount = 0
    const newEndDates: Record<string, string> = {}

    for (const rawPlan of mathWeeklyPlansStore.getSnapshot(user.id).data) {
      const plan = { ...rawPlan, days: ensureMathPlanAssignmentIds(rawPlan.days) }
      const overdue = collectOverduePlanProblems(plan, today)
      if (overdue.length === 0) continue

      const byDate = new Map<string, typeof overdue>()
      for (const item of overdue) {
        const list = byDate.get(item.date) ?? []
        list.push(item)
        byDate.set(item.date, list)
      }

      const currentEnd = planEndDate(plan)
      let targetDate = addPlanDays(currentEnd < today ? today : currentEnd, 1)
      const generationBase = (plan.deferredBatches ?? []).length + 1
      const newDays = [...plan.days]
      const newBatches: MathDeferredBatch[] = [...(plan.deferredBatches ?? [])]
      let batchIndex = 0

      for (const [sourceDate, items] of [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        const targetProblems = items.map(({ problem, assignmentId }) => ({
          ...problem,
          assignmentId: `deferred::${plan.weekStart}::${targetDate}::${assignmentId}`,
          isDeferred: true,
          deferredFromDate: sourceDate,
          deferredFromPlanStart: plan.weekStart,
          deferredFromAssignmentId: assignmentId,
          deferGeneration: (problem.deferGeneration ?? 0) + 1,
        }))
        const batchId = `defer::${plan.weekStart}::${Date.now()}::${generationBase + batchIndex}`
        newDays.push({ date: targetDate, problems: targetProblems, optionalProblems: [] })
        newBatches.push({
          id: batchId,
          sourceDate,
          targetDate,
          sourceAssignmentIds: items.map((item) => item.assignmentId),
          targetAssignmentIds: targetProblems.map((problem) => problem.assignmentId!),
          deferredAt: new Date().toISOString(),
        })
        problemCount += items.length
        batchCount += 1
        batchIndex += 1
        targetDate = addPlanDays(targetDate, 1)
      }

      const nextEnd = addPlanDays(targetDate, -1)
      const updated: MathWeeklyPlan = {
        ...plan,
        originalPlanEnd: plan.originalPlanEnd ?? currentEnd,
        planEnd: nextEnd,
        deferredBatches: newBatches,
        days: newDays.sort((a, b) => a.date.localeCompare(b.date)),
      }
      newEndDates[plan.id ?? plan.weekStart] = nextEnd
      updatedPlans.push(updated)
    }

    try {
      await Promise.all(updatedPlans.map((plan) => saveToCloud(user.id, plan)))
    } finally {
      await mathWeeklyPlansStore.refreshInBackground(user.id)
    }
    return { problemCount, batchCount, newEndDates }
  }, [user])

  const deletePlan = useCallback(async (id: string) => {
    if (!user) return
    const { error } = await supabase.from('math_weekly_plans').delete().eq('user_id', user.id).eq('id', id)
    if (error) throw error
    await mathWeeklyPlansStore.refreshInBackground(user.id)
  }, [user])

  const allPlans = useMemo(
    () => [...plansState].sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
    [plansState],
  )

  const allPriorKeys: string[] = useMemo(
    () =>
      priorPlans.flatMap((plan) =>
        plan.days.flatMap((day) =>
          [...day.problems, ...day.optionalProblems].map((p) => p.key),
        ),
      ),
    [priorPlans],
  )

  const priorProblemMap = useMemo(
    () =>
      Object.fromEntries(
        priorPlans.flatMap((plan) =>
          plan.days.flatMap((day) =>
            [...day.problems, ...day.optionalProblems].map((p) => [p.key, p]),
          ),
        ),
      ),
    [priorPlans],
  )

  return {
    weeklyPlan,
    activePlans,
    priorPlans,
    allPlans,
    allPriorKeys,
    priorProblemMap,
    currentWeekStart,
    defaultParams,
    savePlan,
    addDoneKey,
    postponeAllOverdue,
    setRandomActive,
    error,
    deletePlan,
    isLoading,
  }
}
