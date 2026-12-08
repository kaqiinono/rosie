'use client'

import { createUserSessionStore, supabase, useAuth } from '@rosie/core'
import { DEFAULT_TIMETABLE_PREFERENCES, isHomeworkTimeRange, withHomeworkTimeRange } from './timetable'
import { loadHomeworkTimetable, loadTimetableRows, timetableTables as tables } from './timetableData'
import type { TimetableData, TimetableCourse, TimetablePreferences, CourseInput, CoursePriority, HomeworkTimeRange, HomeworkTimeScope, RuleInput } from './types'

type DataKey = keyof typeof tables
type Row<K extends DataKey> = TimetableData[K][number]

const store = createUserSessionStore<TimetableData>('timetable', {
  empty: { preferences: [], courses: [], rules: [], exceptions: [], calendars: [] },
  fetch: async userId => {
    const [homeworkTimetable, calendars] = await Promise.all([
      loadHomeworkTimetable(supabase, userId), loadTimetableRows(supabase, 'calendars', userId),
    ])
    return { ...homeworkTimetable, calendars }
  },
})

export function useTimetableData() {
  const { user } = useAuth()
  const state = store.useSessionData(user)
  async function refresh() {
    if (user) await store.refreshInBackground(user.id)
  }
  function owner() {
    if (!user) throw new Error('请先登录。')
    return user.id
  }

  async function mutateRpc(name: string, args: Record<string, unknown>) {
    const userId = owner()
    const { data, error } = await supabase.rpc(name, args)
    if (error) throw new Error(error.message)
    // A committed mutation remains successful if the subsequent read fails.
    await store.refreshInBackground(userId).catch(() => {})
    return data
  }

  const saveCourse = (course: CourseInput, rules: RuleInput[], effective?: string) =>
    mutateRpc('task_save_course', { p_course: course, p_rules: rules, p_effective_from: effective ?? null })
  const setCoursePriority = (course: TimetableCourse, priority: CoursePriority) =>
    mutateRpc('task_set_course_priority', { p_course: course.id, p_revision: course.rules_revision ?? null, p_priority: priority })
  const setCoursePreferences = (course: TimetableCourse, priority: CoursePriority, outbound: number, returnMinutes: number) =>
    mutateRpc('task_set_course_preferences', { p_course: course.id, p_revision: course.rules_revision ?? null,
      p_priority: priority, p_outbound: outbound, p_return: returnMinutes })
  const setArchived = (course: TimetableCourse, archived: boolean) =>
    mutateRpc('task_set_course_archived', { p_course: course.id, p_revision: course.rules_revision, p_archived: archived })
  const copyCalendar = async (source: string, target: string, name: string, start: string, end: string | null) =>
    String(await mutateRpc('task_copy_calendar', { p_source: source, p_target: target, p_name: name, p_start: start, p_end: end }))

  async function savePreferences(update: (current: TimetablePreferences) => TimetablePreferences) {
    const userId = owner()
    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await supabase.from(tables.preferences).select('*').eq('user_id', userId).maybeSingle()
      if (error) throw new Error(error.message)
      const current = data as Row<'preferences'> | null
      const settings = { ...update(current?.settings ?? DEFAULT_TIMETABLE_PREFERENCES), settings_revision: crypto.randomUUID() }

      // Both preference editors merge into the latest row and retry concurrent saves.
      const table = supabase.from(tables.preferences)
      const query = current ? table.update({ settings }).eq('user_id', userId) : table.insert({ user_id: userId, settings })
      if (current) {
        const revision = current.settings.settings_revision
        if (revision) query.eq('settings->>settings_revision', revision)
        else query.is('settings->>settings_revision', null)
      }
      const result = await query.select('*').maybeSingle()
      if (!current && result.error?.code === '23505') continue
      if (result.error) throw new Error(result.error.message)
      if (!result.data) continue
      const saved = result.data as Row<'preferences'>
      store.patchSessionData(userId, previous => ({ ...previous, preferences: [saved] }))
      await store.refreshInBackground(userId).catch(() => {})
      return
    }
    throw new Error('课表设置刚刚更新，请重试。')
  }

  const saveDisplayPreferences = (settings: TimetablePreferences) => savePreferences(current => ({
    ...current, ...settings, homework_time: current.homework_time,
  }))

  async function saveHomeworkTime(date: string, range: HomeworkTimeRange, scope: HomeworkTimeScope) {
    if (!isHomeworkTimeRange(range)) throw new Error('结束时间必须晚于开始时间。')
    await savePreferences(current => ({
      ...current, homework_time: withHomeworkTimeRange(current.homework_time, date, range, scope),
    }))
  }

  async function save<K extends 'calendars' | 'exceptions'>(
    key: K, input: Omit<Row<K>, 'id' | 'user_id' | 'created_at'> & { id?: string },
  ) {
    const userId = owner()
    const onConflict = { calendars: 'id', exceptions: 'user_id,rule_id,original_date' }[key]
    const { data, error } = await supabase.from(tables[key])
      .upsert({ ...input, user_id: userId }, { onConflict }).select('id').single()
    if (error) throw new Error(error.message)
    await store.refreshInBackground(userId).catch(() => {})
    return { id: String(data.id) }
  }

  async function removeException(id: string) {
    const userId = owner()
    const { error } = await supabase.from(tables.exceptions).delete().eq('user_id', userId).eq('id', id)
    if (error) throw new Error(error.message)
    await store.refreshInBackground(userId).catch(() => {})
  }

  return { ...state, user, refresh, save, saveCourse, saveDisplayPreferences, saveHomeworkTime,
    setCoursePriority, setCoursePreferences, setArchived, copyCalendar, removeException }
}
