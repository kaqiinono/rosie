import { isHomeworkWeekend } from '@rosie/tasks'
import { isOptional, isPendingCell, getDaysBetween, restoreTask } from './boardGridModel'
import { getDailyCapacity, getPlannedLoad, reallocate, reallocateByCapacity,
  type CapacityCell, type DayCapacities, type Workload } from './capacity'

type Cell = CapacityCell & { startDate?: string; endDate?: string; isCatchUp?: boolean }
type Task = Omit<Workload, 'cells'> & {
  id: string
  startDate: string
  endDate: string
  priority?: string
  weekdaysOnly?: boolean
  unitPerBlock?: number | string
  cells: Cell[]
}
type Options = {
  kind?: 'all' | 'history' | 'new'
  taskId?: string
  preferWeekdays?: boolean
  remainingToday?: { date: string; minutes: number } | null
}

function taskWindows(task: Task) {
  if (!task.cells.some(cell => cell.endDate)) return [task]
  const windows = new Map<string, Task>()
  for (const cell of task.cells) {
    const startDate = cell.startDate || task.startDate
    const endDate = cell.endDate || task.endDate
    const key = `${startDate}/${endDate}`
    const window = windows.get(key) ?? { ...task, startDate, endDate, cells: [] }
    window.cells.push(cell)
    windows.set(key, window)
  }
  return [...windows.values()]
}

export function scheduleWeighted(tasks: Task[], capacity: DayCapacities, today: string, options: Options = {}) {
  const { kind, taskId, preferWeekdays, remainingToday } = options
  const selected = new Set<Cell>()
  const replacements = new Map<Cell, Cell[]>()
  const windows: { row: Task; pending: Cell[]; dates: string[]; deadline: string }[] = []

  for (const row of tasks) {
    if (taskId && row.id !== taskId) continue
    if (isOptional(row)) {
      if (kind === 'all') {
        for (const cell of row.cells) {
          if (cell.date < today && isPendingCell(cell)) replacements.set(cell, [])
        }
      }
      continue
    }
    for (const window of taskWindows(row)) {
      if (window.endDate < today) continue
      const start = window.startDate > today ? window.startDate : today
      const dates: string[] = getDaysBetween(start, window.endDate).filter((date: string) =>
        !row.weekdaysOnly || !isHomeworkWeekend(date))
      if (!dates.length) continue

      const pending = window.cells.filter(cell => isPendingCell(cell) && cell.date <= window.endDate)
      if (!pending.length || kind === 'history' && !pending.some(cell => cell.date < today)) continue
      for (const cell of pending) selected.add(cell)
      windows.push({ row, pending, dates, deadline: dates[dates.length - 1] })
    }
  }
  if (!selected.size && !replacements.size) return { tasks, moved: 0 }

  const missing = [...new Set(windows.flatMap(window => window.dates.length > 1
    ? window.dates.filter(date => !getDailyCapacity(date, capacity)) : []))]
  if (missing.length) return { tasks, moved: 0, missing }

  const todayCapacity = getDailyCapacity(today, capacity)
  const allocationCapacity = remainingToday?.date === today && todayCapacity
    ? { ...capacity, [today]: { ...todayCapacity, netMinutes: remainingToday.minutes } }
    : capacity
  const load = getPlannedLoad(tasks.map(task => ({ ...task, cells: task.cells.filter(cell => !selected.has(cell)) })))
  windows.sort((a, b) => a.deadline.localeCompare(b.deadline) || (a.row.priority || 'P5').localeCompare(b.row.priority || 'P5'))
  for (const { row, pending, dates, deadline } of windows) {
    const withSource = pending.map(cell => kind === 'history' && cell.date < today ? { ...cell, isCatchUp: true } : cell)
    const placed = preferWeekdays ? reallocateByCapacity(row, withSource, dates, allocationCapacity, load, { deadline, preferWeekdays })
      : reallocate(withSource, dates, allocationCapacity, load, deadline)
    if (!placed) continue
    if (!preferWeekdays) {
      for (const [date, minutes] of getPlannedLoad([{ ...row, cells: placed }])) {
        load.set(date, (load.get(date) ?? 0) + minutes)
      }
    }
    replacements.set(pending[0], placed)
    for (const cell of pending.slice(1)) replacements.set(cell, [])
  }

  return {
    tasks: tasks.map(task => task.cells.some(cell => replacements.has(cell)) ? restoreTask({
      ...task,
      cells: task.cells.flatMap(cell => replacements.get(cell) ?? [cell]).sort((a, b) => a.date.localeCompare(b.date)),
      unitPerBlock: undefined,
    }) : task),
    moved: selected.size,
  }
}
