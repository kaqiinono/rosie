import { isHomeworkWeekend as isWeekend, nextHomeworkDate, shiftHomeworkDate as addDays } from '@rosie/tasks'
import { getDailyCapacity, getPlannedLoad } from './capacity'

export const isOptional = task => task.optional || task.subject === '习惯';
export const remainingUnits = cell => cell.skipped ? 0 : Math.max(0, cell.capacity - cell.completed);
export const isPendingCell = cell => remainingUnits(cell) > 0;
export const canCompleteUnit = (cell, id) => !cell.boardLocked && !cell.boardCompleted.includes(id) &&
  (!cell.boardAvailable || cell.boardAvailable.includes(id));
export const canCheckIn = cell => !cell.boardStepId || cell.boardUnits.some(id => canCompleteUnit(cell, id));
export function canCompleteCell(cell) {
  if (cell.boardSaving || !isPendingCell(cell)) return false;
  if (!cell.boardStepId) return true;
  const pending = cell.boardUnits.filter(id => !cell.boardCompleted.includes(id));
  return pending.length > 0 && pending.every(id => canCompleteUnit(cell, id));
}
export function getWeekStart(dateStr) {
  const weekday = new Date(dateStr + 'T12:00Z').getUTCDay();
  return addDays(dateStr, -((weekday + 6) % 7));
}

export const getDaysBetween = (startStr, endStr) => {
  const dates = [];
  let curr = startStr;
  while (curr <= endStr) {
    dates.push(curr);
    curr = addDays(curr, 1);
  }
  return dates;
};

export function getOriginalPlanDate(task, cell) {
  if (cell.originalDate) return cell.originalDate;
  const sourceId = cell.sourceCellId || cell.id;
  const rosieDate = sourceId.match(/\/(\d{4}-\d{2}-\d{2})(?:~\d+)?$/)?.[1];
  if (rosieDate) return rosieDate;

  // Manually added tasks assign each original block by its index in the date window.
  const blockIndex = sourceId.match(/^cell_\d+_(\d+)_/)?.[1];
  if (blockIndex == null) return undefined;
  const dates = getDaysBetween(task.startDate, task.endDate);
  return dates[Number(blockIndex) % dates.length];
}

export const getWeekdayLabel = (dateStr) => {
  const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return days[new Date(dateStr + 'T12:00Z').getUTCDay()];
};

export const COLOR_THEMES = {
  blue:    { name: '数学蓝', light: 'bg-blue-50',    border: 'border-blue-300',    text: 'text-blue-700',    dot: 'bg-blue-500' },
  orange:  { name: '物理橙', light: 'bg-orange-50',  border: 'border-orange-300',  text: 'text-orange-700',  dot: 'bg-orange-500' },
  emerald: { name: '英语绿', light: 'bg-emerald-50', border: 'border-emerald-300', text: 'text-emerald-700', dot: 'bg-emerald-500' },
  purple:  { name: '编程紫', light: 'bg-purple-50',  border: 'border-purple-300',  text: 'text-purple-700',  dot: 'bg-purple-500' },
  rose:    { name: '语文红', light: 'bg-rose-50',    border: 'border-rose-300',    text: 'text-rose-700',    dot: 'bg-rose-500' },
};

// ==================== 周期均分生成函数 ====================
export const createDistributedCells = (totalAmount, unitPerBlock, startDate, endDate) => {
  const dates = getDaysBetween(startDate, endDate);
  if (dates.length === 0) return [];
  const totalBlocks = Math.ceil(totalAmount / unitPerBlock);
  const cells = [];
  let remaining = totalAmount;

  for (let i = 0; i < totalBlocks; i++) {
    const cap = Math.min(unitPerBlock, remaining);
    remaining -= cap;
    const assignedDate = dates[i % dates.length];
    cells.push({
      id: `cell_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      date: assignedDate,
      capacity: cap,
      completed: 0,
      isStarred: false,
      isCatchUp: false,
    });
  }
  return cells.sort((a, b) => a.date.localeCompare(b.date));
};

export function canPostpone(task, today) {
  return !isOptional(task) && task.cells.some(cell => isPendingCell(cell) && cell.date <= today && !isNextDayMakeup(cell));
}

export function canMoveDailyCell(cell, today, includeOverdue = false) {
  return cell.canMakeUpNextDay && cell.date === cell.endDate && (cell.date >= today || includeOverdue) && isPendingCell(cell);
}

export function isNextDayMakeup(cell) {
  return cell.canMakeUpNextDay && cell.isCatchUp && cell.date > cell.endDate;
}

export function cellPostponeDates(task, cell, today, includeOverdue) {
  if (isOptional(task) || !isPendingCell(cell) || isNextDayMakeup(cell)) return [];
  if (canMoveDailyCell(cell, today, includeOverdue)) {
    const after = cell.date < today ? today : cell.date;
    const dates = getDaysBetween(addDays(after, 1), addDays(after, 7));
    if (task.weekdaysOnly) return dates.filter(date => !isWeekend(date));
    return [...dates.filter(date => !isWeekend(date)), ...dates.filter(isWeekend)];
  }
  const due = cell.endDate || task.endDate;
  if (due <= today) return cell.date < today && (!task.weekdaysOnly || !isWeekend(today)) ? [today] : [];
  const next = addDays(cell.date, 1);
  return getDaysBetween(next < today ? today : next, due).filter(date => !task.weekdaysOnly || !isWeekend(date));
}

export function findAdvanceCell(cells, afterDate) {
  return cells.filter(cell => cell.date > afterDate && isPendingCell(cell) && canCheckIn(cell))
    .sort((a, b) => (b.endDate || b.date).localeCompare(a.endDate || a.date) || b.date.localeCompare(a.date) ||
      Number(b.completed > 0) - Number(a.completed > 0))[0];
}

export function restoreTask(task) {
  const cells = task.cells.map(cell => Number.isFinite(cell.completed) ? cell : { ...cell, completed: 0 });
  let unitPerBlock = task.unitPerBlock;
  if (unitPerBlock == null && cells.length) {
    const sizes = cells.map(cell => cell.capacity);
    const smallest = Math.min(...sizes);
    const largest = Math.max(...sizes);
    unitPerBlock = smallest === largest ? smallest : `${smallest}–${largest}`;
  }
  const minutesPerUnit = task.minutesPerUnit ?? (task.mode === 'count' && task.id.startsWith('task_') ? 10 : undefined);
  return { ...task, cells, unitPerBlock, minutesPerUnit, atomicStep: task.mode === 'duration' ? 10 : 1 };
}

export function restoreBoard(saved, initialTasks, quantityCellIds) {
  const savedTasks = saved?.tasks ?? saved;
  if (!Array.isArray(savedTasks) || !savedTasks.every(task => typeof task?.id === 'string' && Array.isArray(task.cells) &&
    task.cells.every(cell => typeof cell?.id === 'string' && typeof cell.date === 'string'))) return initialTasks;

  const knownQuantities = new Set(quantityCellIds);
  const plannedCells = new Map(initialTasks.flatMap(task => task.cells.map(cell => [cell.id, { task, cell }])));
  const previousSeeds = new Set(Array.isArray(saved?.seededCounts) ? saved.seededCounts : []);
  const savedBySource = new Map();
  const restored = new Map();
  const addCell = (task, cell) => {
    if (!restored.has(task.id)) restored.set(task.id, { ...task, cells: [] });
    restored.get(task.id).cells.push(cell);
  };

  for (const task of savedTasks) {
    for (const cell of task.cells) {
      const source = cell.sourceCellId || cell.id;
      const entries = savedBySource.get(source) ?? [];
      entries.push({ task, cell });
      savedBySource.set(source, entries);
    }
  }
  for (const [source, entries] of savedBySource) {
    const current = plannedCells.get(source);
    if (!knownQuantities.has(source)) {
      for (const { task, cell } of entries) {
        addCell(task, current ? { ...cell, canMakeUpNextDay: current.cell.canMakeUpNextDay } : cell);
      }
      continue;
    }
    if (!current) continue;
    const currentTask = { ...current.task, unitPerBlock: undefined };
    const compatible = entries.every(({ task }) => task.id === current.task.id);
    if (compatible && entries.reduce((sum, { cell }) => sum + cell.capacity, 0) === current.cell.capacity) {
      for (const { cell } of entries) {
        addCell(currentTask, { ...cell, startDate: current.cell.startDate, endDate: current.cell.endDate,
          canMakeUpNextDay: current.cell.canMakeUpNextDay,
          minutesPerUnit: current.cell.minutesPerUnit });
      }
      continue;
    }
    const firstPending = entries.find(({ cell }) => isPendingCell(cell)) ?? entries[0];
    const completed = compatible ? entries.reduce((sum, { cell }) => sum + (cell.completed || 0), 0) : 0;
    addCell(currentTask, { ...current.cell, date: firstPending.cell.date,
      completed: Math.min(completed, current.cell.capacity),
      isStarred: entries.some(({ cell }) => cell.isStarred),
      isCatchUp: entries.some(({ cell }) => cell.isCatchUp),
      skipped: entries.every(({ cell }) => cell.skipped),
    });
  }

  for (const { task, cell } of plannedCells.values()) {
    if (task.mode === 'count' && !isOptional(task) && !savedBySource.has(cell.id) && !previousSeeds.has(cell.id)) {
      addCell({ ...task, unitPerBlock: undefined }, cell);
    }
  }

  if (Array.isArray(saved)) {
    const savedIds = new Set(savedTasks.map(task => task.id));
    for (const task of initialTasks) {
      if (isOptional(task) && !savedIds.has(task.id)) restored.set(task.id, task);
    }
  }
  return [...restored.values()].map(restoreTask);
}

export function formalStars(tasks, saved = []) {
  const sources = new Set(tasks.flatMap(task => task.cells.map(cell => cell.boardSourceId)));
  const changed = tasks.flatMap(task => task.cells.filter(cell => cell.boardSourceId && cell.isStarred).map(cell => ({
    boardSourceId: cell.boardSourceId,
    boardUnits: cell.boardUnits,
    isStarred: true,
  })));
  return [...saved.filter(placement => !sources.has(placement.boardSourceId)), ...changed];
}

export function reconcileFormalBoard(seed, preferences) {
  const bySource = new Map();
  for (const placement of preferences ?? []) {
    const units = bySource.get(placement.boardSourceId) ?? new Set();
    for (const id of placement.boardUnits) units.add(id);
    bySource.set(placement.boardSourceId, units);
  }

  return seed.map(task => restoreTask({ ...task, unitPerBlock: undefined,
    cells: task.cells.flatMap(source => {
      const cell = { ...source, officialSkipped: source.skipped === true };
      const saved = bySource.get(cell.boardSourceId);
      if (!saved && !cell.boardSchedule) return [cell];
      const groups = new Map();
      for (const id of cell.boardUnits) {
        const date = cell.boardSchedule?.[id]?.date ?? cell.date;
        const isCatchUp = cell.boardSchedule?.[id]?.catchUp === true;
        const isStarred = saved?.has(id) ?? false;
        const key = `${date}/${isCatchUp}/${isStarred}`;
        const group = groups.get(key) ?? { date, isStarred, isCatchUp, boardUnits: [] };
        group.boardUnits.push(id);
        groups.set(key, group);
      }
      let offset = 0;
      return [...groups.values()].map(group => {
        const { boardUnits } = group;
        const boardCompleted = boardUnits.filter(id => cell.boardCompleted.includes(id));
        const restored = { ...cell, ...group, boardCompleted,
          id: offset === 0 ? cell.id : `${cell.id}~${offset}`,
          sourceCellId: cell.id,
          sourceUnitOffset: offset,
          capacity: boardUnits.length,
          completed: boardCompleted.length,
          boardUndoable: cell.boardUndoable?.filter(id => boardUnits.includes(id)),
          boardAvailable: cell.boardAvailable?.filter(id => boardUnits.includes(id)),
        };
        offset += boardUnits.length;
        return restored;
      });
    }).sort((a, b) => a.date.localeCompare(b.date)),
  }));
}

function scheduleSource(task, cell) {
  return cell.boardScheduleStepId ?? JSON.stringify([task.id, cell.sourceCellId ?? cell.id]);
}

function scheduleUnits(cell) {
  if (cell.skipped) return [];
  if (cell.boardUnits) {
    const completed = new Set(cell.boardCompleted);
    return cell.boardUnits.filter(id => !completed.has(id));
  }
  const start = (cell.sourceUnitOffset ?? 0) + cell.completed;
  return Array.from({ length: remainingUnits(cell) }, (_, index) => String(start + index));
}

export function boardScheduleChanges(before, after) {
  const placements = new Map();
  for (const task of before) for (const cell of task.cells) {
    const stepId = scheduleSource(task, cell);
    for (const id of scheduleUnits(cell)) {
      placements.set(JSON.stringify([stepId, id]), {
        date: cell.date, ...(cell.isCatchUp && { catchUp: true }),
      });
    }
  }
  const changes = new Map();
  for (const task of after) for (const cell of task.cells) {
    const stepId = scheduleSource(task, cell);
    const to = { date: cell.date, ...(cell.isCatchUp && { catchUp: true }) };
    for (const id of scheduleUnits(cell)) {
      const from = placements.get(JSON.stringify([stepId, id]));
      if (!from || from.date === to.date && from.catchUp === to.catchUp) continue;
      const key = JSON.stringify([stepId, from, to]);
      const change = changes.get(key) ?? { stepId, ...to, from, unitIds: [] };
      change.unitIds.push(id);
      changes.set(key, change);
    }
  }
  return [...changes.values()];
}

export function summarizeRebalance(plan) {
  const { base, tasks, changes, scheduleCapacity, remainingToday, today } = plan;
  const tasksBySource = new Map(base.flatMap(task => task.cells.map(cell => [scheduleSource(task, cell), task])));
  const transfers = new Map();
  const changedDates = new Set();
  for (const change of changes) {
    const task = tasksBySource.get(change.stepId);
    const from = change.from.date;
    const to = change.date;
    changedDates.add(from);
    changedDates.add(to);
    const key = JSON.stringify([task.id, from, to]);
    const transfer = transfers.get(key) ?? {
      key, title: task.title, from, to, unit: task.quantityUnit || (task.mode === 'duration' ? 'm' : '题'), amount: 0,
    };
    transfer.amount += change.unitIds.length;
    transfers.set(key, transfer);
  }
  const before = getPlannedLoad(base);
  const after = getPlannedLoad(tasks);
  const dueOnDay = getPlannedLoad(tasks.map(task => ({
    ...task, cells: task.cells.filter(cell => cell.date === (cell.endDate || task.endDate)),
  })));
  const dates = [...new Set([...before.keys(), ...after.keys(), ...changedDates])].sort().flatMap(date => {
    const available = remainingToday?.date === date ? remainingToday.minutes : getDailyCapacity(date, scheduleCapacity)?.netMinutes;
    const was = before.get(date) ?? 0;
    const next = after.get(date) ?? 0;
    const beforePercent = available === undefined ? null : waterlinePercent(was, available);
    const afterPercent = available === undefined ? null : waterlinePercent(next, available);
    if (!changedDates.has(date) && !(date >= today && (beforePercent > 100 || afterPercent > 100))) return [];
    return [{ date, available, was, next, beforePercent, afterPercent, dueMinutes: dueOnDay.get(date) ?? 0 }];
  });
  return { dates, transfers: [...transfers.values()], overloaded: dates.some(day => day.afterPercent > 100 && day.date >= today) };
}

export function overlayBoardCompletions(tasks, completions, saving) {
  if (!completions.length) return tasks;
  const bySource = new Map();
  for (const { boardSourceId, unitIds } of completions) {
    const units = bySource.get(boardSourceId) ?? new Set();
    for (const id of unitIds) units.add(id);
    bySource.set(boardSourceId, units);
  }
  return tasks.map(task => {
    let changed = false;
    const cells = task.cells.map(cell => {
      const units = bySource.get(cell.boardSourceId);
      if (cell.skipped || !units || !cell.boardUnits.some(id => units.has(id))) return cell;
      const recorded = new Set(cell.boardCompleted);
      const boardCompleted = cell.boardUnits.filter(id => recorded.has(id) || units.has(id));
      changed = true;
      return { ...cell, boardCompleted, completed: boardCompleted.length, boardSaving: saving };
    });
    return changed ? { ...task, cells } : task;
  });
}

export function recoverFutureOverdueCells(tasks, today) {
  let recovered = false;
  const restored = tasks.map(task => {
    const date = nextHomeworkDate(today, !task.weekdaysOnly);
    const cells = task.cells.map(cell => {
      if (!isPendingCell(cell) || isNextDayMakeup(cell) || cell.date <= date || (cell.endDate || task.endDate) > today) return cell;
      recovered = true;
      return { ...cell, date };
    });
    return cells.some((cell, index) => cell !== task.cells[index])
      ? { ...task, cells: cells.sort((a, b) => a.date.localeCompare(b.date)) } : task;
  });
  return { tasks: recovered ? restored : tasks, recovered };
}

export const waterlinePercent = (load, capacity) => capacity === 0
  ? (load > 0 ? Infinity : 0)
  : Math.ceil(Math.max(0, load / capacity * 100 - 1e-8));
export const formatWaterlinePercent = percent => Number.isFinite(percent) ? `${percent}%` : '>100%';
