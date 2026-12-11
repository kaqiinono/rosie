'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { isHomeworkWeekend as isWeekend, shiftHomeworkDate as addDays } from '@rosie/tasks'
import { Button } from '@rosie/ui/themes'
import { getDailyCapacity, getPlannedLoad, reallocate, reallocateByCapacity } from './capacity'
import { boardScheduleChanges, canCheckIn, canCompleteCell, canCompleteUnit, canMoveDailyCell, canPostpone, cellPostponeDates,
  findAdvanceCell, formalStars, formatWaterlinePercent, getDaysBetween, getWeekStart, isNextDayMakeup,
  isOptional, isPendingCell, overlayBoardCompletions, reconcileFormalBoard, recoverFutureOverdueCells,
  restoreBoard, restoreTask, summarizeRebalance, waterlinePercent } from './boardGridModel'
import { scheduleWeighted } from './weightedSchedule'
import { AddTaskModal, BoardDetailsContext, BoardToolbarMore, DateTabArrow, GridAction, HabitTags,
  HomeworkTimeLabel, MatrixBoardView, RebalanceDialog } from './BoardGrid'
import DayExecutionView from './DayExecutionView'
import MobileWeekBoard from './MobileWeekBoard'
import CompletionBursts from './CompletionBursts'
import './boardGrid.css'

const mobileWeekQuery = '(max-width: 767px)'
const mobileWeekLayout = () => window.matchMedia(mobileWeekQuery).matches
const serverWeekLayout = () => false

function subscribeWeekLayout(update) {
  const media = window.matchMedia(mobileWeekQuery)
  media.addEventListener('change', update)
  return () => media.removeEventListener('change', update)
}

const compactToolbarQuery = '(max-width: 1100px), (max-height: 560px)'

function useCourseCapacity(getCapacities) {
  const [loaded, setLoaded] = useState(null)
  const snapshot = useRef(null)
  const capacity = loaded?.source === getCapacities ? loaded.days : null

  const ensure = useCallback(dates => {
    const cached = snapshot.current?.source === getCapacities ? snapshot.current.days : null
    const missing = [...new Set(dates)].filter(date => !getDailyCapacity(date, cached))
    if (!missing.length) return cached
    const result = getCapacities(missing)
    if (!result) return null
    const days = { ...cached, ...result }
    snapshot.current = { source: getCapacities, days }
    setLoaded(snapshot.current)
    return days
  }, [getCapacities])

  return { capacity, ensure }
}

export default function BoardView({ today, seed, savedTasks, getCapacities, availableTime, formal = false, revision,
  onProgress, onSchedule, onSave, onDetails, onAdd, onVisibleDates, onEditTime, readRemainingTime }) {
  const { tasks: initialTasks, quantityCellIds } = seed;
  const initialToday = today;
  const [todayStr, setBoardToday] = useState(initialToday);
  const [remainingHomework, setRemainingHomework] = useState(availableTime);
  const [compactToolbar, setCompactToolbar] = useState(false);
  const narrow = useSyncExternalStore(subscribeWeekLayout, mobileWeekLayout, serverWeekLayout);
  const [bursts, setBursts] = useState([]);
  const nextBurstId = useRef(0);
  const currentWeekStart = getWeekStart(todayStr);
  const [loadedBoard] = useState(() => {
    if (formal) return { tasks: reconcileFormalBoard(initialTasks, savedTasks), recovered: false };
    return recoverFutureOverdueCells(restoreBoard(savedTasks, initialTasks, quantityCellIds), todayStr);
  });
  const [tasks, setTasks] = useState(loadedBoard.tasks);
  const { capacity, ensure } = useCourseCapacity(getCapacities);
  const currentTasks = useRef(tasks);
  const waitingForCapacity = useRef(false);
  const waitingForProgress = useRef(false);
  const pendingCompletions = useRef([]);
  const formalState = useRef({ tasks: initialTasks, revision: revision ?? -1, today: initialToday });
  const stars = useRef(formal ? savedTasks ?? [] : []);
  useEffect(() => { currentTasks.current = tasks; }, [tasks]);

  const [history, setHistory] = useState([]);
  const [viewMode, setViewMode] = useState('week'); // 'day' | 'week' | 'month'
  const [displayMode, setDisplayMode] = useState('focus'); // 'focus' | 'review'
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [weekStart, setWeekStart] = useState(currentWeekStart);
  const [autoRebalance, setAutoRebalance] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [progressError, setProgressError] = useState(null);
  const [rebalancePlan, setRebalancePlan] = useState(null);
  const [preparingRebalance, setPreparingRebalance] = useState(false);
  const [applyingRebalance, setApplyingRebalance] = useState(false);
  const [edited, setEdited] = useState(loadedBoard.recovered);

  useEffect(() => {
    if (!progressError) return;
    const timer = window.setTimeout(() => setProgressError(null), 4800);
    return () => window.clearTimeout(timer);
  }, [progressError]);

  useEffect(() => {
    if (!formal) return;
    const media = window.matchMedia(compactToolbarQuery);
    const update = () => setCompactToolbar(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [formal]);

  useEffect(() => {
    if (!edited) return;
    if (formal) {
      stars.current = formalStars(tasks, stars.current);
      onSave(stars.current);
    } else {
      onSave(tasks);
    }
  }, [tasks, edited, formal, onSave]);

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 2600);
  };

  function refreshHomeworkTime() {
    if (!refreshRemainingTime().ok) showToast('暂时无法刷新剩余作业时间，请重试');
  }

  const renderFormalState = useCallback(() => {
    stars.current = formalStars(currentTasks.current, stars.current);
    const reconciled = reconcileFormalBoard(formalState.current.tasks, stars.current);
    currentTasks.current = overlayBoardCompletions(reconciled, pendingCompletions.current, true);
    setTasks(currentTasks.current);
  }, []);

  const installFormalState = useCallback(({ tasks: incoming, revision, today }) => {
    if (!Array.isArray(incoming) || (Number.isFinite(revision) && revision < formalState.current.revision)) return;
    const previousDay = formalState.current.today;
    const date = today || previousDay;
    formalState.current = { tasks: incoming, revision: revision ?? formalState.current.revision, today: date };
    renderFormalState();
    if (date !== previousDay) {
      setBoardToday(date);
      setSelectedDate(selected => selected === previousDay ? date : selected);
      setWeekStart(selected => selected === getWeekStart(previousDay) ? getWeekStart(date) : selected);
    }
  }, [renderFormalState]);

  useEffect(() => { setRemainingHomework(availableTime); }, [availableTime]);

  useEffect(() => {
    if (formal) installFormalState({ tasks: initialTasks, revision, today });
  }, [formal, initialTasks, revision, today, installFormalState]);

  function refreshRemainingTime() {
    const remaining = readRemainingTime();
    const ok = remaining?.date === todayStr;
    if (ok) setRemainingHomework(remaining);
    return { ok, remainingHomework: remaining };
  }

  function trackFormalProgress(boardSourceId, unitIds, complete) {
    const related = formalState.current.tasks.flatMap(task => task.cells).filter(item => item.boardSourceId === boardSourceId);
    const reversible = new Set(related.flatMap(item => complete ? item.boardUndoable ?? [] : item.boardAvailable ?? item.boardUnits));
    const undo = unitIds.filter(id => reversible.has(id));
    setHistory(previous => {
      const kept = undo.length ? previous : previous.filter(item => item.boardSourceId !== boardSourceId);
      return undo.length ? [...kept.slice(-15), { boardSourceId, unitIds: undo, complete: !complete }] : kept;
    });
  }

  async function submitFormalProgress(cell, unitIds, complete, track = true) {
    if (!unitIds.length || waitingForProgress.current || pendingCompletions.current.length || !cell.boardStepId) return false;
    waitingForProgress.current = true;
    const response = await onProgress({ stepId: cell.boardStepId, unitIds, complete });
    waitingForProgress.current = false;
    if (response.tasks) installFormalState(response);
    if (!response.ok) {
      setProgressError({ message: response.message || '作业进度保存失败，请重试。' });
      return false;
    }
    if (track) trackFormalProgress(cell.boardSourceId, unitIds, complete);
    return true;
  }

  async function queueFormalCompletion(task, cell, unitIds, advanceMessage, stamp) {
    if (!unitIds.length || !cell.boardStepId) return;
    if (waitingForProgress.current) {
      showToast('正在保存其他作业调整，请稍后打卡。');
      return;
    }
    showCompletionBurst(stamp);
    pendingCompletions.current.push({
      taskId: task.id, title: task.title, boardSourceId: cell.boardSourceId,
      stepId: cell.boardStepId, unitIds, advanceMessage,
    });
    renderFormalState();
    if (pendingCompletions.current.length > 1) return;

    const rebalance = new Set();
    while (pendingCompletions.current.length) {
      const change = pendingCompletions.current[0];
      const { stepId, boardSourceId, unitIds } = change;
      const sentRevision = formalState.current.revision;
      const response = await onProgress({ stepId, boardSourceId, unitIds, complete: true });
      pendingCompletions.current.shift();
      if (response.tasks && (!Number.isFinite(response.revision) || response.revision >= formalState.current.revision)) {
        installFormalState(response);
      } else {
        if (response.ok && !response.tasks && formalState.current.revision === sentRevision) {
          formalState.current.tasks = overlayBoardCompletions(formalState.current.tasks, [change], false);
        }
        renderFormalState();
      }
      if (response.ok) {
        const savedUnits = response.savedUnitIds ?? unitIds;
        if (savedUnits.length) trackFormalProgress(boardSourceId, savedUnits, true);
        if (autoRebalance) rebalance.add(change.taskId);
        if (change.advanceMessage) showToast(change.advanceMessage);
      } else {
        setProgressError({ message: `「${change.title}」${response.message || '打卡未保存，请重试。'}` });
      }
    }
    for (const taskId of rebalance) await applyWeighted({ kind: 'all', taskId });
  }

  const pushHistory = (currentTasks) => {
    setEdited(true);
    setHistory((prev) => [...prev.slice(-15), JSON.parse(JSON.stringify(currentTasks))]);
  };

  async function submitFormalSchedule(changes, mode) {
    if (waitingForProgress.current || pendingCompletions.current.length) return false;
    waitingForProgress.current = true;
    const { today, revision } = formalState.current;
    const result = await onSchedule({ schedule: { today, mode, changes }, revision });
    waitingForProgress.current = false;
    if (result.tasks) installFormalState(result);
    if (!result.ok) {
      const message = result.message || '作业排期保存失败，请重试。';
      if (mode === 'defer' || mode === 'deferCell' || mode === 'deferDaily') setProgressError({ message });
      else showToast(message);
    }
    return result.ok;
  }

  async function saveFormalSchedule(before, after, mode) {
    const changes = boardScheduleChanges(before, after);
    if (!changes.length) return true;
    if (!await submitFormalSchedule(changes, mode)) return false;
    const schedule = changes.map(({ stepId, unitIds, from, date, catchUp }) => ({
      stepId, unitIds, ...from, from: { date, ...(catchUp && { catchUp }) },
    }));
    setHistory(previous => [...previous.slice(-15), { schedule }]);
    return true;
  }

  const handleUndo = async () => {
    if (pendingCompletions.current.length || history.length === 0) return;
    const last = history[history.length - 1];
    if (last.schedule) {
      if (!await submitFormalSchedule(last.schedule, 'undo')) return;
    } else if (last.boardSourceId) {
      const targets = currentTasks.current.flatMap(task => task.cells).filter(cell => cell.boardSourceId === last.boardSourceId && !cell.boardLocked);
      const eligible = new Set(targets.flatMap(cell => last.complete ?
        cell.boardUnits.filter(id => canCompleteUnit(cell, id)) : cell.boardUndoable ?? []));
      const units = last.unitIds.filter(id => eligible.has(id));
      if (!units.length) {
        setHistory(previous => previous.filter(item => item !== last));
        showToast('这笔作业进度已无法撤销');
        return;
      }
      if (!await submitFormalProgress(targets[0], units, last.complete, false)) return;
    } else if (formal) {
      stars.current = formalStars(last, stars.current);
      setTasks(reconcileFormalBoard(formalState.current.tasks, stars.current));
    } else {
      setTasks(last);
    }
    setHistory(previous => previous.filter(item => item !== last));
    showToast('已撤销上一步操作');
  };

  // 统计所有 date < todayStr 的未完成历史遗留格子数
  const overdueCount = useMemo(() => tasks.reduce((count, task) => isOptional(task) ? count : count +
    task.cells.filter(cell => cell.date < todayStr && (cell.endDate || task.endDate) >= todayStr && isPendingCell(cell)).length,
  0), [tasks, todayStr]);
  const dailyLoad = useMemo(() => getPlannedLoad(tasks), [tasks]);
  const overloaded = formal ? [] : [...dailyLoad].flatMap(([date, minutes]) => {
    const day = getDailyCapacity(date, capacity);
    const available = remainingHomework?.date === date ? remainingHomework.minutes : day?.netMinutes;
    const percent = available === undefined ? 0 : waterlinePercent(minutes, available);
    return date >= todayStr && percent > 100 ? [{ date, percent }] : [];
  }).sort((a, b) => a.date.localeCompare(b.date));
  const pastDeadline = !formal && tasks.some(task => !isOptional(task) && task.cells.some(cell =>
    isPendingCell(cell) && (cell.endDate || task.endDate) < todayStr));

  const prepareWeightedSchedule = async (options, newTask) => {
    if (waitingForCapacity.current || waitingForProgress.current || pendingCompletions.current.length) return null;
    if (options.preferWeekdays) {
      waitingForCapacity.current = true;
      const result = refreshRemainingTime();
      waitingForCapacity.current = false;
      if (!result.ok) {
        showToast('暂时无法读取今天的空余时间，请重试');
        return null;
      }
      options = { ...options, remainingToday: result.remainingHomework };
    }
    let base = currentTasks.current;
    let scheduleCapacity = capacity;
    let board = newTask ? [...base, newTask] : base;
    let result = scheduleWeighted(board, scheduleCapacity, todayStr, options);
    if (result.missing?.length) {
      waitingForCapacity.current = true;
      const available = await ensure(result.missing);
      waitingForCapacity.current = false;
      if (available) {
        base = currentTasks.current;
        board = newTask ? [...base, newTask] : base;
        scheduleCapacity = available;
        result = scheduleWeighted(board, scheduleCapacity, todayStr, options);
      }
      if (result.missing?.length) {
        showToast('暂时无法读取这些日期的课程表容量');
        return null;
      }
    }
    return { ...result, base, scheduleCapacity, remainingToday: options.remainingToday,
      today: todayStr, revision: formalState.current.revision, capacitySource: getCapacities };
  };

  const commitWeightedSchedule = async (plan, kind) => {
    if (formal) return saveFormalSchedule(plan.base, plan.tasks, kind);
    if (plan.tasks !== plan.base) {
      pushHistory(plan.base);
      setTasks(plan.tasks);
    }
    return true;
  };

  const applyWeighted = async (options, newTask) => {
    const result = await prepareWeightedSchedule(options, newTask);
    if (!result || !await commitWeightedSchedule(result, options.kind)) return null;
    return result;
  };

  const handleSpreadOverdue = async () => {
    if (!overdueCount) return;
    const result = await applyWeighted({ kind: 'history' });
    if (result?.moved) showToast('已按空余时间平摊未过截止日的历史遗留');
  };

  const handleRebalanceAll = async () => {
    if (preparingRebalance) return;
    setPreparingRebalance(true);
    try {
      const result = await prepareWeightedSchedule({ kind: 'all', preferWeekdays: true });
      if (!result) return;
      const plan = { ...result, changes: boardScheduleChanges(result.base, result.tasks) };
      setRebalancePlan({ ...plan, summary: summarizeRebalance(plan) });
    } finally {
      setPreparingRebalance(false);
    }
  };

  const rebalanceStale = rebalancePlan && (rebalancePlan.base !== tasks || rebalancePlan.today !== todayStr ||
    rebalancePlan.capacitySource !== getCapacities ||
    (formal && rebalancePlan.revision !== formalState.current.revision));
  async function confirmRebalance() {
    if (!rebalancePlan || applyingRebalance || !rebalancePlan.changes.length) return;
    if (rebalanceStale || rebalancePlan.base !== currentTasks.current ||
      (formal && rebalancePlan.revision !== formalState.current.revision)) {
      setRebalancePlan({ ...rebalancePlan, error: '作业排期已更新，请关闭后重新预览。' });
      return;
    }
    setApplyingRebalance(true);
    try {
      if (!await commitWeightedSchedule(rebalancePlan, 'all')) {
        setRebalancePlan({ ...rebalancePlan, error: '重排保存失败，请查看最新排期后重试。' });
        return;
      }
      setRebalancePlan(null);
      showToast('已按空余时间全局加权重排');
    } finally {
      setApplyingRebalance(false);
    }
  }

  async function readPostponeCapacity(dates, before) {
    waitingForCapacity.current = true;
    try {
      const [available, result] = await Promise.all([
        ensure(dates),
        dates.includes(todayStr) ? refreshRemainingTime() : null,
      ]);
      if (!available || dates.some(date => !getDailyCapacity(date, available)) || result?.ok === false) {
        setProgressError({ message: '暂时无法读取目标日期的课表容量，请重试。' });
        return null;
      }
      if (before !== currentTasks.current || waitingForProgress.current || pendingCompletions.current.length) {
        setProgressError({ message: '作业排期已变化，请重新顺延。' });
        return null;
      }
      return result?.remainingHomework
        ? { ...available, [todayStr]: { ...getDailyCapacity(todayStr, available), netMinutes: result.remainingHomework.minutes } }
        : available;
    } finally {
      waitingForCapacity.current = false;
    }
  }

  async function savePostponement(before, after, mode) {
    if (formal) return saveFormalSchedule(before, after, mode);
    pushHistory(before);
    setTasks(after);
    return true;
  }

  const handlePostponeTask = async (taskId) => {
    if (waitingForProgress.current || waitingForCapacity.current || pendingCompletions.current.length) {
      setProgressError({ message: '正在处理作业，请稍后顺延。' });
      return;
    }
    const before = currentTasks.current;
    const row = before.find(task => task.id === taskId);
    if (!row || !canPostpone(row, todayStr)) {
      setProgressError({ message: '没有今天或更早的待做任务可以顺延。' });
      return;
    }
    const dailyCells = row.cells.filter(cell => cell.date <= todayStr && canMoveDailyCell(cell, todayStr, true));
    const dailyCell = dailyCells.find(cell => cell.date === todayStr) ?? dailyCells[0];
    if (dailyCell) return handlePostponeCell(taskId, dailyCell.id, true);

    const cells = row.cells.filter(cell => cell.date <= todayStr && isPendingCell(cell) && !isNextDayMakeup(cell));
    const daily = cells.some(cell => cell.canMakeUpNextDay);
    const dates = getDaysBetween(addDays(todayStr, 1), addDays(todayStr, daily ? 7 : 21))
      .filter(date => !row.weekdaysOnly || !isWeekend(date));
    const available = await readPostponeCapacity(dates, before);
    if (!available) return;
    const placed = reallocateByCapacity(row, cells, dates, available, getPlannedLoad(before), { preferWeekdays: daily });
    if (!placed) {
      setProgressError({ message: `未来${daily ? ' 7 天' : '三周'}的可用排期不足，无法顺延这些待做任务。` });
      return;
    }
    const selected = new Set(cells);
    const after = before.map(item => item === row ? restoreTask({ ...row, unitPerBlock: undefined,
      cells: [...row.cells.filter(cell => !selected.has(cell)), ...placed.map(cell =>
        cell.date > (cell.endDate || row.endDate) ? { ...cell, isCatchUp: true } : cell)]
        .sort((a, b) => a.date.localeCompare(b.date)),
    }) : item);
    if (await savePostponement(before, after, 'defer')) showToast(`已按空余时间顺延「${row.title}」`);
  };

  async function handlePostponeCell(taskId, cellId, includeOverdueDaily = false) {
    if (waitingForProgress.current || waitingForCapacity.current || pendingCompletions.current.length) {
      setProgressError({ message: '正在处理作业，请稍后顺延。' });
      return;
    }
    const before = currentTasks.current;
    const task = before.find(item => item.id === taskId);
    const cell = task?.cells.find(item => item.id === cellId);
    const dates = cell ? cellPostponeDates(task, cell, todayStr, includeOverdueDaily) : [];
    if (!dates.length) {
      setProgressError({ message: '这格没有可顺延的日期。' });
      return;
    }
    const makeup = canMoveDailyCell(cell, todayStr, includeOverdueDaily);
    const available = await readPostponeCapacity(dates, before);
    if (!available) return;
    const groups = before.map(item => ({
      task: item,
      cells: makeup && cell.boardOccurrence
        ? item.cells.filter(part => part.boardOccurrence === cell.boardOccurrence &&
          part.date === cell.date && canMoveDailyCell(part, todayStr, includeOverdueDaily))
        : item === task ? [cell] : [],
    })).filter(group => group.cells.length);
    const workload = getPlannedLoad(groups.map(group => ({ ...group.task, cells: group.cells }))).get(cell.date) ?? 0;
    const load = getPlannedLoad(before);
    const date = dates.find(candidate => {
      const free = getDailyCapacity(candidate, available).netMinutes - (load.get(candidate) ?? 0);
      return free > 0 && free + 1e-8 >= workload;
    });
    if (!date) {
      setProgressError({ message: makeup ? '未来 7 天的可用排期不足，无法安排补做。'
        : '可顺延日期的空余时间不足，排期保持原样。' });
      return;
    }
    const byTask = new Map(groups.map(group => [group.task, group.cells]));
    const after = before.map(item => {
      const selected = byTask.get(item);
      if (!selected) return item;
      const moved = reallocate(selected, [date], available).map(part =>
        makeup && part.date === date ? { ...part, isCatchUp: true } : part);
      return restoreTask({ ...item, unitPerBlock: undefined,
        cells: item.cells.flatMap(part => part === selected[0] ? moved : selected.includes(part) ? [] : [part])
          .sort((a, b) => a.date.localeCompare(b.date)),
      });
    });
    if (!await savePostponement(before, after, makeup ? 'deferDaily' : 'deferCell')) return;
    showToast(makeup ? `已将「${task.title}」剩余部分安排在 ${date.slice(5)} 补做`
      : `已将「${task.title}」此格顺延至${date === todayStr ? '今天' : ` ${date.slice(5)}`}`);
  }

  const rebalanceAfterEdit = (updated, taskId) => autoRebalance
    ? scheduleWeighted(updated, capacity, todayStr, { kind: 'all', taskId }).tasks
    : updated;

  // 原子步进打卡 (+1题 或 +10m)，遵循“今日半格/星标 -> 今日普通 -> 历史遗留 -> 最远截止日倒推借调”
  const handleAtomicStep = async (taskId, { date, borrowAfter } = {}) => {
    const task = (formal ? currentTasks.current : tasks).find(item => item.id === taskId);
    if (!task) return;
    const incomplete = task.cells.filter(cell => isPendingCell(cell) && canCheckIn(cell));
    const preferredOn = day => {
      const cells = incomplete.filter(cell => cell.date === day);
      return cells.find(cell => cell.completed > 0) || cells.find(cell => cell.isStarred) || cells[0];
    };

    let targetCell;
    if (!borrowAfter) {
      targetCell = preferredOn(date || todayStr) || preferredOn(todayStr) || incomplete
        .filter(cell => cell.date < todayStr)
        .sort((a, b) => a.date.localeCompare(b.date))[0];
    }

    const borrowedFromFuture = !targetCell;
    if (borrowedFromFuture) {
      targetCell = findAdvanceCell(incomplete, borrowAfter || todayStr);
    }
    if (!targetCell) return;

    if (formal) {
      const additional = borrowAfter ? [] : incomplete.filter(cell => cell !== targetCell && cell.boardStepId === targetCell.boardStepId)
        .sort((a, b) => b.date.localeCompare(a.date));
      const units = [targetCell, ...additional].flatMap(cell => cell.boardUnits.filter(id => canCompleteUnit(cell, id)))
        .slice(0, task.atomicStep);
      return queueFormalCompletion(task, targetCell, units, borrowedFromFuture
        ? `已提前完成 ${units.length}${task.quantityUnit} 的计划量` : undefined);
    }

    const amount = Math.min(task.atomicStep, targetCell.capacity - targetCell.completed);
    pushHistory(tasks);
    setTasks(prevTasks => rebalanceAfterEdit(prevTasks.map(item => {
      if (item.id !== taskId) return item;
      const cells = item.cells.map(cell => cell.id === targetCell.id
        ? { ...cell, completed: Math.min(cell.capacity, cell.completed + amount) }
        : cell);
      return { ...item, cells };
    }), taskId));
    if (borrowedFromFuture) {
      const unit = task.mode === 'duration' ? '分钟作业' : task.quantityUnit || '道题';
      showToast(`已提前完成 ${targetCell.date.slice(5)} 的 ${amount} ${unit === '题' ? '道题' : unit}`);
    }
  };

  function showCompletionBurst(stamp) {
    if (!stamp || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const { left, top, width, height } = stamp.getBoundingClientRect();
    const id = nextBurstId.current++;
    setBursts(current => [...current, { id, x: left + width / 2, y: top + height / 2 }]);
  }

  const handleCellClick = async (taskId, cellId, { completeOnly = false, stamp } = {}) => {
    const task = (formal || completeOnly ? currentTasks.current : tasks).find(item => item.id === taskId);
    const target = task?.cells.find(cell => cell.id === cellId);
    if (!target || target.skipped || (completeOnly && !canCompleteCell(target))) return;
    if (formal) {
      const complete = isPendingCell(target);
      const units = complete ? target.boardUnits.filter(id => canCompleteUnit(target, id)) : target.boardUndoable ?? [];
      if (target.boardLocked || target.boardSaving || !units.length) return;
      if (complete) return queueFormalCompletion(task, target, units, target.date > todayStr
        ? `已提前完成 ${target.date.slice(5)} 的计划量` : undefined, stamp);
      if (!await submitFormalProgress(target, units, false)) return;
      if (autoRebalance) await applyWeighted({ kind: 'all', taskId });
      return;
    }
    if (isPendingCell(target)) showCompletionBurst(stamp);
    pushHistory(tasks);
    if (isPendingCell(target) && isOptional(task)) {
      showToast(`已完成「${task.title}」`);
    } else if (isPendingCell(target) && target.date > todayStr) {
      showToast(`已提前完成 ${target.date.slice(5)} 的任务块`);
    }
    setTasks(prevTasks => rebalanceAfterEdit(prevTasks.map(task => {
      if (task.id !== taskId) return task;
      return { ...task, cells: task.cells.map(cell => cell.id === cellId
        ? { ...cell, completed: completeOnly || cell.completed < cell.capacity ? cell.capacity : 0 } : cell) };
    }), taskId));
  };

  const handleCompleteDay = (taskId, date, stamp) => {
    const task = currentTasks.current.find(item => item.id === taskId);
    const cells = task?.cells.filter(cell => cell.date === date && isPendingCell(cell));
    if (!cells?.length || !cells.every(canCompleteCell)) return;

    if (formal) {
      for (const [index, cell] of cells.entries()) {
        const units = cell.boardUnits.filter(id => canCompleteUnit(cell, id));
        void queueFormalCompletion(task, cell, units, undefined, index === 0 ? stamp : undefined);
      }
      return;
    }

    showCompletionBurst(stamp);
    const ids = new Set(cells.map(cell => cell.id));
    pushHistory(currentTasks.current);
    setTasks(previous => rebalanceAfterEdit(previous.map(item => item.id === taskId ? {
      ...item,
      cells: item.cells.map(cell => ids.has(cell.id) ? { ...cell, completed: cell.capacity } : cell),
    } : item), taskId));
  };

  // 悬停小星星独立切换重点标记
  const handleToggleStar = (e, taskId, cellId) => {
    e.stopPropagation();
    pushHistory(tasks);
    setTasks((prevTasks) =>
      prevTasks.map((task) => {
        if (task.id !== taskId) return task;
        return {
          ...task,
          cells: task.cells.map((c) => (c.id === cellId ? { ...c, isStarred: !c.isStarred } : c)),
        };
      })
    );
  };

  const setSkippedCells = (taskId, ids, skipped) => {
    pushHistory(tasks);
    setTasks(previous => previous.map(task => task.id === taskId ? {
      ...task,
      cells: task.cells.map(cell => ids.has(cell.id) ? { ...cell, skipped } : cell),
    } : task));
  };

  const handleToggleSkip = (event, taskId, cellId, requestedState) => {
    event?.stopPropagation();
    const row = currentTasks.current.find(task => task.id === taskId);
    const cell = row?.cells.find(item => item.id === cellId);
    if (!cell || cell.officialSkipped || (!cell.skipped && !isPendingCell(cell))) return;

    const skipped = requestedState ?? !cell.skipped;
    if (skipped === !!cell.skipped) return;
    setSkippedCells(taskId, new Set([cellId]), skipped);
    showToast(skipped ? `已将「${row.title}」这一格标为不做` : `已恢复「${row.title}」这一格`);
  };

  function handleDetailAction(kind, detail) {
    if (formal) return;
    const { taskId, cellId, skipped, planDate } = detail;
    if (kind === 'skip') {
      handleToggleSkip(null, taskId, cellId, !skipped);
      return;
    }
    const task = currentTasks.current.find(item => item.id === taskId);
    const cell = task?.cells.find(item => item.id === cellId);
    if (!cell || !isPendingCell(cell) || cell.date !== planDate) {
      showToast('作业格已更新，请重新打开详情');
    } else {
      void handleCellClick(taskId, cellId);
    }
  }

  function openTaskDetails(task, cell, showPreview) {
    const sourceId = cell.sourceCellId || cell.id;
    if (!cell.boardStepId && !/\/\d{4}-\d{2}-\d{2}$/.test(sourceId)) {
      showPreview();
      return;
    }
    const minutes = task.cells.reduce((total, item) => item.date === cell.date
      ? total + item.capacity * (item.minutesPerUnit ?? task.minutesPerUnit ?? 0) : total, 0);
    const planMinutes = minutes > 0 ? Math.max(1, Math.round(minutes)) : 0;
    onDetails({ sourceId, taskId: task.id, cellId: cell.id, planDate: cell.date,
      planMinutes, skipped: !!cell.skipped, boardStepId: cell.boardStepId,
      canComplete: !formal && isPendingCell(cell) }, handleDetailAction);
  }

  const handleSkipDay = (taskId, date) => {
    const row = tasks.find(task => task.id === taskId);
    const pending = row?.cells.filter(cell => cell.date === date && isPendingCell(cell));
    if (!pending?.length) return;

    setSkippedCells(taskId, new Set(pending.map(cell => cell.id)), true);
    showToast(`已将「${row.title}」当日 ${pending.length} 块标为不做`);
  };

  const handleToggleDayStar = (taskId, day) => {
    const row = tasks.find(task => task.id === taskId);
    const pending = row?.cells.filter(cell => cell.date === day && isPendingCell(cell));
    if (!pending?.length) return;

    const ids = new Set(pending.map(cell => cell.id));
    const isStarred = pending.some(cell => !cell.isStarred);
    pushHistory(tasks);
    setTasks(previous => previous.map(task => task.id === taskId ? {
      ...task,
      cells: task.cells.map(cell => ids.has(cell.id) ? { ...cell, isStarred } : cell),
    } : task));
  };

  const toggleAutoRebalance = async () => {
    const nextVal = !autoRebalance;
    if (nextVal) {
      const result = await applyWeighted({ kind: 'all' });
      if (!result) return;
      showToast('已开启按空余时间自动重排');
    }
    setAutoRebalance(nextVal);
  };

  const handleResetDemo = () => {
    pushHistory(tasks);
    setTasks(initialTasks);
    showToast('已重置为初始示例数据');
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify({ tasks }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `homework-board-backup-${todayStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 备份文件');
  };

  const dayView = viewMode === 'day';
  const isWeek = viewMode === 'week';
  const startDate = dayView ? selectedDate : isWeek ? weekStart : addDays(todayStr, -2);
  const dateCount = dayView ? 1 : isWeek ? 7 : 21;
  const visibleDates = useMemo(() => Array.from({ length: dateCount }, (_, index) => addDays(startDate, index)),
    [dateCount, startDate]);
  const renderTimeLabel = date => <HomeworkTimeLabel date={date} capacity={capacity}
    editable={formal && date === todayStr} refreshable={date === todayStr && visibleDates.includes(todayStr)}
    remainingHomework={remainingHomework} onRefresh={refreshHomeworkTime} onEdit={onEditTime} />;
  const homeworkTimeLabel = renderTimeLabel(dayView ? selectedDate : todayStr);
  useEffect(() => {
    if (formal) onVisibleDates?.(visibleDates);
  }, [formal, onVisibleDates, visibleDates]);
  const scheduleThrough = useMemo(() => tasks.reduce((latest, task) =>
    task.endDate > latest ? task.endDate : latest, todayStr), [tasks, todayStr]);
  useEffect(() => {
    const dates = autoRebalance ? [...visibleDates, ...getDaysBetween(todayStr, scheduleThrough)] : [...visibleDates, todayStr];
    ensure(dates);
  }, [visibleDates, todayStr, scheduleThrough, autoRebalance, ensure]);

  const orderedTasks = useMemo(() => {
    const priorities = new Map(initialTasks.map(task => [task.id, task.priority]));
    const priority = task => priorities.get(task.id) || task.priority || 'P5';
    return tasks.filter(task => task.cells.length > 0).sort((a, b) =>
      Number(isOptional(a)) - Number(isOptional(b)) || priority(a).localeCompare(priority(b)));
  }, [tasks, initialTasks]);
  const visibleDaySet = new Set(visibleDates);
  const academicTasks = orderedTasks.filter(task => !isOptional(task));
  const tasksInView = academicTasks.filter(task => task.cells.some(cell => visibleDaySet.has(cell.date)));
  const habitDay = dayView ? selectedDate : visibleDaySet.has(todayStr) ? todayStr : null;
  const habits = habitDay ? orderedTasks.filter(isOptional).flatMap(task => task.cells.filter(cell =>
    cell.date === habitDay && !cell.skipped && (isPendingCell(cell) ? habitDay === todayStr : dayView || displayMode === 'review')
  ).map(cell => ({ task, cell }))) : [];
  const completedTasks = formal ? [] : tasksInView.filter(task =>
    task.cells.some(cell => !cell.skipped) && task.cells.every(cell => !isPendingCell(cell)));
  const renderedTasks = displayMode === 'focus'
    ? tasksInView.filter(task => task.cells.some(cell => visibleDaySet.has(cell.date) && isPendingCell(cell)))
    : tasksInView;
  const mobileWeek = isWeek && narrow;
  const useCompactToolbar = compactToolbar || narrow;
  const changeView = next => {
    if (next === 'day' && mobileWeek && !visibleDaySet.has(selectedDate)) {
      setSelectedDate(visibleDaySet.has(todayStr) ? todayStr : weekStart);
    }
    if (next === 'week' && dayView) setWeekStart(getWeekStart(selectedDate));
    setViewMode(next);
  };
  const spreadButton = overdueCount > 0 && (
    <Button size="1" variant="ghost" type="button" onClick={handleSpreadOverdue}
      className="flex items-center gap-1 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-amber-600">
      ⚡ 平摊历史遗留 ({overdueCount}块)
    </Button>
  );
  const scheduleButtons = <>
    <Button size="1" variant="ghost" type="button" onClick={handleRebalanceAll} disabled={preparingRebalance} aria-busy={preparingRebalance}
      className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition enabled:hover:bg-indigo-100 disabled:cursor-wait">
      {preparingRebalance ? '正在生成重排方案…' : '⚖️ 按空余时间全局加权重排'}
    </Button>
    <Button size="1" variant="ghost" type="button" onClick={toggleAutoRebalance}
      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${autoRebalance
        ? 'border-indigo-300 bg-indigo-50 text-indigo-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'}`}>
      {autoRebalance ? '✓ 自动重排已开' : '剩余自动重排'}
    </Button>
  </>;
  const addButton = <Button size="1" variant="ghost" type="button"
    onClick={() => formal ? onAdd?.() : setIsModalOpen(true)}
    className="rounded-lg bg-indigo-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-indigo-700">
    + 添加作业
  </Button>;

  return (
    <BoardDetailsContext.Provider value={openTaskDetails}>
      <div className={`homework-board flex flex-col overflow-auto bg-slate-50 ${isWeek ? 'h-full' : 'min-h-full max-h-full'}`}>
        {/* 顶部导航栏 */}
        <div role="group" aria-label="看板工具栏" className={`bg-white border-b border-slate-200 sticky top-0 z-20 px-4 md:px-6 shadow-xs ${formal ? 'py-2' : 'py-3.5'}`}>
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
            {formal ? <h1 className="sr-only">作业看板</h1> : <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-xs">
                燃
              </div>
              <div>
                <h1 className="text-base md:text-lg font-bold text-slate-900 leading-tight">作业密度燃尽看板</h1>
                <p className="text-xs text-slate-500">点击格子查看详情 · 从截止日往前做 · 一键平摊遗留</p>
              </div>
            </div>}

            <div className={`flex flex-wrap items-center gap-2 ${formal ? 'w-full' : ''}`}>
              {!useCompactToolbar && spreadButton}

              {/* 日/周/月切换 */}
              <div className="bg-slate-100 p-1 rounded-lg flex text-xs font-medium">
                {[
                  { id: 'day', label: '日视图' },
                  { id: 'week', label: '周视图' },
                  { id: 'month', label: '三周全景' },
                ].map(({ id, label }) => {
                  const active = viewMode === id;
                  if (active && id !== 'month') {
                    const day = id === 'day';
                    const date = day ? selectedDate : weekStart;
                    const current = day ? todayStr : currentWeekStart;
                    const setDate = day ? setSelectedDate : setWeekStart;
                    const step = day ? 1 : 7;
                    const range = day ? date : `${date} 至 ${visibleDates[6]}`;
                    const resetLabel = day ? '回到今天' : '回到本周';
                    return <div key={id} role="group" aria-label={`${label}日期切换`}
                      className="flex shrink-0 items-stretch rounded-md bg-white font-semibold text-indigo-600 shadow-xs">
                      <DateTabArrow label={day ? '前一天' : '上一周'} onClick={() => setDate(value => addDays(value, -step))} />
                      <GridAction type="button" aria-pressed="true" title={date === current ? range : resetLabel}
                        aria-label={date === current ? label : `${label}，${resetLabel}`}
                        onClick={() => setDate(current)} className="whitespace-nowrap px-2 py-1.5">
                        {label}
                      </GridAction>
                      <DateTabArrow next label={day ? '后一天' : '下一周'} onClick={() => setDate(value => addDays(value, step))} />
                      <span className="sr-only" aria-live="polite">{range}</span>
                    </div>;
                  }
                  return <GridAction type="button" key={id} aria-pressed={active} onClick={() => changeView(id)}
                    className={`whitespace-nowrap rounded-md px-3 py-1.5 transition ${
                      active ? 'bg-white text-indigo-600 shadow-xs font-semibold' : 'text-slate-600 hover:text-slate-900'
                    }`}>
                    {label}
                  </GridAction>;
                })}
              </div>

              {/* 专注模式 vs 复盘模式 */}
              <div className="bg-slate-100 p-1 rounded-lg flex text-xs font-medium">
                <GridAction
                  aria-pressed={displayMode === 'focus'}
                  onClick={() => setDisplayMode('focus')}
                  className={`px-3 py-1.5 rounded-md transition ${
                    displayMode === 'focus' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  专注消除
                </GridAction>
                <GridAction
                  aria-pressed={displayMode === 'review'}
                  onClick={() => setDisplayMode('review')}
                  className={`px-3 py-1.5 rounded-md transition ${
                    displayMode === 'review' ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  复盘战绩
                </GridAction>
              </div>

              {!useCompactToolbar && scheduleButtons}

              {history.length > 0 && (
                <Button size="1" variant="ghost"
                  onClick={handleUndo}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 text-slate-700 hover:bg-slate-200"
                >
                  ↩ 撤销
                </Button>
              )}

              {useCompactToolbar ? <BoardToolbarMore>
                {spreadButton}
                {scheduleButtons}
                {addButton}
              </BoardToolbarMore> : addButton}
            </div>
          </div>
        </div>

        {(progressError || toastMsg) && (
          <div role={progressError ? 'alert' : 'status'} className="fixed bottom-5 right-5 z-[60] max-w-[calc(100vw-2.5rem)] bg-slate-900 text-white text-xs font-medium px-4 py-2.5 rounded-xl ">
            {progressError?.message || toastMsg}
          </div>
        )}

        {/* 主体视图 */}
        <div className={`mx-auto w-full min-w-0 flex-1 px-2 py-2.5 md:px-4 md:py-4 ${isWeek ? 'flex min-h-0 flex-col overflow-y-auto' : ''}`}>
          {dayView ? (
            <DayExecutionView
              selectedDate={selectedDate}
              todayStr={todayStr}
              homeworkTimeLabel={homeworkTimeLabel}
              remainingHomework={remainingHomework}
              capacity={capacity}
              dailyLoad={dailyLoad}
              tasks={academicTasks}
              habits={habits}
              displayMode={displayMode}
              onAtomicStep={handleAtomicStep}
              onPostponeCell={handlePostponeCell}
              onCellClick={handleCellClick}
              onCompleteDay={handleCompleteDay}
              onToggleDayStar={handleToggleDayStar}
              onToggleSkip={formal ? undefined : handleToggleSkip}
              onSkipDay={formal ? undefined : handleSkipDay}
            />
          ) : mobileWeek ? (
            <MobileWeekBoard dates={visibleDates} today={todayStr} selectedDate={selectedDate} onSelectDate={setSelectedDate} capacity={capacity}
              dailyLoad={dailyLoad} remainingHomework={remainingHomework} displayMode={displayMode}
              tasks={renderedTasks} habitTasks={orderedTasks.filter(isOptional)} renderTimeLabel={renderTimeLabel}
              onAtomicStep={handleAtomicStep} onPostpone={handlePostponeTask}
              onPostponeCell={handlePostponeCell} onCellClick={handleCellClick} onToggleStar={handleToggleStar}
              onToggleSkip={formal ? undefined : handleToggleSkip} />
          ) : (
            <MatrixBoardView
              key={isWeek ? weekStart : viewMode}
              freezeHeader={isWeek}
              emptyMessage={isWeek && !renderedTasks.length
                ? tasksInView.length ? '这一周暂无待完成作业' : '这一周暂无学科作业'
                : undefined}
              visibleDates={visibleDates}
              todayStr={todayStr}
              homeworkTimeLabel={homeworkTimeLabel}
              remainingHomework={remainingHomework}
              capacity={capacity}
              dailyLoad={dailyLoad}
              renderedTasks={renderedTasks}
              completedTasks={completedTasks}
              displayMode={displayMode}
              onAtomicStep={handleAtomicStep}
              onPostpone={handlePostponeTask}
              onPostponeCell={handlePostponeCell}
              onCellClick={handleCellClick}
              onToggleStar={handleToggleStar}
              onToggleSkip={formal ? undefined : handleToggleSkip}
              onSelectDate={(d) => {
                setSelectedDate(d);
                setViewMode('day');
              }}
            />
          )}

          {!dayView && !mobileWeek && habits.length > 0 && <HabitTags habits={habits} onComplete={handleCellClick} />}

          {(overloaded.length > 0 || pastDeadline) && (
            <aside role="status" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {overloaded.length > 0 && <p>超过自习容量的日期：{overloaded.map(({ date, percent }) =>
                `${date.slice(5)}（${formatWaterlinePercent(percent)}）`).join('、')}。</p>}
              {pastDeadline && <p>还有作业已过原截止日，请查看历史日期。</p>}
              <p>作业保留原截止日。如需延期，请先向老师申请，再手动修改作业的截止日。</p>
            </aside>
          )}

          {!formal && <div className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-400">
            <div>
              单击格子查看详情并确认完成，格内可标记重点或不做。点击 <span className="text-slate-600 font-medium">+1题 / +10m</span> 打卡，提前做时从截止日往前消除。
            </div>
            <div className="flex items-center gap-4">
              <Button size="1" variant="ghost" onClick={handleExportJSON} className="hover:text-indigo-600 underline">
                导出 JSON 备份
              </Button>
              <Button size="1" variant="ghost" onClick={handleResetDemo} className="hover:text-slate-600 underline">
                恢复初始示例数据
              </Button>
            </div>
          </div>}
        </div>

        <CompletionBursts bursts={bursts} onFinish={id => setBursts(current => current.filter(burst => burst.id !== id))} />

        {rebalancePlan && <RebalanceDialog plan={rebalancePlan} stale={rebalanceStale} saving={applyingRebalance}
          onClose={() => setRebalancePlan(null)} onConfirm={confirmRebalance} />}

        {isModalOpen && (
          <AddTaskModal
            todayStr={todayStr}
            onClose={() => setIsModalOpen(false)}
            onAdd={async newTask => {
              const result = await applyWeighted({ kind: 'new', taskId: newTask.id }, newTask);
              if (!result) return;
              setIsModalOpen(false);
              const added = result.tasks.find(task => task.id === newTask.id);
              if (added) showToast(`已生成「${newTask.title}」，共 ${added.cells.length} 个计划块`);
            }}
          />
        )}
      </div>
    </BoardDetailsContext.Provider>
  );
}
