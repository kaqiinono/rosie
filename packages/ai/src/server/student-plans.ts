import { isPlanProblemDone, planAssignmentId } from '@rosie/core/plan-assignments'
import type { AiSubject } from '../types'
import type { StudentActivePlan } from './student-profile'

export interface PlanRow {
  plan_kind?: string
  random_mode?: string | null
  random_status?: string | null
  week_start?: string
  unit?: string
  lesson?: string
  lesson_id?: string
  lesson_key?: string
  plan_data?: unknown
  progress_data?: unknown
  days?: unknown
  progress?: unknown
}

interface PlanDay {
  date?: unknown
  newWordKeys?: unknown
  problems?: unknown
  newRecognizeKeys?: unknown
  newWriteKeys?: unknown
}

function arrayLength(value: unknown): number {
  return Array.isArray(value) ? value.length : 0
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function planDays(row: PlanRow, subject: AiSubject): PlanDay[] {
  if (subject === 'chinese') return Array.isArray(row.days) ? (row.days as PlanDay[]) : []
  if (Array.isArray(row.plan_data)) return row.plan_data as PlanDay[]
  const plan = asRecord(row.plan_data)
  return Array.isArray(plan.days) ? (plan.days as PlanDay[]) : []
}

export function englishPlanForToday(rows: PlanRow[], today: string) {
  const plans = rows.filter(row => planDays(row, 'english').some(day =>
    day.date === today && arrayLength(day.newWordKeys) > 0))
  const selected = plans.find(row => row.plan_kind === 'daily') ?? plans[0]
  return {
    plan: summarizePlan(selected ?? null, 'english', today),
    preferAssignment: selected?.plan_kind === 'daily' || !!asRecord(selected?.plan_data).practice,
  }
}

export function summarizeMathMultiDayPlan(rows: PlanRow[], today: string): StudentActivePlan | null {
  const titles = new Set<string>()
  const lessonIds = new Set<string>()
  let startDate = today
  let endDate = today
  let todayAssigned = 0
  let done = 0
  let overdue = 0
  for (const row of rows) {
    if (!row.week_start || row.week_start > today || row.random_status === 'paused') continue
    const days = planDays(row, 'math')
    const progress = asRecord(row.progress_data)
    const meta = asRecord(progress.__planMeta)
    const lastDay = days.at(-1)?.date
    const end = typeof meta.planEnd === 'string' ? meta.planEnd
      : typeof lastDay === 'string' ? lastDay : row.week_start
    if (end < today) continue
    if (row.week_start < startDate) startDate = row.week_start
    if (end > endDate) endDate = end
    titles.add(typeof meta.name === 'string' && meta.name ? meta.name : '数学多日计划')
    for (const id of Array.isArray(meta.lessonIds) ? meta.lessonIds : [row.lesson_id]) {
      if (id) lessonIds.add(String(id))
    }
    const deferred = new Set<string>()
    if (Array.isArray(meta.deferredBatches)) {
      for (const batch of meta.deferredBatches) {
        const ids = asRecord(batch).sourceAssignmentIds
        if (Array.isArray(ids)) ids.forEach(id => deferred.add(String(id)))
      }
    }
    for (const day of days) {
      const date = day.date
      if (typeof date !== 'string' || date > today || !Array.isArray(day.problems)) continue
      const keys = asRecord(progress[date]).doneKeys
      const completed = new Set(Array.isArray(keys) ? keys.map(String) : [])
      for (const value of day.problems) {
        const { key, assignmentId } = asRecord(value)
        if (typeof key !== 'string') continue
        const problem = { key, assignmentId: typeof assignmentId === 'string' ? assignmentId : undefined }
        const solved = isPlanProblemDone(problem, date, completed)
        if (date === today) {
          todayAssigned++
          if (solved) done++
        } else if (!row.random_mode && !solved && !deferred.has(planAssignmentId(problem, date))) {
          overdue++
        }
      }
    }
  }
  if (!titles.size) return null
  return {
    kind: 'math_multi_day', title: [...titles].join('、'), startDate, endDate,
    lessonIds: [...lessonIds], todayAssigned, todayCompleted: todayAssigned > 0 && done === todayAssigned, overdue,
  }
}

export function summarizePlan(row: PlanRow | null, subject: AiSubject, today: string) {
  if (!row?.week_start) return null
  const day = planDays(row, subject).find((candidate) => candidate.date === today)
  const assigned =
    subject === 'english'
      ? arrayLength(day?.newWordKeys)
      : subject === 'math'
        ? arrayLength(day?.problems)
        : arrayLength(day?.newRecognizeKeys) + arrayLength(day?.newWriteKeys)
  const progress = asRecord(subject === 'chinese' ? row.progress : row.progress_data)
  const todayProgress = asRecord(progress[today])
  const completed =
    todayProgress.quizDone === true ||
    (assigned > 0 && arrayLength(todayProgress.doneKeys) >= assigned) ||
    typeof todayProgress.completedAt === 'string'
  const focus =
    subject === 'english'
      ? [row.unit, row.lesson].filter(Boolean).join(' / ')
      : subject === 'math'
        ? (row.lesson_id ?? '')
        : (row.lesson_key ?? '')
  return {
    weekStart: row.week_start,
    focus,
    todayAssigned: assigned,
    todayCompleted: completed,
  }
}
