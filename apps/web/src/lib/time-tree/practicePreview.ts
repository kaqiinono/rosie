import { entryHref, homeworkDayCount, homeworkIncludesWeekends, homeworkOccurrenceWindow, homeworkPeriod, isHomeworkWeekend,
  nextHomeworkDate, scheduledPracticeRow, type Homework, type PracticeBinding, type PracticeEntryRow } from '@rosie/tasks'
import { dayOf, type TreeData, type WorkStep } from './types'
import { usesWeeklyHomework, weeklyOccurrence } from './weeklyHomework'
import { hasHomeworkProgress, periodicOccurrence, previewPeriodicPractice, usesPeriodicHomework } from './periodicHomework'
import { isPastPracticeStep, practiceDateForStep, stepPracticeBinding } from './practice'
import { periodicWindowStart } from './cycleHomework'

export type PracticePreview = {
  name: string
  row: PracticeEntryRow | null
  rows?: PracticeEntryRow[]
  href?: string | null
  items?: { row: PracticeEntryRow; href: string }[]
  exhausted: boolean
  provisional: boolean
}

export function homeworkContentRows(content?: Pick<PracticePreview, 'row' | 'rows' | 'items' | 'exhausted'> | null): PracticeEntryRow[] {
  if (!content || content.exhausted) return []
  if (content.items?.length) return content.items.map(item => item.row)
  return content.rows?.length ? content.rows : content.row ? [content.row] : []
}

export function homeworkCardWindow(tree: TreeData, homework: Homework) {
  const { today } = tree
  const includeWeekends = homeworkIncludesWeekends(homework)
  const period = homeworkPeriod(homework, today)
  const created = dayOf(homework.created_at)
  if (created > today) return null
  if (homework.cycle === 'custom' && homework.completion_mode && period) {
    const occurrence = periodicOccurrence(homework, period.start)
    if (tree.steps.some(step => step.occurrence === occurrence)) {
      return { occurrence, start: period.start, practiceDay: period.start }
    }
  }
  if (usesPeriodicHomework(homework)) {
    // The stable occurrence keeps its receipts when its remaining work moves.
    const current = tree.steps.filter(step => step.occurrence.startsWith(homework.id + '/') &&
      periodicWindowStart(step) <= today && step.deadline >= today)
    const original = current.find(step => hasHomeworkProgress(step) &&
      (!period || step.deadline !== period.end || !step.occurrence.startsWith(`${homework.id}/${homework.cycle}/${period.start}/`)))
    if (original) {
      const start = original.occurrence.split('/')[2]
      const prefix = original.occurrence.split('/').slice(0, 3).join('/') + '/'
      const step = current.find(s => s.occurrence.startsWith(prefix) && !s.end && !s.skipped &&
        (s.periodic?.revisedStart?.planDate ?? s.scheduled) <= today) ?? original
      return { occurrence: step.occurrence, start, practiceDay: step.periodic?.revisedStart?.planDate ?? step.scheduled }
    }
  }
  if (!period || today > period.end) return null
  const first = nextHomeworkDate(period.start, includeWeekends)
  if (first > period.end) return null
  if (usesPeriodicHomework(homework)) {
    const occurrence = periodicOccurrence(homework, period.start)
    const prefix = `${homework.id}/${homework.cycle}/${period.start}/`
    const samePeriod = tree.steps.filter(step => step.occurrence.startsWith(prefix))
    if (!samePeriod.length || samePeriod.some(step => step.occurrence === occurrence)) {
      return { occurrence, start: period.start, practiceDay: first }
    }
    // An edited template can retain several legacy occurrences until their cycle ends.
    const next = samePeriod.filter(step => !step.skipped && !step.end && step.scheduled <= today)
      .sort((a, b) => Number(!!b.start) - Number(!!a.start) || a.scheduled.localeCompare(b.scheduled))[0]
    if (next) return { occurrence: next.occurrence, start: period.start, practiceDay: next.scheduled }
  }
  if (usesWeeklyHomework(homework)) {
    return { occurrence: weeklyOccurrence(homework.id, period.start), start: period.start, practiceDay: first }
  }
  const prefix = `${homework.id}/${homework.cycle}/${period.start}/`
  if (!includeWeekends && isHomeworkWeekend(today)) return null
  const days = homeworkDayCount(period.start, period.end, includeWeekends)
  const count = Math.min(days, tree.steps.find(step => step.cycleTarget && step.deadline === period.end &&
    step.occurrence.startsWith(prefix))?.cycleTarget ?? period.count)
  if (!count) return null
  const ordinal = Math.ceil(homeworkDayCount(period.start, today, includeWeekends) * count / days) - 1
  const { start } = homeworkOccurrenceWindow(period, includeWeekends, ordinal, count)
  const practiceDay = nextHomeworkDate([start, created, tree.firstDay].sort().at(-1)!, includeWeekends)
  return { occurrence: prefix + ordinal, start, practiceDay }
}

/** Management cards and their dialog resolve the same original occurrence, including completed work. */
export function previewHomeworkCard(tree: TreeData, homework: Homework) {
  const binding = homework.practice_binding
  if (!binding && !usesPeriodicHomework(homework)) {
    const step = tree.steps.filter(item => item.occurrence.startsWith(`${homework.id}/`) && !item.end && !item.skipped)
      .sort((a, b) => a.scheduled.localeCompare(b.scheduled) || a.id.localeCompare(b.id))[0]
    return step ? { step, content: null, date: step.scheduled, blocked: false } : null
  }
  const window = homeworkCardWindow(tree, homework)
  if (!window) return null
  const peers = tree.steps.filter(step => step.occurrence === window.occurrence)
  const step = peers.find(item => !item.end && !item.skipped) ??
    peers.find(item => item.flowers?.complete) ?? peers.find(item => item.practice) ?? peers[0]
  if (!binding) return step ? { step, content: previewPractice(tree, step, homework), date: step.scheduled, blocked: false } : null
  const saved = step && (step.practice !== undefined || step.end || step.skipped ||
    usesPeriodicHomework(homework) || isPastPracticeStep(step, tree.today)) ? step
    : peers.find(item => item.practice?.key === binding.key)
  if (!saved && usesPeriodicHomework(homework) && window.occurrence === periodicOccurrence(homework, window.start)) {
    const period = homeworkPeriod(homework, tree.today)!
    const practice = previewPeriodicPractice(tree, homework, period)
    return practice ? { step, content: { ...practice, provisional: true }, date: window.practiceDay, blocked: false } : null
  }
  const active = !binding.progression && binding.rows.length ? tree.practiceProgress?.[binding.key]?.activeOccurrence : null
  const blocked = !saved && !!active && active !== window.occurrence
  const content = saved ? previewPractice(tree, saved, homework)
    : blocked ? null : previewHomeworkPractice(tree, binding, window.practiceDay, window.occurrence)
  return { step, content, date: step?.scheduled ?? window.practiceDay, blocked }
}

/** A list preview never reserves an occurrence, advances a cursor or changes a snapshot. */
export function previewPractice(tree: TreeData, step: WorkStep, homework?: Homework): PracticePreview | null {
  if (step.subject === 'life') return null
  const binding = stepPracticeBinding(tree, step, homework?.practice_binding, !!homework?.completion_mode && !step.periodic)
  const key = binding?.key ?? step.practiceBindingKey
  const saved = step.practice !== undefined
    ? step
    : tree.steps.find((peer) => peer.occurrence === step.occurrence && peer.practice !== undefined &&
      (step.end || step.skipped || peer.practice?.key === key))
  if (saved) return saved.practice ? {
    ...saved.practice, rows: saved.practice.items?.map((item) => item.row), provisional: false,
  } : null
  // Never replace a historical task's missing snapshot with today's curriculum.
  if (step.end || step.skipped) return null
  return previewHomeworkPractice(tree, binding, practiceDateForStep(tree, step, homework), step.occurrence)
}

export function previewHomeworkPractice(
  tree: Pick<TreeData, 'practiceProgress'>,
  binding: PracticeBinding | null | undefined,
  day: string,
  occurrence?: string,
): PracticePreview | null {
  if (!binding) return null
  if (binding.progression) {
    // Invalid configuration remains unavailable until corrected; never invent a row.
    try {
      const selection = scheduledPracticeRow(binding, day, occurrence)
      return {
        name: binding.name, ...selection, provisional: true,
        href: selection.exhausted ? null : entryHref(binding.path, selection.row?.values ?? {}),
        items: selection.rows.map(row => ({ row, href: entryHref(binding.path, row.values) })),
      }
    } catch { return null }
  }
  const cursor = tree.practiceProgress?.[binding.key]
  const source = cursor?.binding ?? binding
  const nextId = cursor ? cursor.nextId : binding.startId
  const row = source.rows.find(item => item.id === nextId) ?? null
  let href: string | null = null
  if (!cursor?.exhausted) {
    try { href = entryHref(source.path, row?.values ?? {}) }
    catch { /* Incomplete templates can still show their saved content. */ }
  }
  return {
    name: source.name, row, href,
    exhausted: cursor?.exhausted ?? false,
    provisional: true,
  }
}
