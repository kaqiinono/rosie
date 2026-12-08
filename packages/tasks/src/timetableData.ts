import type { supabase } from '@rosie/core'
import type { TimetableData } from './types'

export const timetableTables = {
  preferences: 'task_timetable_preferences',
  courses: 'task_courses',
  rules: 'task_timetable_rules',
  exceptions: 'task_course_exceptions',
  calendars: 'task_calendars',
} as const
type DataKey = keyof typeof timetableTables
type Row<K extends DataKey> = TimetableData[K][number]

export async function loadTimetableRows<K extends DataKey>(db: Pick<typeof supabase, 'from'>, key: K, userId: string): Promise<Row<K>[]> {
  const rows: Row<K>[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db
      .from(timetableTables[key])
      .select('*')
      .eq('user_id', userId)
      .order('id')
      .range(offset, offset + 499)
    if (error) throw error
    rows.push(...((data ?? []) as Row<K>[]))
    if (!data || data.length < 500) break
  }
  return rows
}

export async function loadHomeworkTimetable(db: Pick<typeof supabase, 'from'>, userId: string) {
  const [courses, rules, exceptions, preferences] = await Promise.all([
    loadTimetableRows(db, 'courses', userId), loadTimetableRows(db, 'rules', userId),
    loadTimetableRows(db, 'exceptions', userId), loadTimetableRows(db, 'preferences', userId),
  ])
  return { courses, rules, exceptions, preferences }
}
