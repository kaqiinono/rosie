import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { MathDayProgress, MathWeeklyPlan, TodayPlanSubjectKey, WeekDayProgress, WeeklyPlan } from '@rosie/core'
import { businessDate, businessDayRange } from '@rosie/core/calendar'
import { englishPlanDayCompleted } from '@rosie/english/utils/englishPlanDate'
import { parsePlanDataFromSupabase } from '@rosie/english/utils/weeklyPlanPayload'
import { ensureMathPlanAssignmentIds, mathAssignmentsForDate, normalizeMathPlanProgress } from '@rosie/math-kit/utils/math-helpers'
import { completedChineseBatch } from '@/lib/home-study-progress'

export type PlanProgress = {
  calc?: { done: boolean; target: number }
  english: (WeeklyPlan & { done: boolean })[]
  adaptive?: { id: string; done: boolean }
  math: ReturnType<typeof mathAssignmentsForDate>
  chinese?: {
    id: string
    book: string
    kind: 'special' | 'roadmap'
    done: boolean
    specialHref?: string
    lessonKeys?: string[]
    quizTypes?: string[]
  }
}

async function calcProgress(db: SupabaseClient, userId: string, day: string) {
  const [strategy, sessions, { storedCalcTarget, todayProgressFromSummaries }] = await Promise.all([
    db.from('calc_settings').select('count_mode,last_count,selected_blocks,mixed_ops')
      .eq('user_id', userId).eq('is_active', true).maybeSingle(),
    db.from('calc_sessions').select('date,correct_count,retry_count,wrong_count')
      .eq('user_id', userId).eq('date', day),
    import('@rosie/calc/utils/calc-today-from-summaries'),
  ])
  if (strategy.error) throw strategy.error
  if (sessions.error) throw sessions.error
  const target = storedCalcTarget(strategy.data)
  return { target, done: target > 0 && todayProgressFromSummaries(sessions.data, day).todayProblems >= target }
}

async function englishProgress(db: SupabaseClient, userId: string, day: string, ids?: string[]) {
  const planIds = ids?.filter(id => /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))
  if (planIds?.length === 0) return []
  // The board needs all assigned days to partition a multi-date task, but only
  // today's progress. Exclude stored quizzes, pending sessions and reports.
  const query = db.from('weekly_plans')
    .select(`id,week_start,unit,lesson,week_start_day,new_words_per_day,plan_kind,plan_data,today:progress_data->"${day}"`)
    .eq('user_id', userId).order('week_start', { ascending: false })
  if (planIds && planIds.length <= 100) query.in('id', planIds)
  const { data, error } = await query.returns<{
    id: string; week_start: string; unit: string; lesson: string; week_start_day: number | null
    new_words_per_day: number | null; plan_kind: string; plan_data: unknown; today: WeekDayProgress | null
  }[]>()
  if (error) throw error
  return data.map(row => {
    const plan: WeeklyPlan = {
      id: row.id, weekStart: row.week_start, unit: row.unit, lesson: row.lesson,
      weekStartDay: row.week_start_day ?? 4, newWordsPerDay: row.new_words_per_day ?? 3,
      ...(row.plan_kind === 'daily' ? { planKind: 'daily' } : {}),
      ...parsePlanDataFromSupabase(row.plan_data),
      progress: row.today ? { [day]: row.today } : {},
    }
    return { ...plan, done: englishPlanDayCompleted(plan, day) }
  })
}

async function adaptiveProgress(db: SupabaseClient, userId: string, day: string) {
  const { data, error } = await db.from('adaptive_word_plans')
    .select('id,adaptive_daily_progress(all_done)')
    .eq('user_id', userId).eq('status', 'active').is('archived_at', null)
    .eq('adaptive_daily_progress.user_id', userId).eq('adaptive_daily_progress.practice_date', day)
    .maybeSingle()
  if (error) throw error
  // Only a settled round can complete a task. A missing ledger row is not a
  // zero-work success, even if no more words are currently due.
  if (data) return { id: data.id, done: data.adaptive_daily_progress[0]?.all_done === true }
}

async function mathProgress(db: SupabaseClient, userId: string, day: string) {
  const { data, error } = await db.from('math_weekly_plans')
    .select(`id,week_start,lesson_id,week_start_day,problems_per_day,random_status,plan_data,today:progress_data->"${day}"`)
    .eq('user_id', userId).contains('plan_data', JSON.stringify([{ date: day }]))
    .returns<{
      id: string; week_start: string; lesson_id: string; week_start_day: number | null; problems_per_day: number | null
      random_status: MathWeeklyPlan['randomStatus'] | null; plan_data: MathWeeklyPlan['days']; today: MathDayProgress | null
    }[]>()
  if (error) throw error
  return mathAssignmentsForDate(data.map(row => {
    const days = ensureMathPlanAssignmentIds(row.plan_data.filter(item => item.date === day))
    return {
      id: row.id, weekStart: row.week_start, lessonId: row.lesson_id, weekStartDay: row.week_start_day ?? 4,
      problemsPerDay: row.problems_per_day ?? 3, randomStatus: row.random_status ?? undefined, days,
      progress: normalizeMathPlanProgress(days, row.today ? { [day]: row.today } : {}),
    }
  }), day)
}

async function chineseProgress(db: SupabaseClient, userId: string, day: string): Promise<PlanProgress['chinese']> {
  const [special, roadmap] = await Promise.all([
    import('@/lib/chinese-special-practice').then(({ readActiveSpecialPlanProgress }) => readActiveSpecialPlanProgress(db, userId)),
    db.from('chinese_roadmap_plans')
      .select('id,status,book_slug,quiz_types,current_lesson_key,lessons_per_batch,completed_lesson_keys')
      .eq('user_id', userId).is('archived_at', null).in('status', ['active', 'completed'])
      .order('status').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
  ])
  if (special) return {
    kind: 'special', id: special.id, book: special.book, specialHref: special.specialHref,
    done: special.total > 0 && special.completed >= special.total && !!special.lastSubmittedAt &&
      businessDate(special.lastSubmittedAt) === day,
  }
  if (roadmap.error) throw roadmap.error
  const plan = roadmap.data
  if (!plan) return
  const { start, end } = businessDayRange(day)
  const { data: runs, error } = await db.from('chinese_roadmap_plan_lesson_runs')
    .select('startedAt:started_at,lessonKey:lesson_key,completed')
    .eq('user_id', userId).eq('plan_id', plan.id).or('source.eq.plan,source.is.null')
    .gte('finished_at', start).lt('finished_at', end).order('finished_at', { ascending: false })
  if (error) throw error
  const batches = new Map<string, typeof runs>()
  for (const run of runs) {
    const batch = batches.get(run.startedAt) ?? []
    batch.push(run)
    batches.set(run.startedAt, batch)
  }
  const batch = [...batches.values()].find(completedChineseBatch)
  if (!batch && plan.status === 'completed') return
  const book = plan.book_slug
  let lessonKeys = batch?.map(run => run.lessonKey) ?? [plan.current_lesson_key]
  if ((batch?.length ?? plan.lessons_per_batch) > 1) {
    const { orderedPlanLessonKeys, currentBatchLessonKeys } = await import('@rosie/chinese/roadmap-plan')
    const lessons = await db.from('chinese_lessons')
      .select('lessonKey:lesson_key,grade,semester,unit,lesson,lessonTitle:lesson_title,lessonKind:lesson_kind,sortOrder:sort_order,recallPhrases:recall_phrases')
      .eq('grade', book === 'g1b' ? 1 : 2).eq('semester', book === 'g2a' ? '上' : '下')
    if (lessons.error) throw lessons.error
    const ordered = orderedPlanLessonKeys(lessons.data, book)
    lessonKeys = batch ? lessonKeys.sort((a, b) => ordered.indexOf(a) - ordered.indexOf(b))
      : currentBatchLessonKeys(ordered, plan.current_lesson_key, plan.lessons_per_batch, new Set(plan.completed_lesson_keys))
  }
  // Saved runs contain only the phases present in each lesson. The assignment
  // link uses the plan's configured quiz types, including phases absent there.
  return { kind: 'roadmap', id: plan.id, book, lessonKeys, quizTypes: plan.quiz_types, done: !!batch }
}

/** Read only persisted activity for the requested owner's bound subjects. */
export async function loadPlanProgress(
  db: SupabaseClient, userId: string, day: string, subjects: ReadonlySet<TodayPlanSubjectKey>,
  bound: { englishIds?: string[]; adaptive: boolean },
): Promise<PlanProgress> {
  const [calc, english, adaptive, math, chinese] = await Promise.all([
    subjects.has('calc') ? calcProgress(db, userId, day) : undefined,
    subjects.has('english') ? englishProgress(db, userId, day, bound.englishIds) : [],
    subjects.has('english') && bound.adaptive ? adaptiveProgress(db, userId, day) : undefined,
    subjects.has('math') ? mathProgress(db, userId, day) : [],
    subjects.has('chinese') ? chineseProgress(db, userId, day) : undefined,
  ])
  return { calc, english, adaptive, math, chinese }
}
