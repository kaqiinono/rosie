import type { WeeklyPlan } from '@rosie/core'
import { homeworkDateAt, homeworkDayCount, homeworkIncludesWeekends, isHomeworkWeekend, lastHomeworkDate, nextHomeworkDate,
  type Homework } from '@rosie/tasks'
import { homeworkBoardUnits, resolveHomeworkBoardWords } from '@/lib/time-tree/homeworkBoardUnits'
import { hasHomeworkProgress } from '@/lib/time-tree/periodicHomework'
import { bindPractice } from '@/lib/time-tree/practice'
import type { TreeData, WorkStep } from '@/lib/time-tree/types'
import type { makeBoardTasks } from './plan'

type PreviewTask = ReturnType<typeof makeBoardTasks>['tasks'][number]
type BoardWordPlan = Pick<WeeklyPlan, 'id' | 'weekStart' | 'days' | 'planKind'>
type FormalCell = PreviewTask['cells'][number] & {
  boardStepId: string
  boardSourceId: string
  boardOccurrence: string
  boardScheduleStepId: string
  boardSchedule?: WorkStep['boardSchedule']
  boardUnits: string[]
  boardCompleted: string[]
  boardUndoable: string[]
  boardAvailable?: string[]
  boardLocked: boolean
  boardScheduleLocked?: true
  originalDate: string
  skipped?: boolean
}
type FormalTask = Omit<PreviewTask, 'cells'> & { homeworkId: string; weekdaysOnly?: true; cells: FormalCell[] }
export type FormalBoardSeed = { tasks: FormalTask[]; quantityCellIds: string[] }

const subjects = {
  chinese: { label: '语文', color: 'rose' },
  math: { label: '数学', color: 'blue' },
  english: { label: '英语', color: 'emerald' },
  life: { label: '习惯', color: 'emerald' },
} as const

type Source = {
  id: string
  original: WorkStep
  current: WorkStep
  units: ReturnType<typeof homeworkBoardUnits>
  blocked: boolean
}

function unfinished(step: WorkStep) {
  return !step.end && !step.skipped
}

function practiceForProjection(tree: TreeData, current: WorkStep, peers: WorkStep[], template?: Homework) {
  if (current.practice !== undefined || !unfinished(current) || !(template?.practice_binding || current.practiceBindingKey)) {
    return { step: current, peers, blocked: false }
  }

  // Use the same binding rules as the submission, on copies that cannot reserve or consume saved practice.
  const steps = peers.map(peer => ({ ...peer }))
  const step = steps.find(peer => peer.id === current.id)!
  const practiceProgress = Object.fromEntries(Object.entries(tree.practiceProgress ?? {}).map(([key, cursor]) => [key, { ...cursor }]))
  try {
    bindPractice({ ...tree, steps, practiceProgress }, step, template)
    return { step, peers: steps, blocked: false }
  } catch {
    return { step: current, peers, blocked: true }
  }
}

function sourcesFor(steps: WorkStep[], tree: TreeData, templates: Map<string, Homework>, wordPlans: readonly BoardWordPlan[]) {
  const sessions = new Map<string, WorkStep[]>()
  const occurrences = new Map<string, WorkStep[]>()
  for (const step of steps) {
    const id = step.id.startsWith(`${step.occurrence}/session-`) ? `${step.occurrence}/0` : step.id
    const peers = sessions.get(id) ?? []
    peers.push(step)
    sessions.set(id, peers)
    const parts = occurrences.get(step.occurrence) ?? []
    parts.push(step)
    occurrences.set(step.occurrence, parts)
  }

  const sources: Source[] = []
  for (const [id, peers] of sessions) {
    peers.sort((a, b) => a.scheduled.localeCompare(b.scheduled) || a.id.localeCompare(b.id, undefined, { numeric: true }))
    const original = peers.find(step => step.id === id) ?? peers[0]
    const current = peers.find(unfinished) ?? peers.at(-1)!
    const template = templates.get(current.occurrence.split('/')[0])
    if (!template?.enabled && unfinished(current) && !peers.some(hasHomeworkProgress)) continue
    const projected = practiceForProjection(tree, current, occurrences.get(current.occurrence)!, template)
    const words = resolveHomeworkBoardWords(projected.step, wordPlans)
    const units = homeworkBoardUnits(words ? { ...projected.step, boardWords: words } : projected.step, tree.today, projected.peers)
    if (units.unitIds.length) sources.push({ id, original, current, units, blocked: projected.blocked })
  }
  return sources
}

function cellsFor({ id, original, current, units, blocked }: Source, includeWeekends: boolean, today: string): FormalCell[] {
  const startDate = original.scheduled
  const endDate = original.deadline
  const days = Math.max(1, homeworkDayCount(startDate, endDate, !original.weekdaysOnly))
  const unitCount = units.unitIds.length
  const completed = new Set(units.completedUnitIds)
  const undoable = new Set(units.undoableUnitIds)
  const available = new Set(blocked ? [] : units.availableUnitIds)
  const slices = new Map<string, string[]>()
  const schedule = original.boardSchedule
  const customGroups = current.occurrence.split('/')[1] === 'custom' ? current.periodic?.groups : undefined
  const releaseDays = new Map(customGroups?.flatMap(group => group.rowIds.map(rowId => [rowId, group.availableFrom] as const)))
  // A manually moved fixed step keeps its source date for history and detail lookup.
  const movedDate = !original.flowers && original.planned !== original.scheduled ? original.planned : null
  const last = lastHomeworkDate(endDate, includeWeekends)
  const effectivePlacements: NonNullable<WorkStep['boardSchedule']> = {}

  for (const [index, definition] of units.definitions.entries()) {
    const unit = definition.unitId
    const offset = original.subject === 'life' ? 0 : Math.floor(index * days / unitCount)
    const release = definition.group ? releaseDays.get(definition.group) :
      definition.rows?.map(row => releaseDays.get(row.id)).filter((day): day is string => !!day).sort().at(-1)
    const base = release ?? homeworkDateAt(startDate, offset, !original.weekdaysOnly)
    const placement = schedule?.[unit]
    const planned = placement?.date ?? movedDate ?? base
    if (!includeWeekends && !completed.has(unit) && !current.skipped && endDate >= today && isHomeworkWeekend(planned)) {
      const next = nextHomeworkDate(planned, false)
      const date = next <= endDate || planned > endDate || last < today || last < startDate ? next : last
      effectivePlacements[unit] = { ...placement, date, ...(date > endDate ? { catchUp: true } : {}) }
    } else if (placement) effectivePlacements[unit] = placement
    const date = base
    const slice = slices.get(date) ?? []
    slice.push(unit)
    slices.set(date, slice)
  }

  return [...slices].map(([originalDate, boardUnits]) => {
    const boardCompleted = boardUnits.filter(unit => completed.has(unit))
    const boardUndoable = boardUnits.filter(unit => undoable.has(unit))
    const boardAvailable = boardUnits.filter(unit => available.has(unit))
    const boardSchedule = boardUnits.flatMap(unit =>
      effectivePlacements[unit] ? [[unit, effectivePlacements[unit]] as const] : [])
    return {
      id: `${id}/${originalDate}`,
      date: movedDate ?? originalDate,
      originalDate,
      startDate: releaseDays.size ? originalDate : current.periodic?.revisedStart?.planDate ?? startDate,
      endDate,
      capacity: boardUnits.length,
      minutesPerUnit: units.unit === 'm' ? 1 : original.minutes / unitCount,
      completed: boardCompleted.length,
      canMakeUpNextDay: original.subject !== 'life' && original.occurrence.split('/')[1] === 'daily' && startDate === endDate,
      isStarred: false,
      isCatchUp: false,
      skipped: current.skipped,
      boardStepId: current.id,
      boardSourceId: id,
      boardOccurrence: original.occurrence,
      boardScheduleStepId: original.id,
      ...(boardSchedule?.length ? { boardSchedule: Object.fromEntries(boardSchedule) } : {}),
      boardUnits,
      boardCompleted,
      boardUndoable,
      boardAvailable,
      boardLocked: units.locked || (!boardAvailable.length && !boardUndoable.length),
      ...(current.end || current.skipped || current.settled ? { boardScheduleLocked: true as const } : {}),
    }
  })
}

/** Project persisted assignments and their receipts into the same grid read model as the preview. */
export function makeFormalBoardTasks(homework: Homework[], tree: TreeData, wordPlans: readonly BoardWordPlan[] = []): FormalBoardSeed {
  const templates = new Map(homework.map(item => [item.id, item]))
  const steps = tree.steps.filter(step => !step.crown && step.occurrence.includes('/'))
  const tasks = new Map<string, FormalTask>()

  for (const source of sourcesFor(steps, tree, templates, wordPlans)) {
    const { current, units } = source
    const homeworkId = current.occurrence.split('/')[0]
    const template = templates.get(homeworkId)

    const id = `${homeworkId}/${units.unit}`
    const includeWeekends = template ? homeworkIncludesWeekends(template) : !current.weekdaysOnly
    const slices = cellsFor(source, includeWeekends, tree.today)
    const existing = tasks.get(id)
    if (existing) {
      existing.cells.push(...slices)
      continue
    }
    const subject = subjects[current.subject]
    tasks.set(id, {
      id,
      homeworkId,
      ...(!includeWeekends ? { weekdaysOnly: true as const } : {}),
      title: template?.name ?? current.name,
      priority: /^[P][0-4]$/.test(current.priority) ? current.priority as Homework['priority'] : template?.priority ?? 'P2',
      optional: current.subject === 'life',
      subject: subject.label,
      color: subject.color,
      mode: units.unit === 'm' ? 'duration' : 'count',
      atomicStep: units.unit === 'm' ? 10 : 1,
      quantityUnit: units.unit,
      unitPerBlock: 0,
      startDate: source.original.scheduled,
      endDate: source.original.deadline,
      cells: slices,
    })
  }

  const quantityCellIds: string[] = []
  for (const task of tasks.values()) {
    task.cells.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    let smallest = Infinity
    let largest = 0
    for (const cell of task.cells) {
      if (cell.startDate < task.startDate) task.startDate = cell.startDate
      if (cell.endDate > task.endDate) task.endDate = cell.endDate
      smallest = Math.min(smallest, cell.capacity)
      largest = Math.max(largest, cell.capacity)
      if (task.mode === 'count') quantityCellIds.push(cell.id)
    }
    task.unitPerBlock = smallest === largest ? smallest : `${smallest}–${largest}`
  }
  return { tasks: [...tasks.values()], quantityCellIds }
}
