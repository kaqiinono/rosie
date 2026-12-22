import { FOCUS_HISTORY_LIMIT, focusReceipt, newestFocusFirst, type FocusArchive, type FocusReceipt } from '@/lib/time-tree/focusHistory'
import type { WorkStep } from '@/lib/time-tree/types'
import { currentStreak } from './timerState'
import type { TomatoState } from './timerTypes'

export type FocusEntry = TomatoState['history'][number] | FocusReceipt

/** Read-only projection. Never persist homework into the timer's history, daily totals or rewards. */
export function focusStats(state: Pick<TomatoState, 'history' | 'dailyStats'>, today: string,
  steps: readonly WorkStep[], archive?: FocusArchive) {
  const entries = new Map<string, FocusEntry>()
  const days = new Set(archive?.dates)
  for (const [date, stats] of Object.entries(state.dailyStats)) {
    if (stats.tomatoes > 0) days.add(date)
  }
  for (const entry of state.history) {
    const id = 'custom:' + entry.id
    entries.set(id, { ...entry, id })
    days.add(entry.dateKey)
  }
  for (const entry of archive?.receipts ?? []) {
    entries.set(entry.id, entry)
    days.add(entry.dateKey)
  }
  // The live scene can also contain older steps from the same assignment.
  for (const step of steps) {
    if (step.subject === 'life' || step.skipped) continue
    const entry = focusReceipt({ ...step, elapsedMs: step.flowers?.elapsedMs })
    if (!entry) continue
    entries.set(entry.id, entry)
    days.add(entry.dateKey)
  }
  return {
    history: [...entries.values()].sort(newestFocusFirst).slice(0, FOCUS_HISTORY_LIMIT),
    streak: currentStreak(days, today),
  }
}
