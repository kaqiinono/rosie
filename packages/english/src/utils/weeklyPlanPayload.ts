import type { DailyPlanLessonMode, EnglishPlanPractice, EnglishPlanQuizType, WeeklyPlan, WeeklyPlanDay } from '@rosie/core'

function isPlanQuizType(value: unknown): value is EnglishPlanQuizType {
  return value === 'A' || value === 'B' || value === 'C' || value === 'D' || value === 'E' || value === 'F'
}

function parsePractice(raw: unknown): EnglishPlanPractice | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const { mode, consolidateTypes, previewTypes, previewDailyCounts } = raw as Record<string, unknown>
  if (mode !== 'adaptive' && mode !== 'all' && mode !== 'random') return undefined
  return {
    mode,
    consolidateTypes: Array.isArray(consolidateTypes) ? consolidateTypes.filter(isPlanQuizType) : ['C'],
    previewTypes: Array.isArray(previewTypes) ? previewTypes.filter(isPlanQuizType) : ['A'],
    ...(previewDailyCounts && typeof previewDailyCounts === 'object' && !Array.isArray(previewDailyCounts) ? {
      previewDailyCounts: Object.fromEntries(Object.entries(previewDailyCounts).filter(
        (entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isSafeInteger(entry[1]) && entry[1] > 0,
      )),
    } : {}),
  }
}

/**
 * Supabase `plan_data` is either a legacy JSON array of `WeeklyPlanDay`,
 * or an object containing the days and optional plan settings and name.
 */
export function parsePlanDataFromSupabase(raw: unknown): {
  name?: string
  days: WeeklyPlan['days']
  previewLessonKeys?: string[]
  wordKinds?: Record<string, 'consolidate' | 'preview'>
  focusLessonKey?: string
  batchMode?: boolean
  dailyLessonModes?: WeeklyPlan['dailyLessonModes']
  practice?: EnglishPlanPractice
} {
  if (Array.isArray(raw)) {
    return { days: raw as WeeklyPlan['days'] }
  }
  if (raw && typeof raw === 'object' && 'days' in raw) {
    const o = raw as {
      days: unknown
      name?: unknown
      previewLessonKeys?: unknown
      wordKinds?: unknown
      focusLessonKey?: unknown
      batchMode?: unknown
      dailyLessonModes?: unknown
      practice?: unknown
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
      const practice = parsePractice(o.practice)
      return {
        days: o.days as WeeklyPlan['days'],
        ...(typeof o.name === 'string' && o.name.trim() ? { name: o.name.trim() } : {}),
        previewLessonKeys: Array.isArray(o.previewLessonKeys)
          ? (o.previewLessonKeys as string[])
          : undefined,
        wordKinds,
        focusLessonKey: typeof o.focusLessonKey === 'string' ? o.focusLessonKey : undefined,
        batchMode: typeof o.batchMode === 'boolean' ? o.batchMode : undefined,
        ...(dailyLessonModes !== undefined ? { dailyLessonModes } : {}),
        ...(practice !== undefined ? { practice } : {}),
      }
    }
  }
  return { days: [] }
}

export type PlanDataRow =
  | WeeklyPlanDay[]
  | {
      days: WeeklyPlanDay[]
      name?: string
      previewLessonKeys?: string[]
      wordKinds?: Record<string, 'consolidate' | 'preview'>
      focusLessonKey?: string
      batchMode?: boolean
      dailyLessonModes?: WeeklyPlan['dailyLessonModes']
      practice?: EnglishPlanPractice
    }

export function serializePlanDataForSupabase(plan: WeeklyPlan): PlanDataRow {
  const name = plan.name?.trim()
  if (
    name ||
    plan.previewLessonKeys !== undefined ||
    plan.wordKinds !== undefined ||
    plan.focusLessonKey !== undefined ||
    plan.batchMode !== undefined ||
    plan.dailyLessonModes !== undefined ||
    plan.practice !== undefined
  ) {
    return {
      days: plan.days,
      ...(name ? { name } : {}),
      ...(plan.previewLessonKeys !== undefined ? { previewLessonKeys: plan.previewLessonKeys } : {}),
      ...(plan.wordKinds !== undefined ? { wordKinds: plan.wordKinds } : {}),
      ...(plan.focusLessonKey !== undefined ? { focusLessonKey: plan.focusLessonKey } : {}),
      ...(plan.batchMode !== undefined ? { batchMode: plan.batchMode } : {}),
      ...(plan.dailyLessonModes !== undefined ? { dailyLessonModes: plan.dailyLessonModes } : {}),
      ...(plan.practice !== undefined ? { practice: plan.practice } : {}),
    }
  }
  return plan.days
}
