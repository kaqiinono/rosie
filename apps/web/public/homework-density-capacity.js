(() => {
  const sampleCapacities = [
    { classPeriods: 0, netMinutes: 260 },
    { classPeriods: 4, netMinutes: 120 },
    { classPeriods: 2, netMinutes: 190 },
    { classPeriods: 5, netMinutes: 85 },
    { classPeriods: 2, netMinutes: 190 },
    { classPeriods: 3, netMinutes: 155 },
    { classPeriods: 0, netMinutes: 280 },
  ];

  function getDailyCapacity(date, capacities) {
    if (!Array.isArray(capacities)) return capacities?.[date] ?? null;
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return capacities[weekday] ?? null;
  }

  function isWeekend(date) {
    const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
    return weekday === 0 || weekday === 6;
  }

  function minutesPerUnit(task, cell) {
    return task.mode === 'duration' ? 1 : cell.minutesPerUnit ?? task.minutesPerUnit;
  }

  function getPlannedLoad(tasks) {
    const load = new Map();
    for (const task of tasks) {
      if (task.optional || task.subject === '习惯') continue;
      for (const cell of task.cells) {
        if (cell.skipped) continue;
        const pending = Math.max(0, cell.capacity - cell.completed);
        const minutes = minutesPerUnit(task, cell);
        if (!pending || !Number.isFinite(minutes) || minutes <= 0) continue;
        load.set(cell.date, (load.get(cell.date) ?? 0) + pending * minutes);
      }
    }
    return load;
  }

  function distributeUnits(total, candidates) {
    if (total <= 0) return [];
    const weightSum = candidates.reduce((sum, candidate) => sum + candidate.weight, 0);
    if (weightSum <= 0) return [];

    const shares = candidates.map(({ date, weight }, index) => {
      const exact = total * weight / weightSum;
      const units = Math.floor(exact);
      return { date, weight, units, remainder: exact - units, index };
    });
    const leftover = total - shares.reduce((sum, share) => sum + share.units, 0);
    const byRemainder = shares.filter(share => share.weight > 0).sort((a, b) =>
      b.remainder - a.remainder || b.weight - a.weight || a.index - b.index);
    for (let index = 0; index < leftover; index++) byRemainder[index].units++;

    return shares.filter(share => share.units > 0).map(({ date, units }) => ({ date, units }));
  }

  // Each source cell owns a contiguous range of units. Split IDs stay stable when a range is moved again.
  function pendingPiece(cell, date, capacity, offset, isStarred) {
    const sourceCellId = cell.sourceCellId ?? cell.id;
    const originalOffset = cell.sourceUnitOffset ?? 0;
    return {
      ...cell,
      id: offset === originalOffset ? cell.id : `${sourceCellId}~${offset}`,
      sourceCellId,
      sourceUnitOffset: offset,
      date,
      capacity,
      completed: 0,
      isStarred,
    };
  }

  function reallocate(cells, candidateDates, timetable, existingLoad, fallbackDate, allocate = distributeUnits) {
    const total = cells.reduce((sum, cell) => sum + (cell.skipped ? 0 : Math.max(0, cell.capacity - cell.completed)), 0);
    if (!total || !candidateDates.length) return cells;

    const shares = candidateDates.length === 1 && allocate === distributeUnits
      ? [{ date: candidateDates[0], units: total }]
      : allocate(total, candidateDates.map(date => ({
        date,
        weight: Math.max(0, getDailyCapacity(date, timetable).netMinutes - (existingLoad?.get(date) ?? 0)),
      })));
    if (!shares) return null;
    if (!shares.length) {
      const lastDate = candidateDates[candidateDates.length - 1];
      shares.push({ date: candidateDates.includes(fallbackDate) ? fallbackDate : lastDate, units: total });
    }

    const reallocated = [];
    let shareIndex = 0;
    for (const cell of cells) {
      let pending = cell.skipped ? 0 : cell.capacity - cell.completed;
      if (pending <= 0) {
        reallocated.push(cell);
        continue;
      }
      const formalDone = cell.boardUnits && new Set(cell.boardCompleted);
      const formalPending = formalDone && cell.boardUnits.filter(id => !formalDone.has(id));
      if (cell.completed > 0) {
        reallocated.push(formalDone ? {
          ...cell, capacity: cell.completed, boardUnits: cell.boardUnits.filter(id => formalDone.has(id)),
        } : { ...cell, capacity: cell.completed });
      }

      let offset = (cell.sourceUnitOffset ?? 0) + cell.completed;
      let isStarred = cell.isStarred;
      while (pending > 0) {
        const share = shares[shareIndex];
        const units = Math.min(pending, share.units);
        const piece = pendingPiece(cell, share.date, units, offset, isStarred);
        if (formalPending) {
          const from = formalPending.length - pending;
          piece.boardUnits = formalPending.slice(from, from + units);
          piece.boardCompleted = [];
          piece.boardUndoable = [];
        }
        reallocated.push(piece);
        pending -= units;
        share.units -= units;
        offset += units;
        isStarred = false;
        if (!share.units) shareIndex++;
      }
    }
    return reallocated;
  }

  function capacityShares(total, candidates, minutes, { deadline, preferWeekdays }) {
    let remaining = total;
    const shares = [];
    const tiers = preferWeekdays
      ? [candidates.filter(day => !isWeekend(day.date)), candidates.filter(day => isWeekend(day.date))]
      : [candidates];
    for (const days of tiers) {
      const weights = days.map(({ date, weight }) => ({
        date, weight: minutes > 0 ? Math.floor(weight / minutes + 1e-9) : weight,
      }));
      const available = weights.reduce((sum, day) => sum + day.weight, 0);
      const planned = minutes > 0 ? Math.min(remaining, available) : available > 0 ? remaining : 0;
      shares.push(...distributeUnits(planned, weights));
      remaining -= planned;
      if (!remaining) break;
    }
    if (remaining) {
      if (!deadline) return null;
      const due = shares.find(share => share.date === deadline);
      if (due) due.units += remaining;
      else shares.push({ date: deadline, units: remaining });
    }
    return shares.sort((a, b) => a.date.localeCompare(b.date));
  }

  function reallocateByCapacity(task, cells, dates, timetable, load, options = {}) {
    const groups = [];
    for (const cell of cells) {
      const estimate = minutesPerUnit(task, cell);
      const minutes = Number.isFinite(estimate) && estimate > 0 ? estimate : 0;
      const last = groups.at(-1);
      if (last?.minutes === minutes) last.cells.push(cell);
      else groups.push({ minutes, cells: [cell] });
    }
    const result = [];
    for (const group of groups) {
      const placed = reallocate(group.cells, dates, timetable, load, options.deadline,
        (total, candidates) => capacityShares(total, candidates, group.minutes, options));
      if (!placed) return null;
      for (const [date, minutes] of getPlannedLoad([{ ...task, cells: placed }])) {
        load.set(date, (load.get(date) ?? 0) + minutes);
      }
      result.push(...placed);
    }
    return result;
  }

  window.HomeworkDensityCapacity = { sampleCapacities, getDailyCapacity, getPlannedLoad, isWeekend, reallocate, reallocateByCapacity };
})();
