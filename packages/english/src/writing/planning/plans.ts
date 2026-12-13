import { supabase } from '@rosie/core'
import type { CourseRecord } from '../course/catalog'
import type { Grade } from '../types'
import type { WritingPlan } from './week'

const table = 'english_writing_weekly_plans'
const columns = 'week_start,grade,goals,revision'

export async function readPlan(owner: string, monday: string) {
  const { data, error } = await supabase.from(table).select(columns)
    .eq('user_id', owner).eq('week_start', monday).maybeSingle<WritingPlan>()
  if (error) throw error
  return data
}

// A missing result means another device has already created or changed this week.
export async function savePlan(owner: string, plan: WritingPlan) {
  const { week_start, grade, goals, revision } = plan
  const query = revision === 0
    ? supabase.from(table).insert({ user_id: owner, week_start, grade, goals })
    : supabase.from(table).update({ grade, goals, revision: revision + 1 })
      .eq('user_id', owner).eq('week_start', week_start).eq('revision', revision)
  const { data, error } = await query.select(columns).maybeSingle<WritingPlan>()
  if (error?.code === '23505') return null
  if (error) throw error
  return data
}

// Keep the six course books out of the home page's initial bundle. Only fetch
// completion dates, never titles, responses or manuscript text.
export async function readLessonDates(owner: string, grade: Grade) {
  const { years, projectKey, projectProgress } = await import('../course/catalog')
  const projects = years[grade]
  const { data, error } = await supabase.from('english_writing_works')
    .select('id,task_key,mode,finished,lesson_dates:content->lessonDates')
    .eq('user_id', owner).eq('mode', 'daily').in('task_key', projects.map(projectKey))
    .order('updated_at', { ascending: false }).order('id')
    .returns<CourseRecord[]>()
  if (error) throw error
  return projects.flatMap(project => projectProgress(project, data).dates)
}
