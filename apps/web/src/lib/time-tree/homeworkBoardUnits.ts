import type { WeeklyPlan } from '@rosie/core'
import type { PracticeEntryRow } from '@rosie/tasks'
import { isDailyEnglishPlanPath, weeklyPlanForDate, weeklyPlanPracticeTarget } from '@/components/time-tree/weeklyPlanPractice'
import { cycleAvailableFrom, homeworkCycleKey, periodicWindowStart } from './cycleHomework'
import type { WorkStep } from './types'

type Unit = 'm' | '题' | '句' | '词' | '次' | '组' | '项'
type BoardWordPlan = Pick<WeeklyPlan, 'id' | 'weekStart' | 'days' | 'planKind'>
type Definition = { unitId: string; rows?: PracticeEntryRow[]; group?: string }
type Definitions = { unit: Unit; definitions: Definition[] }

export const MAX_HOMEWORK_BOARD_UNITS = 2048

function contents(step: WorkStep) {
  return step.practice?.items?.length ? step.practice.items :
    [{ row: step.practice?.row, href: step.practice?.href }]
}

/** Resolve the same owner-plan items in the preview and at the first server confirmation. */
export function resolveHomeworkBoardWords(step: WorkStep, plans: readonly BoardWordPlan[]): string[] | undefined {
  if (step.boardWords) return step.boardWords
  if (step.periodic || step.practice?.exhausted || step.boardProgress?.some(unit => unit.unitId.startsWith('minute:'))) return undefined
  const targets = contents(step).map(item => weeklyPlanPracticeTarget(item) ??
    (isDailyEnglishPlanPath(item.href) ? { planId: weeklyPlanForDate(plans, step.scheduled)?.id, date: step.scheduled } : null))
  const days = targets.map(target => target && plans.find(plan => plan.id === target.planId)?.days.find(day => day.date === target.date))
  if (days.some(day => !day)) return undefined
  const words = [...new Set(days.flatMap(day => day?.newWordKeys ?? []))]
  return words.length ? words : undefined
}

function orderedIds(prefix: string, count: number): Definition[] {
  // Imported count goals can be much larger than a board can render or submit as a single action.
  if (count > MAX_HOMEWORK_BOARD_UNITS) return []
  return Array.from({ length: count }, (_, index) => ({ unitId: `${prefix}:${index}` }))
}

function quantities(rows: PracticeEntryRow[]): Definitions | undefined {
  if (!rows.length) return undefined
  let unit: Unit
  let key: (row: PracticeEntryRow) => string
  if (rows.every(({ values }) => values.problemId)) {
    unit = '题'
    key = ({ values }) => JSON.stringify([values.grade, values.seq, values.section, values.problemId])
  } else if (rows.every(({ values }) => values.sentenceId)) {
    unit = '句'
    key = ({ values }) => JSON.stringify([values.key, values.sentenceId])
  } else if (rows.every(({ values }) => values.word)) {
    unit = '词'
    key = ({ values }) => values.word
  } else return undefined

  const groups = new Map<string, Definition>()
  for (const row of rows) {
    const contentId = key(row)
    const definition = groups.get(contentId)
    if (definition) {
      if (!definition.rows!.some(item => item.id === row.id)) definition.rows!.push(row)
    } else groups.set(contentId, { unitId: `row:${row.id}`, rows: [row] })
  }
  return { unit, definitions: [...groups.values()] }
}

function splitDefinitions(step: WorkStep, definitions: Definition[], peers: readonly WorkStep[]): Definition[] | undefined {
  if (step.flowers || step.periodic) return definitions
  const parts = peers.filter(peer => peer.occurrence === step.occurrence && !peer.flowers && !peer.periodic)
    .sort((left, right) => left.id.localeCompare(right.id))
  const index = parts.findIndex(part => part.id === step.id)
  const isSplitStep = parts.length > 1 || /（\d+\/\d+）$/.test(step.name)
  if (!isSplitStep) return definitions
  if (parts.length < 2 || index < 0 || definitions.length < parts.length) return undefined
  const start = Math.floor(index * definitions.length / parts.length)
  const end = Math.floor((index + 1) * definitions.length / parts.length)
  return definitions.slice(start, end)
}

function definitionsFor(step: WorkStep, peers: readonly WorkStep[]): Definitions {
  if (step.periodic?.mode === 'count') return { unit: '次', definitions: orderedIds('repeat', step.periodic.target) }
  const rows = contents(step).flatMap(item => item.row ? [item.row] : [])
  const hasBoardMinutes = step.boardProgress?.some(unit => unit.unitId.startsWith('minute:'))
  if (step.periodic?.mode === 'checklist') {
    const selected = new Set(step.periodic.groups.flatMap(group => group.rowIds))
    const known = quantities(rows.filter(row => selected.has(row.id)))
    if (known && known.definitions.flatMap(item => item.rows ?? []).length === selected.size) return known
    return { unit: '项', definitions: [...new Set(step.periodic.groups.map(group => group.id))]
      .map(group => ({ unitId: `group:${group}`, group })) }
  }
  if (step.boardWords?.length && !hasBoardMinutes) {
    const words = splitDefinitions(step, step.boardWords.map(key => ({ unitId: `word:${key}` })), peers)
    if (words) return { unit: '词', definitions: words }
  }
  if (!hasBoardMinutes) {
    // Existing flower settlement expects problem IDs when the task has a problem snapshot.
    const problemRows = step.flowers ? rows.filter(row => row.values.problemId) : []
    const known = quantities(problemRows.length ? problemRows : rows)
    const selected = known && splitDefinitions(step, known.definitions, peers)
    if (known && selected) return { unit: known.unit, definitions: selected }
  }
  if (step.subject === 'life' || !step.minutes) return { unit: '项', definitions: [{ unitId: 'item' }] }
  return { unit: 'm', definitions: orderedIds('minute', step.minutes) }
}

export function boardRepetitions(step: WorkStep, unitIds: readonly string[]) {
  const byUnit = new Map<string, NonNullable<WorkStep['periodic']>['repetitions'][number]>()
  const repetitions = step.periodic?.repetitions ?? []
  const accepted = new Set(unitIds)
  const assigned = new Set<string>()
  for (const repeat of repetitions) {
    if (!repeat.boardUnitId || !accepted.has(repeat.boardUnitId) || byUnit.has(repeat.boardUnitId)) continue
    byUnit.set(repeat.boardUnitId, repeat)
    assigned.add(repeat.id)
  }
  const open = unitIds.filter(id => !byUnit.has(id))
  let index = 0
  for (const repeat of repetitions) {
    if (assigned.has(repeat.id) || index >= open.length) continue
    byUnit.set(open[index++], repeat)
  }
  return byUnit
}

export function homeworkBoardUnits(step: WorkStep, today?: string, peers: readonly WorkStep[] = [step]) {
  const { unit, definitions } = definitionsFor(step, peers)
  const unitIds = definitions.map(definition => definition.unitId)
  const fullyComplete = !!step.end && !step.skipped && (!step.flowers || step.flowers.complete)
  const locked = !!(step.end || step.skipped || step.settled || !step.planned || step.practice?.exhausted || !unitIds.length)
  const recorded = new Set(step.boardProgress?.map(progress => progress.unitId))
  const checked = new Set(step.periodic?.checked)
  const finishedGroups = new Set(step.periodic?.completed)
  const finishedRows = new Set(step.practice?.questions?.completed)
  const answered = new Set(step.flowers?.answered)
  const repeats = step.periodic?.mode === 'count' ? boardRepetitions(step, unitIds) : undefined
  const completedUnitIds = fullyComplete ? unitIds : definitions.filter(({ unitId, rows, group }) => {
    if (repeats) return repeats.has(unitId)
    if (step.periodic) return group ? finishedGroups.has(group) : rows?.every(row => checked.has(row.id))
    return recorded.has(unitId) || rows?.every(row => finishedRows.has(row.id) || answered.has(row.values.problemId))
  }).map(definition => definition.unitId)
  const undoableUnitIds = locked ? [] : completedUnitIds.filter(unitId => {
    if (!repeats) return recorded.has(unitId)
    const repeat = repeats.get(unitId)
    return repeat?.boardUnitId === unitId && !repeat.flower
  })
  const closed = !!today && (step.subject === 'life' && step.scheduled !== today ||
    !!step.periodic && (periodicWindowStart(step) > today || !!step.planned && step.planned > today) ||
    !step.periodic && !!homeworkCycleKey(step) && !step.start && cycleAvailableFrom(step) > today ||
    !!step.flowers?.availableFrom && step.flowers.availableFrom > today)
  const groups = step.periodic?.groups ?? []
  const openGroups = groups.filter(group => !today || group.availableFrom <= today)
  const openRows = new Set(openGroups.flatMap(group => group.rowIds))
  const availableUnitIds = locked || closed ? [] : definitions.filter(({ group, rows }) => {
    if (!step.periodic || !groups.length) return true
    if (group) return openGroups.some(item => item.id === group)
    if (rows) return rows.every(row => openRows.has(row.id))
    return openGroups.length > 0
  }).map(definition => definition.unitId)
  return { unit, definitions, unitIds, completedUnitIds, undoableUnitIds, locked,
    available: availableUnitIds.length > 0, availableUnitIds }
}

export function boardProgressRecorded(step: WorkStep, peers: readonly WorkStep[], unitIds: readonly string[], complete: boolean) {
  // A single check-in can collect flowers and open several successive sessions.
  const saved = step.periodic?.mode === 'count' ? peers.reduce((latest, peer) =>
    (peer.periodic?.repetitions.length ?? 0) > (latest.periodic?.repetitions.length ?? 0) ? peer : latest, step) : step
  const done = new Set(homeworkBoardUnits(saved, undefined, peers).completedUnitIds)
  return unitIds.every(id => done.has(id) === complete)
}
