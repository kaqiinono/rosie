import type { HomeworkTimeRange } from '@rosie/tasks'
import { isHomeworkWeekend as isWeekend } from '@rosie/tasks'

export type DayCapacity = { classPeriods: number; netMinutes: number; homeworkTime: HomeworkTimeRange }
export type DayCapacities = Partial<Record<string, DayCapacity>> | null

export type CapacityCell = {
  id: string
  date: string
  capacity: number
  completed: number
  isStarred: boolean
  skipped?: boolean
  minutesPerUnit?: number
  sourceCellId?: string
  sourceUnitOffset?: number
  boardUnits?: string[]
  boardCompleted?: string[]
  boardUndoable?: string[]
}
export type Workload = { mode: 'count' | 'duration'; subject?: string; optional?: boolean; minutesPerUnit?: number; cells: readonly CapacityCell[] }
type Candidate = { date: string; weight: number }
type Share = { date: string; units: number }
type Allocator = (total: number, candidates: Candidate[]) => Share[] | null
type AllocationOptions = { deadline?: string; preferWeekdays?: boolean }

export function getDailyCapacity(date: string, capacities: DayCapacities) {
  return capacities?.[date] ?? null
}

function minutesPerUnit(task: Workload, cell: CapacityCell) {
  return task.mode === 'duration' ? 1 : cell.minutesPerUnit ?? task.minutesPerUnit ?? 0
}

export function getPlannedLoad(tasks: readonly Workload[]) {
  const load = new Map<string, number>()
  for (const task of tasks) {
    if (task.optional || task.subject === '习惯') continue
    for (const cell of task.cells) {
      if (cell.skipped) continue
      const pending = Math.max(0, cell.capacity - cell.completed)
      const minutes = minutesPerUnit(task, cell)
      if (!pending || !Number.isFinite(minutes) || minutes <= 0) continue
      load.set(cell.date, (load.get(cell.date) ?? 0) + pending * minutes)
    }
  }
  return load
}

function distributeUnits(total: number, candidates: Candidate[]): Share[] {
  if (total <= 0) return []
  const weightSum = candidates.reduce((sum, candidate) => sum + candidate.weight, 0)
  if (weightSum <= 0) return []

  const shares = candidates.map(({ date, weight }, index) => {
    const exact = total * weight / weightSum
    const units = Math.floor(exact)
    return { date, weight, units, remainder: exact - units, index }
  })
  const leftover = total - shares.reduce((sum, share) => sum + share.units, 0)
  const byRemainder = shares.filter(share => share.weight > 0).sort((a, b) =>
    b.remainder - a.remainder || b.weight - a.weight || a.index - b.index)
  for (let index = 0; index < leftover; index++) byRemainder[index].units++

  return shares.filter(share => share.units > 0).map(({ date, units }) => ({ date, units }))
}

// Each source cell owns a contiguous range of units. Split IDs stay stable when a range is moved again.
function pendingPiece<Cell extends CapacityCell>(cell: Cell, date: string, capacity: number, offset: number, isStarred: boolean) {
  const sourceCellId = cell.sourceCellId ?? cell.id
  const originalOffset = cell.sourceUnitOffset ?? 0
  return {
    ...cell,
    id: offset === originalOffset ? cell.id : `${sourceCellId}~${offset}`,
    sourceCellId,
    sourceUnitOffset: offset,
    date,
    capacity,
    completed: 0,
    isStarred,
  }
}

export function reallocate<Cell extends CapacityCell>(cells: Cell[], candidateDates: string[], timetable: DayCapacities,
  existingLoad?: Map<string, number>, fallbackDate?: string, allocate: Allocator = distributeUnits) {
  const total = cells.reduce((sum, cell) => sum + (cell.skipped ? 0 : Math.max(0, cell.capacity - cell.completed)), 0)
  if (!total || !candidateDates.length) return cells

  const shares = candidateDates.length === 1 && allocate === distributeUnits
    ? [{ date: candidateDates[0], units: total }]
    : allocate(total, candidateDates.map(date => ({
      date,
      weight: Math.max(0, (getDailyCapacity(date, timetable)?.netMinutes ?? 0) - (existingLoad?.get(date) ?? 0)),
    })))
  if (!shares) return null
  if (!shares.length) {
    const lastDate = candidateDates[candidateDates.length - 1]
    shares.push({ date: fallbackDate && candidateDates.includes(fallbackDate) ? fallbackDate : lastDate, units: total })
  }

  const reallocated: Cell[] = []
  let shareIndex = 0
  for (const cell of cells) {
    let pending = cell.skipped ? 0 : cell.capacity - cell.completed
    if (pending <= 0) {
      reallocated.push(cell)
      continue
    }
    const formalDone = cell.boardUnits && new Set(cell.boardCompleted)
    const formalPending = formalDone && cell.boardUnits?.filter(id => !formalDone.has(id))
    if (cell.completed > 0) {
      reallocated.push(formalDone ? {
        ...cell, capacity: cell.completed, boardUnits: cell.boardUnits?.filter(id => formalDone.has(id)),
      } : { ...cell, capacity: cell.completed })
    }

    let offset = (cell.sourceUnitOffset ?? 0) + cell.completed
    let isStarred = cell.isStarred
    while (pending > 0) {
      const share = shares[shareIndex]
      const units = Math.min(pending, share.units)
      const piece = pendingPiece(cell, share.date, units, offset, isStarred)
      if (formalPending) {
        const from = formalPending.length - pending
        piece.boardUnits = formalPending.slice(from, from + units)
        piece.boardCompleted = []
        piece.boardUndoable = []
      }
      reallocated.push(piece)
      pending -= units
      share.units -= units
      offset += units
      isStarred = false
      if (!share.units) shareIndex++
    }
  }
  return reallocated
}

function capacityShares(total: number, candidates: Candidate[], minutes: number, { deadline, preferWeekdays }: AllocationOptions): Share[] | null {
  let remaining = total
  const shares: Share[] = []
  const tiers = preferWeekdays
    ? [candidates.filter(day => !isWeekend(day.date)), candidates.filter(day => isWeekend(day.date))]
    : [candidates]
  for (const days of tiers) {
    const weights = days.map(({ date, weight }) => ({
      date, weight: minutes > 0 ? Math.floor(weight / minutes + 1e-9) : weight,
    }))
    const available = weights.reduce((sum, day) => sum + day.weight, 0)
    const planned = minutes > 0 ? Math.min(remaining, available) : available > 0 ? remaining : 0
    shares.push(...distributeUnits(planned, weights))
    remaining -= planned
    if (!remaining) break
  }
  if (remaining) {
    if (!deadline) return null
    const due = shares.find(share => share.date === deadline)
    if (due) due.units += remaining
    else shares.push({ date: deadline, units: remaining })
  }
  return shares.sort((a, b) => a.date.localeCompare(b.date))
}

export function reallocateByCapacity<Cell extends CapacityCell>(task: Workload, cells: Cell[], dates: string[],
  timetable: DayCapacities, load: Map<string, number>, options: AllocationOptions = {}) {
  const groups: { minutes: number; cells: Cell[] }[] = []
  for (const cell of cells) {
    const estimate = minutesPerUnit(task, cell)
    const minutes = Number.isFinite(estimate) && estimate > 0 ? estimate : 0
    const last = groups.at(-1)
    if (last?.minutes === minutes) last.cells.push(cell)
    else groups.push({ minutes, cells: [cell] })
  }
  const result: Cell[] = []
  for (const group of groups) {
    const placed = reallocate(group.cells, dates, timetable, load, options.deadline,
      (total, candidates) => capacityShares(total, candidates, group.minutes, options))
    if (!placed) return null
    for (const [date, minutes] of getPlannedLoad([{ ...task, cells: placed }])) {
      load.set(date, (load.get(date) ?? 0) + minutes)
    }
    result.push(...placed)
  }
  return result
}
