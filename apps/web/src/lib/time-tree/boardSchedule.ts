import type { WeeklyPlan } from '@rosie/core'
import type { Homework } from '@rosie/tasks'
import { makeFormalBoardTasks } from '@/components/homework-board/formalPlan'
import { TreeConflict } from './engine'
import { MAX_HOMEWORK_BOARD_UNITS } from './homeworkBoardUnits'
import type { BoardPlacement, BoardSchedule, TreeData } from './types'

export function validBoardSchedule(value: BoardSchedule | undefined, validDate: (value: unknown) => value is string) {
  const validPlacement = (placement: BoardPlacement | undefined) => placement && validDate(placement.date) &&
    (placement.catchUp === undefined || placement.catchUp === true)
  if (!value || !validDate(value.today) || !['defer', 'history', 'all', 'undo'].includes(value.mode) ||
    !Array.isArray(value.changes) || !value.changes.length || value.changes.length > 2048) return false
  let units = 0
  const seen = new Map<string, Set<string>>()
  for (const change of value.changes) {
    if (!validPlacement(change) || !validPlacement(change.from) || typeof change.stepId !== 'string' ||
      !change.stepId || change.stepId.length > 256 || !Array.isArray(change.unitIds) || !change.unitIds.length ||
      change.unitIds.length > MAX_HOMEWORK_BOARD_UNITS) return false
    units += change.unitIds.length
    if (units > 32_768) return false
    const ids = seen.get(change.stepId) ?? new Set<string>()
    for (const unitId of change.unitIds) {
      if (typeof unitId !== 'string' || !unitId || unitId.length > 1024 || ids.has(unitId)) return false
      ids.add(unitId)
    }
    seen.set(change.stepId, ids)
  }
  return true
}

export function applyBoardSchedule(tree: TreeData, action: BoardSchedule, homework: Homework[],
  wordPlans: readonly Pick<WeeklyPlan, 'id' | 'weekStart' | 'days'>[]) {
  const conflict = () => new TreeConflict('作业排期已变化，请刷新后重试。')
  if (action.today !== tree.today) throw conflict()
  const { today } = tree
  const steps = new Map(tree.steps.map(step => [step.id, step]))
  const occurrences = new Set(action.changes.map(({ stepId }) => steps.get(stepId)?.occurrence))
  const source = { ...tree, steps: tree.steps.filter(step => occurrences.has(step.occurrence)) }
  const { tasks } = makeFormalBoardTasks(homework, source, wordPlans)
  type Cell = typeof tasks[number]['cells'][number]
  const cells = new Map<string, Map<string, Cell>>()
  for (const task of tasks) {
    for (const cell of task.cells) {
      const active = steps.get(cell.boardStepId)
      if (!active || active.end || active.skipped || active.settled) continue
      const units = cells.get(cell.boardScheduleStepId) ?? new Map<string, Cell>()
      const completed = new Set(cell.boardCompleted)
      for (const id of cell.boardUnits) if (!completed.has(id)) units.set(id, cell)
      cells.set(cell.boardScheduleStepId, units)
    }
  }

  for (const { stepId, unitIds, from, date, catchUp } of action.changes) {
    const step = steps.get(stepId)
    const candidates = cells.get(stepId)
    if (!step || !candidates) throw conflict()
    for (const unit of unitIds) {
      const cell = candidates.get(unit)
      if (!cell) throw conflict()
      const current = cell.boardSchedule?.[unit] ?? { date: cell.date }
      if (current.date !== from.date || current.catchUp !== from.catchUp) throw conflict()
      const due = cell.endDate
      const latest = due > today ? due : today
      const withinPlan = date >= cell.startDate && date <= latest
      const canDefer = due <= today ? date === today : current.date <= today && date > today && withinPlan
      const allowed = action.mode === 'undo' ? withinPlan || date === cell.date :
        action.mode === 'defer' ? canDefer : due >= today && date >= today && withinPlan && step.subject !== 'life'
      if (!allowed) throw conflict()
      if (date !== cell.date || catchUp) {
        const placements = step.boardSchedule ??= {}
        placements[unit] = catchUp ? { date, catchUp } : { date }
      } else if (step.boardSchedule) {
        delete step.boardSchedule[unit]
      }
    }
    if (step.boardSchedule && !Object.keys(step.boardSchedule).length) delete step.boardSchedule
  }
}
