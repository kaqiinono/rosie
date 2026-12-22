import { parseSpellingMode } from './spellingTraining'
import type { DailyPlanLessonMode, EnglishPlanPractice, EnglishPlanQuizType, WeeklyPlan, WeeklyPlanDay } from '@rosie/core'

/** Reverse `unit` / `lesson` comma lists saved on `WeeklyPlan`. */
export function parsePlanLessons(plan: WeeklyPlan): { unit: string; lesson: string }[] {
  const units = plan.unit
    .split(/\s*,\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
  const lessons = plan.lesson
    .split(/\s*,\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (units.length === 0) return []
  const n = Math.max(units.length, lessons.length)
  const out: { unit: string; lesson: string }[] = []
  for (let i = 0; i < n; i++) {
    out.push({
      unit: units[i] ?? units[0]!,
      lesson: lessons[i] ?? lessons[lessons.length - 1]! ?? '',
    })
  }
  return out
}

function isPlanQuizType(value: unknown): value is EnglishPlanQuizType {
  return value === 'A' || value === 'B' || value === 'C' || value === 'D' || value === 'E' || value === 'F'
}

function parseDailySelection(raw: unknown): WeeklyPlan['dailySelection'] {
  if (!raw || typeof raw !== 'object') return undefined
  const { stages, units, lessons } = raw as Record<string, unknown>
  if (!Array.isArray(stages) || !stages.every(stage => typeof stage === 'string') ||
      !Array.isArray(units) || !units.every(unit => unit && typeof unit.stage === 'string' && typeof unit.unit === 'string') ||
      !Array.isArray(lessons) || !lessons.every(lesson => lesson && typeof lesson.stage === 'string' &&
        typeof lesson.unit === 'string' && typeof lesson.lesson === 'string')) return undefined
  return { stages, units, lessons }
}

function parsePractice(raw: unknown): EnglishPlanPractice | undefined {
  if (!raw || typeof raw !== 'object') return undefined
  const { mode, spellingMode, consolidateTypes, previewTypes, previewDailyCounts } = raw as Record<string, unknown>
  if (mode !== 'adaptive' && mode !== 'all' && mode !== 'random') return undefined
  return {
    mode,
    ...(spellingMode ? { spellingMode: parseSpellingMode(spellingMode) } : {}),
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
  dailySelection?: WeeklyPlan['dailySelection']
  dailyWordEntryIds?: WeeklyPlan['dailyWordEntryIds']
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
      dailySelection?: unknown
      dailyWordEntryIds?: unknown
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
      const dailySelection = parseDailySelection(o.dailySelection)
      const dailyWordEntryIds = o.dailyWordEntryIds && typeof o.dailyWordEntryIds === 'object' && !Array.isArray(o.dailyWordEntryIds)
        ? Object.fromEntries(Object.entries(o.dailyWordEntryIds).filter(
          (entry): entry is [string, string] => typeof entry[1] === 'string' && entry[1].length > 0,
        ))
        : undefined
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
        ...(dailySelection !== undefined ? { dailySelection } : {}),
        ...(dailyWordEntryIds !== undefined ? { dailyWordEntryIds } : {}),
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
      dailySelection?: WeeklyPlan['dailySelection']
      dailyWordEntryIds?: WeeklyPlan['dailyWordEntryIds']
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
    plan.dailySelection !== undefined ||
    plan.dailyWordEntryIds !== undefined ||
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
      ...(plan.dailySelection !== undefined ? { dailySelection: plan.dailySelection } : {}),
      ...(plan.dailyWordEntryIds !== undefined ? { dailyWordEntryIds: plan.dailyWordEntryIds } : {}),
      ...(plan.dailyLessonModes !== undefined ? { dailyLessonModes: plan.dailyLessonModes } : {}),
      ...(plan.practice !== undefined ? { practice: plan.practice } : {}),
    }
  }
  return plan.days
}
