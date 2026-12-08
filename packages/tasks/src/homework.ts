import type { PracticeBinding } from './practiceEntries'
import { dateAfter } from './time'

export type HomeworkSubject = 'chinese' | 'math' | 'english' | 'life'
export type HomeworkCycle = 'daily' | 'weekly' | 'biweekly' | 'three_weekly' | 'monthly' | 'custom'
export type HomeworkCompletionMode = 'count' | 'checklist'
export const HOMEWORK_PRIORITIES = ['P0', 'P1', 'P2', 'P3', 'P4'] as const
export type HomeworkPriority = (typeof HOMEWORK_PRIORITIES)[number]

export const HOMEWORK_SUBJECTS: Record<HomeworkSubject, string> = {
  chinese: '语文',
  math: '数学',
  english: '英语',
  life: '习惯',
}
export const HOMEWORK_CYCLES: Record<HomeworkCycle, string> = {
  daily: '每天',
  weekly: '每周',
  biweekly: '每两周',
  three_weekly: '每三周',
  monthly: '每月',
  custom: '自定义',
}
export const HOMEWORK_SUBJECT_COLORS: Record<HomeworkSubject, 'red' | 'blue' | 'green' | 'amber'> =
  {
    chinese: 'red',
    math: 'blue',
    english: 'green',
    life: 'amber',
  }
export const MAX_HOMEWORK_MINUTES = 120
export const HOMEWORK_WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
/** 周一排在前面，值沿用 0=周日 … 6=周六。 */
export const HOMEWORK_WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

export interface Homework {
  id: string
  user_id: string
  name: string
  subject: HomeworkSubject
  priority: HomeworkPriority
  cycle: HomeworkCycle
  /** Null keeps the original occurrence and flower rules. */
  completion_mode?: HomeworkCompletionMode | null
  /** Legacy daily setting, retained for existing templates and course snapshots. */
  include_weekends?: boolean
  schedule_include_weekends?: boolean | null
  times_per_week: number | null
  times_per_cycle: number | null
  start_weekday: number | null
  end_weekday: number | null
  start_date: string | null
  end_date: string | null
  estimated_minutes: number
  notes: string
  enabled: boolean
  created_at: string
  updated_at: string
  practice_binding?: PracticeBinding | null
}

/** 表单与写库共用的字段；id 存在表示编辑。 */
export type HomeworkInput = Omit<Homework, 'id' | 'user_id' | 'created_at' | 'updated_at'>

export const EMPTY_HOMEWORK: HomeworkInput = {
  name: '',
  subject: 'chinese',
  priority: 'P2',
  cycle: 'daily',
  include_weekends: false,
  times_per_week: null,
  times_per_cycle: null,
  start_weekday: null,
  end_weekday: null,
  start_date: null,
  end_date: null,
  estimated_minutes: 20,
  notes: '',
  enabled: true,
}

export function needsCycleStart(cycle: HomeworkCycle): boolean {
  return cycle === 'biweekly' || cycle === 'three_weekly'
}

export function supportsPeriodMode(input: Pick<Homework, 'subject' | 'cycle'>): boolean {
  return input.subject !== 'life' && (input.cycle === 'weekly' || needsCycleStart(input.cycle))
}

export function usesCycleCount(cycle: HomeworkCycle): boolean {
  return needsCycleStart(cycle) || cycle === 'monthly'
}

export function describeNextHomeworkDates(
  item: Pick<Homework, 'cycle' | 'times_per_cycle' | 'start_date' | 'completion_mode'>,
): string {
  if (item.completion_mode || !needsCycleStart(item.cycle) || item.times_per_cycle !== 1 || !item.start_date) return ''
  const cycleDays = item.cycle === 'biweekly' ? 14 : 21
  const generatedOn = dateAfter(item.start_date, cycleDays)
  const endsOn = dateAfter(item.start_date, cycleDays + 7)
  return `下次生成日期 ${generatedOn}，下次结束日期 ${endsOn}`
}

/** 周期切换后补齐/清理该周期对应的字段，保证与数据库约束一致。 */
export function withCycle(
  input: HomeworkInput,
  cycle: HomeworkCycle,
  today: string,
): HomeworkInput {
  const start = input.start_date || today
  return {
    ...input,
    cycle,
    times_per_week: cycle === 'weekly' ? input.times_per_week ?? 1 :
      cycle === 'custom' && input.subject === 'life' ? 1 : null,
    ...(cycle === 'custom' && input.subject !== 'life'
      ? { completion_mode: input.practice_binding?.rows.length ? 'checklist' : 'count' } : {}),
    times_per_cycle: usesCycleCount(cycle) ? input.times_per_cycle ?? 1 : null,
    start_weekday: cycle === 'weekly' ? input.start_weekday ?? 1 : null,
    end_weekday: cycle === 'weekly' ? input.end_weekday ?? 0 : null,
    start_date: needsCycleStart(cycle) || cycle === 'custom' ? start : null,
    end_date: cycle === 'custom' ? input.end_date ?? start : null,
  }
}

/** 每周窗口内可选的天数（支持跨周，如周五到周一）。 */
export function weekdaySpan(start: number, end: number): number {
  return ((end - start + 7) % 7) + 1
}

export function homeworkIncludesWeekends(item: Pick<Homework, 'cycle' | 'include_weekends' | 'schedule_include_weekends'> & Partial<Pick<Homework, 'subject'>>): boolean {
  return item.schedule_include_weekends ?? (item.cycle !== 'daily' || item.subject === 'life' || item.include_weekends !== false)
}

/** 返回第一条错误提示；通过校验返回空串。 */
export function validateHomework(input: HomeworkInput): string {
  if (input.include_weekends !== undefined && typeof input.include_weekends !== 'boolean') return '请选择是否包含周末。'
  if (input.schedule_include_weekends != null && typeof input.schedule_include_weekends !== 'boolean') return '请选择是否包含周末。'
  if (!input.name.trim()) return '请填写作业名称。'
  if (!HOMEWORK_PRIORITIES.includes(input.priority)) return '请选择作业优先级。'
  if (input.name.trim().length > 120) return '作业名称最多 120 个字。'
  if (
    !Number.isInteger(input.estimated_minutes) ||
    input.estimated_minutes < 0 ||
    input.estimated_minutes > MAX_HOMEWORK_MINUTES
  ) {
    return `预计耗时应为 0–${MAX_HOMEWORK_MINUTES} 分钟。`
  }
  if (input.notes.length > 2000) return '备注最多 2000 个字。'
  if (input.completion_mode != null &&
      (!(supportsPeriodMode(input) || input.cycle === 'custom' && input.subject !== 'life') ||
        !['checklist', 'count'].includes(input.completion_mode))) return '请选择适用于本周期的完成方式。'
  if (input.cycle === 'daily') return ''
  if (usesCycleCount(input.cycle)) {
    const count = input.times_per_cycle
    if (count == null || !Number.isInteger(count) || count < 1 || count > 2147483647)
      return '每周期完成次数须为有效的正整数。'
    if (needsCycleStart(input.cycle) && !input.start_date) return '请选择周期开始日期。'
    return ''
  }
  const singleWindow = input.cycle === 'custom' && !!input.completion_mode
  if (singleWindow && (input.times_per_week != null || input.times_per_cycle != null)) return '请重新保存自定义作业的起止日期。'
  if (!singleWindow && (
    !Number.isInteger(input.times_per_week) ||
    (input.times_per_week ?? 0) < 1 ||
    (input.times_per_week ?? 0) > (input.completion_mode ? 2147483647 : 7)
  )) {
    return input.completion_mode ? '周期目标次数须为有效的正整数。' : '每周次数应为 1–7。'
  }
  if (input.cycle === 'weekly') {
    const { start_weekday: start, end_weekday: end } = input
    if (start == null || end == null)
      return '请选择开始星期和结束星期。'
    const span = weekdaySpan(start, end)
    const days = homeworkIncludesWeekends(input) ? span : Array.from({ length: span }, (_, offset) =>
      (start + offset) % 7).filter(day => day !== 0 && day !== 6).length
    if (!days) return '当前周期只有周末，请调整起止星期或勾选「包含周末」。'
    if (!input.completion_mode && (input.times_per_week ?? 0) > days)
      return '每周次数不能超过生效时段内的天数。'
    return ''
  }
  if (!input.start_date || !input.end_date) return '请选择开始日期和结束日期。'
  if (input.end_date < input.start_date) return '结束日期不能早于开始日期。'
  if (!homeworkIncludesWeekends(input)) {
    const day = new Date(`${input.start_date}T12:00Z`).getUTCDay()
    if ((day === 0 || day === 6) && dateAfter(input.start_date, day === 6 ? 2 : 1) > input.end_date)
      return '当前周期只有周末，请调整起止日期或勾选「包含周末」。'
  }
  return ''
}

/** 列表里的周期说明，如「每周 · 周一至周五 · 3 次」。 */
export function describeSchedule(
  item: Pick<
    Homework,
    'cycle' | 'completion_mode' | 'include_weekends' | 'schedule_include_weekends' | 'times_per_week' | 'times_per_cycle' | 'start_weekday' | 'end_weekday' | 'start_date' | 'end_date'
  >,
  { compact = false, weeklyGroups = false }: { compact?: boolean; weeklyGroups?: boolean } = {},
): string {
  if (item.completion_mode) {
    if (item.cycle === 'custom') return `自定义 · ${item.start_date} 至 ${item.end_date} · 1 份作业`
    const target = item.completion_mode === 'checklist' ? '内容清单' : `完成 ${item.times_per_week ?? item.times_per_cycle ?? 1} 次`
    const range = item.cycle === 'weekly'
      ? `${HOMEWORK_WEEKDAYS[item.start_weekday ?? 1]}至${HOMEWORK_WEEKDAYS[item.end_weekday ?? 0]}`
      : `从 ${item.start_date} 起`
    return [HOMEWORK_CYCLES[item.cycle], ...(compact ? [] : [range]), target].join(' · ')
  }
  const weeklyCount = `每周 ${item.times_per_week ?? 1} ${weeklyGroups ? '组' : '次'}`
  if (compact) {
    if (item.cycle === 'daily') return homeworkIncludesWeekends(item) ? '每天 1 次' : '工作日每天 1 次'
    if (usesCycleCount(item.cycle)) return `${HOMEWORK_CYCLES[item.cycle]} ${item.times_per_cycle} 次`
    return item.cycle === 'custom' ? `自定义 · ${weeklyCount}` : weeklyCount
  }
  if (item.cycle === 'daily') return homeworkIncludesWeekends(item) ? '每天 · 包含周末' : '每天 · 仅周一至周五'
  if (item.cycle === 'monthly') return `每个自然月完成 ${item.times_per_cycle} 次`
  if (needsCycleStart(item.cycle)) {
    const rule = `从 ${item.start_date} 起，${HOMEWORK_CYCLES[item.cycle]}完成 ${item.times_per_cycle} 次`
    const nextDates = describeNextHomeworkDates(item)
    return nextDates ? `${rule}。${nextDates}` : rule
  }
  if (item.cycle === 'weekly' && item.start_weekday != null && item.end_weekday != null) {
    const range =
      item.start_weekday === item.end_weekday
        ? HOMEWORK_WEEKDAYS[item.start_weekday]
        : `${HOMEWORK_WEEKDAYS[item.start_weekday]}至${HOMEWORK_WEEKDAYS[item.end_weekday]}`
    return weeklyGroups ? `${range} · ${weeklyCount}` : `每周 · ${range} · ${weeklyCount}`
  }
  return `自定义 · ${item.start_date ?? ''} 至 ${item.end_date ?? ''} · ${weeklyCount}`
}
