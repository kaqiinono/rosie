import type { WeeklyPlan } from '@rosie/core'
import { homeworkAvailabilityWindows, homeworkIncludesWeekends, isHomeworkWeekend, nextHomeworkDate, type Homework } from '@rosie/tasks'
import { makeFormalBoardTasks } from '@/components/homework-board/formalPlan'
import { TreeConflict } from './engine'
import { MAX_HOMEWORK_BOARD_UNITS } from './homeworkBoardUnits'
import { shift } from './types'
import type { BoardPlacement, BoardSchedule, TreeData } from './types'

/** Older clients choose a destination by available capacity. Fixed-date moves do not. */
export function needsBoardPostponeCapacity(mode: BoardSchedule['mode']) {
  return mode === 'defer' || mode === 'deferCell' || mode === 'deferDaily'
}

export function checkBoardPostponeCapacity(tasks: ReturnType<typeof makeFormalBoardTasks>['tasks'], dates: string[],
  timetable: Parameters<typeof homeworkAvailabilityWindows>[0], today: string, now: number) {
  const load = new Map(dates.map(date => [date, 0]))
  for (const task of tasks) {
    if (task.optional) continue
    for (const cell of task.cells) {
      if (cell.skipped) continue
      const completed = new Set(cell.boardCompleted)
      for (const unit of cell.boardUnits) {
        if (completed.has(unit)) continue
        const date = cell.boardSchedule?.[unit]?.date ?? cell.date
        const previous = load.get(date)
        if (previous !== undefined) load.set(date, previous + Math.max(0, cell.minutesPerUnit))
      }
    }
  }
  for (const [date, minutes] of load) {
    const availableMs = homeworkAvailabilityWindows(timetable, date).reduce((total, { from, to }) =>
      total + Math.max(0, to - (date === today ? Math.max(now, from) : from)), 0)
    const available = Math.floor(availableMs / 60_000)
    if (available <= 0 || minutes > available + 1e-8)
      throw new TreeConflict(`${date.slice(5)} 的作业空余时间不足，顺延未保存。`)
  }
}

export function validBoardSchedule(value: BoardSchedule | undefined, validDate: (value: unknown) => value is string) {
  const validPlacement = (placement: BoardPlacement | undefined) => placement && validDate(placement.date) &&
    (placement.catchUp === undefined || placement.catchUp === true)
  if (!value || !validDate(value.today) || !['overdueToday', 'nextDay', 'defer', 'deferCell', 'deferDaily', 'history', 'all', 'undo'].includes(value.mode) ||
    !Array.isArray(value.changes) || !value.changes.length || value.changes.length > 2048 ||
    ((value.mode === 'nextDay' || value.mode === 'deferCell') && value.changes.length !== 1)) return false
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
  wordPlans: readonly Pick<WeeklyPlan, 'id' | 'weekStart' | 'days' | 'planKind'>[]) {
  const conflict = () => new TreeConflict('作业排期已变化，请刷新后重试。')
  if (action.today !== tree.today) throw conflict()
  const { today } = tree
  const steps = new Map(tree.steps.map(step => [step.id, step]))
  const templates = new Map(homework.map(template => [template.id, template]))
  const occurrences = new Set(action.changes.map(({ stepId }) => steps.get(stepId)?.occurrence))
  const source = { ...tree, steps: tree.steps.filter(step => occurrences.has(step.occurrence)) }
  const { tasks } = makeFormalBoardTasks(homework, source, wordPlans)
  type Cell = typeof tasks[number]['cells'][number]
  const cells = new Map<string, Map<string, Cell>>()
  const rows = new Map<string, string>()
  for (const task of tasks) {
    for (const cell of task.cells) {
      const active = steps.get(cell.boardStepId)
      if (!active || active.end || active.skipped || active.settled) continue
      rows.set(cell.boardScheduleStepId, task.id)
      const units = cells.get(cell.boardScheduleStepId) ?? new Map<string, Cell>()
      const completed = new Set(cell.boardCompleted)
      for (const id of cell.boardUnits) if (!completed.has(id)) units.set(id, cell)
      cells.set(cell.boardScheduleStepId, units)
    }
  }

  const firstChange = action.changes[0]
  const makeupOccurrence = action.mode === 'deferDaily' ? steps.get(firstChange?.stepId)?.occurrence : undefined
  for (const { stepId, unitIds, from, date, catchUp } of action.changes) {
    const step = steps.get(stepId)
    const candidates = cells.get(stepId)
    if (!step || !candidates) throw conflict()
    if (action.mode === 'overdueToday' && rows.get(stepId) !== rows.get(firstChange.stepId)) throw conflict()
    const template = templates.get(step.occurrence.split('/')[0])
    const includeWeekends = template ? homeworkIncludesWeekends(template) : !step.weekdaysOnly
    if (!includeWeekends && isHomeworkWeekend(date)) throw new TreeConflict('这项作业只安排在周一至周五。')
    const toNextDay = action.mode === 'nextDay' && date === nextHomeworkDate(shift(from.date, 1), includeWeekends)
    const backOneDay = action.mode === 'undo' && from.date === nextHomeworkDate(shift(date, 1), includeWeekends)
    const sourceCellId = candidates.get(unitIds[0])?.id
    for (const unit of unitIds) {
      const cell = candidates.get(unit)
      if (!cell) throw conflict()
      const current = cell.boardSchedule?.[unit] ?? { date: cell.date }
      if (current.date !== from.date || current.catchUp !== from.catchUp) throw conflict()
      const due = cell.endDate
      const latest = due > today ? due : today
      const withinPlan = date >= cell.startDate && date <= latest
      const canDefer = step.subject !== 'life' && current.date <= today && date > today &&
        (!cell.canMakeUpNextDay || date <= shift(today, 7)) &&
        (catchUp === current.catchUp || (date > due && catchUp === true))
      const nextDay = due <= today ? today : shift(current.date, 1)
      const dailyMakeup = cell.canMakeUpNextDay && current.date > due && current.catchUp
      const canMakeUp = cell.canMakeUpNextDay && step.occurrence === makeupOccurrence && current.date === due &&
        date === firstChange?.date && date > latest && date <= shift(latest, 7) && catchUp === true
      const canDeferCell = step.subject !== 'life' && cell.id === sourceCellId && !dailyMakeup && withinPlan &&
        (due <= today ? current.date < today && date === today : date >= (nextDay < today ? today : nextDay)) &&
        catchUp === current.catchUp
      // Once a catch-up cell has been moved forward again, its previous date
      // can itself be after the deadline. Only allow the inverse of one step.
      const undoNextDay = backOneDay && step.subject !== 'life' &&
        current.catchUp === true && date > latest && date >= cell.startDate
      const manualPlacement = step.subject !== 'life' && !!catchUp === (!!current.catchUp || date > due)
      const allowed = action.mode === 'overdueToday' ? manualPlacement && current.date < today && date === today :
        action.mode === 'nextDay' ? manualPlacement && cell.id === sourceCellId && toNextDay :
        action.mode === 'undo' ? withinPlan || date === cell.date || undoNextDay :
        action.mode === 'defer' ? !dailyMakeup && canDefer : action.mode === 'deferCell' ? canDeferCell :
          action.mode === 'deferDaily' ? canMakeUp :
            due >= today && current.date <= due && date >= today && withinPlan && step.subject !== 'life'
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
