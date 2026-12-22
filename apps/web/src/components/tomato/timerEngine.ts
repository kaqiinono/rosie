import { BADGES } from './catalog'
import { clock } from '@/lib/time-tree/types'
import { FOCUS_HISTORY_LIMIT } from '@/lib/time-tree/focusHistory'
import { getBadgeMetrics, getModeDurationMs, loadTimerState, todayKey, uid } from './timerState'
import type { TomatoState } from './timerTypes'

export type Mode = TomatoState['timer']['mode']
export type Completion = { focus: boolean; minutes: number; title: string; stars: number; badges: string[] }

export function badgeProgress(state: TomatoState) {
  const metrics = getBadgeMetrics(state)
  return BADGES.map(badge => ({
    ...badge, description: badge.desc,
    progress: Math.min(badge.target, metrics[badge.metric as keyof typeof metrics]),
  }))
}

// Only mutate fresh drafts, never the snapshot currently rendered or queued for saving.
export function unlockBadges(draft: TomatoState) {
  const unlocked = badgeProgress(draft).filter(b => b.progress >= b.target && !draft.unlockedBadges.includes(b.id))
  draft.unlockedBadges.push(...unlocked.map(b => b.id))
  return unlocked
}

export function resetClock(draft: TomatoState, mode = draft.timer.mode) {
  const duration = getModeDurationMs(draft.settings, mode)
  Object.assign(draft.timer, { mode, status: 'idle', totalMs: duration, remainingMs: duration, endTimestamp: null })
}

export function advanceClock(draft: TomatoState) {
  const { timer, settings } = draft
  if (timer.mode !== 'focus') return resetClock(draft, 'focus')
  const long = timer.roundIndex >= settings.longBreakInterval
  timer.roundIndex = long ? 1 : timer.roundIndex + 1
  resetClock(draft, long ? 'longBreak' : 'shortBreak')
}

export function initialTimer(input: unknown, preview: boolean) {
  const draft = loadTimerState(input, preview) as TomatoState
  if (!draft.timer.activeTaskId) draft.timer.activeTaskId = draft.tasks.find(t => !t.completed)?.id ?? null
  unlockBadges(draft)
  if (draft.timer.status === 'idle' && draft.timer.remainingMs === 0) advanceClock(draft)
  return draft
}

export function finishClock(draft: TomatoState, preview: boolean, now: Date): Completion {
  const { timer, dailyStats, history } = draft
  const focus = timer.mode === 'focus'
  const minutes = Math.max(1, Math.round(timer.totalMs / 60000))
  const active = draft.tasks.find(task => task.id === timer.activeTaskId)
  const title = active?.title ?? '自由专注'
  const result: Completion = { focus, minutes, title, stars: 0, badges: [] }
  timer.status = 'idle'
  timer.remainingMs = 0
  timer.endTimestamp = null
  if (preview) advanceClock(draft)
  if (preview || !focus) return result

  const dateKey = todayKey(now)
  const time = clock(now.toISOString()).slice(0, 5)
  result.stars = 5
  draft.stars += result.stars
  const day = dailyStats[dateKey] ??= { tomatoes: 0, minutes: 0 }
  day.tomatoes++
  day.minutes += minutes
  history.unshift({
    id: uid('hist'), mode: 'focus', minutes, taskTitle: title, starsEarned: result.stars,
    dateKey, timeLabel: dateKey.slice(5) + ' ' + time,
  })
  if (history.length > FOCUS_HISTORY_LIMIT) history.length = FOCUS_HISTORY_LIMIT
  if (active && !active.completed) active.doneTomatoes++
  result.badges = unlockBadges(draft).map(b => b.icon + ' ' + b.name)
  return result
}
