import type { Stage, WritingContent } from '../types'
import { dayAt, daysPerWeek } from './catalog'
import type { CourseJournal, CourseProject, DayKind } from './types'

const steps: Record<DayKind, Stage> = {
  note: 'plan', write: 'draft', revise: 'revise', edit: 'edit', reflect: 'revise',
}

export function lessonState(content: WritingContent, project: CourseProject, journal: CourseJournal) {
  const position = journal.entries.length
  const current = dayAt(project, position)
  const kind = current.day[3]
  const total = project.weeks.length * daysPerWeek
  const last = position + 1 === total
  const separate = kind === 'note' || kind === 'reflect'
  const response = separate ? journal.response : content.body
  const choices = journal.choices[current.offset] ?? []
  const needsWarmup = current.dayIndex === 0 && !choices.length
  return {
    ...current, position, total, last, separate, response, kind, choices, needsWarmup,
    ready: !needsWarmup && Boolean(response.trim()) && (!last || Boolean(content.body.trim())),
  }
}

export function completeDay(
  content: WritingContent, project: CourseProject, journal: CourseJournal, today: string,
): Partial<WritingContent> {
  const state = lessonState(content, project, journal)
  const { position, response, last, kind } = state
  const next = last ? undefined : dayAt(project, position + 1).day[3]
  const endOfDraft = kind === 'write' && next !== 'write'
  const coach = journal.coach?.[position]
  // Keep pre-coach completions unknown, so they never imply independent work.
  const lessonHelp = Array.from({ length: position }, (_, i) => content.lessonHelp?.[i] ?? null)
  lessonHelp.push({
    material: journal.materialViews?.includes(position) ?? false,
    model: journal.examples.includes(position),
    hints: coach?.hints ?? 0,
    reviews: coach?.reviews ?? 0,
  })
  return {
    journal: { ...journal, response: '', entries: [...journal.entries, response] },
    lessonDates: [...(content.lessonDates ?? []), today],
    lessonHelp,
    stage: next ? steps[next] : 'publish',
    firstDraft: content.firstDraft ?? (endOfDraft ? content.body : null),
    revisedDraft: kind === 'revise' ? content.body : content.revisedDraft,
  }
}
