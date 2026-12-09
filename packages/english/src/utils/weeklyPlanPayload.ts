import type { DailyPlanLessonMode, WeeklyPlan, WeeklyPlanDay } from '@rosie/core'

/**
 * Supabase `plan_data` is either a legacy JSON array of `WeeklyPlanDay`,
 * or `{ days, previewLessonKeys?, wordKinds? }`.
 */
export function parsePlanDataFromSupabase(raw: unknown): {
  days: WeeklyPlan['days']
  previewLessonKeys?: string[]
  wordKinds?: Record<string, 'consolidate' | 'preview'>
  focusLessonKey?: string
  batchMode?: boolean
  dailyLessonModes?: WeeklyPlan['dailyLessonModes']
} {
  if (Array.isArray(raw)) {
    return { days: raw as WeeklyPlan['days'] }
  }
  if (raw && typeof raw === 'object' && 'days' in raw) {
    const o = raw as {
      days: unknown
      previewLessonKeys?: unknown
      wordKinds?: unknown
      focusLessonKey?: unknown
      batchMode?: unknown
      dailyLessonModes?: unknown
    }
    if (Array.isArray(o.days)) {
      const wordKindsRaw = o.wordKinds
      let wordKinds: Record<string, 'consolidate' | 'preview'> | undefined
      if (wordKindsRaw && typeof wordKindsRaw === 'object' && !Array.isArray(wordKindsRaw)) {
        wordKinds = {}
        for (const [key, val] of Object.entries(wordKindsRaw as Record<string, unknown>)) {
          if (val === 'consolidate' || val === 'preview') wordKinds[key] = val
        }
        if (Object.keys(wordKinds).length === 0) wordKinds = undefined
      }
      const dailyLessonModes = o.dailyLessonModes && typeof o.dailyLessonModes === 'object'
        ? Object.fromEntries(Object.entries(o.dailyLessonModes).filter(
          (entry): entry is [string, DailyPlanLessonMode] =>
            entry[1] === 'consolidate' || entry[1] === 'preview' || entry[1] === 'both',
        ))
        : undefined
      return {
        days: o.days as WeeklyPlan['days'],
        previewLessonKeys: Array.isArray(o.previewLessonKeys)
          ? (o.previewLessonKeys as string[])
          : undefined,
        wordKinds,
        focusLessonKey: typeof o.focusLessonKey === 'string' ? o.focusLessonKey : undefined,
        batchMode: typeof o.batchMode === 'boolean' ? o.batchMode : undefined,
        ...(dailyLessonModes !== undefined ? { dailyLessonModes } : {}),
      }
    }
  }
  return { days: [] }
}

export type PlanDataRow =
  | WeeklyPlanDay[]
  | {
      days: WeeklyPlanDay[]
      previewLessonKeys?: string[]
      wordKinds?: Record<string, 'consolidate' | 'preview'>
      focusLessonKey?: string
      batchMode?: boolean
      dailyLessonModes?: WeeklyPlan['dailyLessonModes']
    }

export function serializePlanDataForSupabase(plan: WeeklyPlan): PlanDataRow {
  if (
    plan.previewLessonKeys !== undefined ||
    plan.wordKinds !== undefined ||
    plan.focusLessonKey !== undefined ||
    plan.batchMode !== undefined ||
    plan.dailyLessonModes !== undefined
  ) {
    return {
      days: plan.days,
      ...(plan.previewLessonKeys !== undefined ? { previewLessonKeys: plan.previewLessonKeys } : {}),
      ...(plan.wordKinds !== undefined ? { wordKinds: plan.wordKinds } : {}),
      ...(plan.focusLessonKey !== undefined ? { focusLessonKey: plan.focusLessonKey } : {}),
      ...(plan.batchMode !== undefined ? { batchMode: plan.batchMode } : {}),
      ...(plan.dailyLessonModes !== undefined ? { dailyLessonModes: plan.dailyLessonModes } : {}),
    }
  }
  return plan.days
}
