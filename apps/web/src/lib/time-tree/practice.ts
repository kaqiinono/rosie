import { entryHref, homeworkIncludesWeekends, homeworkOccurrenceWindow, homeworkPeriod, nextHomeworkDate, scheduledPracticeRow, validateEntry,
  type Homework, type PracticeBinding, type PracticeEntryRow } from '@rosie/tasks'
import { dayOf, type TreeData, type WorkStep } from './types'
import { isCycleHomework } from './cycleHomework'

export interface PracticeProgress {
  binding: PracticeBinding
  nextId: string | null
  exhausted: boolean
  activeOccurrence: string | null
}
export interface StepPractice {
  questions?: { completed: string[]; added: string[] }
  calendarBased?: boolean
  key: string
  name: string
  row: PracticeEntryRow | null
  /** Frozen consecutive content batch. Missing on legacy single-item snapshots. */
  items?: { row: PracticeEntryRow; href: string }[]
  href: string | null
  exhausted: boolean
}

export function isPastPracticeStep(step: WorkStep, today: string) {
  return (step.planned ?? step.scheduled) < today || (isCycleHomework(step) && step.deadline < today)
}

export function keepsPastPractice(step: WorkStep, today: string, binding: Homework['practice_binding']) {
  return isPastPracticeStep(step, today) && (step.practice?.key ?? step.practiceBindingKey) !== binding?.key
}

/** Unbound makeup can use only the entry version assigned to that step. */
export function stepPracticeBinding(tree: TreeData, step: WorkStep, current: Homework['practice_binding'], preserveOccurrence = false) {
  if ((!preserveOccurrence && !isPastPracticeStep(step, tree.today)) || current?.key === step.practiceBindingKey) return current
  return step.practiceBindingKey ? tree.practiceProgress?.[step.practiceBindingKey]?.binding : undefined
}

export function legacyPracticeCursor(tree: TreeData, binding: PracticeBinding) {
  const progress = tree.practiceProgress ??= {}
  return progress[binding.key] ??= {
    binding: structuredClone(binding), nextId: binding.startId, exhausted: false, activeOccurrence: null,
  }
}

/** Custom occurrence IDs retain their authored date even if scheduling placed the work later. */
export function practiceDateForStep(tree: Pick<TreeData, 'firstDay'>, step: WorkStep, homework?: Homework): string {
  if (homework?.cycle !== 'custom') return step.scheduled
  const [id, cycle, start, ordinalText] = step.occurrence.split('/')
  if (id !== homework.id || cycle !== 'custom' || !/^\d{4}-\d{2}-\d{2}$/.test(start) || !/^\d+$/.test(ordinalText)) return step.scheduled
  const window = homeworkPeriod(homework, start)
  const ordinal = Number(ordinalText)
  if (!window || window.start !== start || ordinal >= window.count) return step.scheduled
  const includeWeekends = homeworkIncludesWeekends(homework)
  const origin = homeworkOccurrenceWindow(window, includeWeekends, ordinal).start
  return nextHomeworkDate([origin, dayOf(homework.created_at), tree.firstDay].sort().at(-1)!, includeWeekends)
}

export function calendarPractice(binding: PracticeBinding, day: string, occurrence?: string): StepPractice {
  const { row, rows, exhausted } = scheduledPracticeRow(binding, day, occurrence)
  return {
    key: binding.key, name: binding.name, row: row ? structuredClone(row) : null,
    items: rows.map((item) => ({ row: structuredClone(item), href: entryHref(binding.path, item.values) })),
    href: exhausted ? null : entryHref(binding.path, row?.values ?? {}), exhausted, calendarBased: true,
  }
}

/** Called before task preview / start / untimed completion / manual recording, including early work, inside the garden revision transaction. */
export function bindPractice(tree: TreeData, step: WorkStep, homework?: Homework): void {
  if (step.practice !== undefined) return
  const current = homework?.practice_binding
  const preserve = !!homework?.completion_mode && !step.periodic
  const binding = stepPracticeBinding(tree, step, current, preserve)
  const key = binding?.key ?? step.practiceBindingKey
  const previous = key && tree.steps.find((s) => s.occurrence === step.occurrence && s.practice?.key === key)
  if (previous) {
    step.practice = previous.practice ? structuredClone(previous.practice) : null
    return
  }
  if (!binding) { step.practice = null; return }
  const peers = tree.steps.filter(s => s.occurrence === step.occurrence && !s.end && !s.skipped &&
    s.practice === undefined && stepPracticeBinding(tree, s, current, preserve)?.key === binding.key)
  if (!/^[0-9a-f-]{36}$/i.test(binding.key)) throw new Error('练习配置无效，请重新选择入口')
  validateEntry({ ...binding, subject: step.subject })
  if (binding.progression) {
    const snapshot = calendarPractice(binding, practiceDateForStep(tree, step, homework), step.occurrence)
    for (const peer of peers) peer.practice = structuredClone(snapshot)
    return
  }
  const progress = tree.practiceProgress ??= {}
  const templatePrefix = step.occurrence.split('/')[0] + '/'
  if (Object.values(progress).some((p) => p.activeOccurrence && p.activeOccurrence !== step.occurrence && p.activeOccurrence.startsWith(templatePrefix)))
    throw new Error('请先完成该作业上一次绑定的练习')
  if (binding.rows.length && !binding.rows.some((r) => r.id === binding.startId)) throw new Error('练习开始项不存在，请编辑作业重新选择')
  const cursor = legacyPracticeCursor(tree, binding)
  if (cursor.activeOccurrence && cursor.activeOccurrence !== step.occurrence)
    throw new Error('请先完成该作业上一次绑定的练习')
  const row = cursor.binding.rows.find((r) => r.id === cursor.nextId) ?? null
  const exhausted = cursor.exhausted
  const snapshot: StepPractice = {
    key: binding.key, name: binding.name, row: row ? structuredClone(row) : null,
    href: exhausted ? null : entryHref(cursor.binding.path, row?.values ?? {}), exhausted,
  }
  if (!exhausted) cursor.activeOccurrence = step.occurrence
  for (const peer of peers) peer.practice = structuredClone(snapshot)
}

/** Reclaim a released legacy row only while it is still current and unclaimed. */
export function restorePracticeReservation(tree: TreeData, step: WorkStep): void {
  const practice = step.practice
  const progress = tree.practiceProgress
  if (!progress || !practice?.row || practice.calendarBased) return
  const cursor = progress[practice.key]
  if (!cursor || cursor.exhausted || cursor.activeOccurrence || cursor.nextId !== practice.row.id) return
  const prefix = step.occurrence.split('/')[0] + '/'
  if (Object.values(progress).some(p => p.activeOccurrence !== step.occurrence && p.activeOccurrence?.startsWith(prefix))) return
  cursor.activeOccurrence = step.occurrence
}

/** All split steps complete = one advance. Skipping releases the reservation without consuming a row. */
export function settlePractice(tree: TreeData, step: WorkStep): void {
  const practice = step.practice
  if (!practice || practice.calendarBased || practice.questions) return
  const cursor = tree.practiceProgress?.[practice.key]
  if (!cursor || cursor.activeOccurrence !== step.occurrence) return
  const peers = tree.steps.filter(s => s.occurrence === step.occurrence &&
    (s.practice?.key ?? s.practiceBindingKey) === practice.key)
  if (!peers.every((s) => s.end || s.skipped)) return
  cursor.activeOccurrence = null
  if (peers.some((s) => s.skipped) || !cursor.binding.rows.length) return
  const index = cursor.binding.rows.findIndex((r) => r.id === cursor.nextId)
  const next = cursor.binding.rows[index + 1]
  cursor.nextId = next?.id ?? null
  cursor.exhausted = !next
}
