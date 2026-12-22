'use client'

import { useEffect, useSyncExternalStore } from 'react'
import {
  PLAN_COMPLETION_EVENT, supabase, todayStr, useTodayStr,
  type PlanCompletionNotice, type TodayPlanSubjectKey,
} from '@rosie/core'
import type { RowReceipt } from './rowChanges'

const subjects = ['calc', 'english', 'math', 'chinese'] as const
type Subject = TodayPlanSubjectKey
type Completed = Partial<Record<Subject, string[]>>
type Receipt = { day: string; revision: number; completed: Completed; change?: RowReceipt }
type State = {
  day: string
  revision: number
  completed: Completed
  pending: Set<Subject>
  running?: readonly Subject[]
  timer?: number
  retries: number
  lastCheck: number
}

const empty: Completed = {}
const cache = new Map<string, State>()
const listeners = new Set<() => void>()
function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

export function useHomeworkCompletions(owner: string | undefined, day: string) {
  return useSyncExternalStore(subscribe, () => {
    const state = owner ? cache.get(owner) : undefined
    return state?.day === day ? state.completed : empty
  }, () => empty)
}

// Coalesce a burst of saves (including an offline flush). A save arriving during
// a request stays queued so an earlier database snapshot cannot swallow it.
export function requestPlanSync(owner: string, keys: readonly Subject[] = subjects, onEntry = false) {
  const day = todayStr()
  let state = cache.get(owner)
  if (state?.day !== day) {
    window.clearTimeout(state?.timer)
    state = { day, revision: -1, completed: empty, pending: new Set(), retries: 0, lastCheck: 0 }
    cache.set(owner, state)
  }
  if (onEntry && !state.pending.size && (state.running?.length === subjects.length || Date.now() - state.lastCheck < 15_000)) return
  for (const key of keys) state.pending.add(key)
  if (state.running) return
  window.clearTimeout(state.timer)
  state.retries = 0
  schedule(owner, state, 180)
}

function schedule(owner: string, state: State, delay: number) {
  state.timer = window.setTimeout(() => void reconcile(owner, state), delay)
}

async function reconcile(owner: string, state: State) {
  if (state.day !== todayStr() || !navigator.onLine || !state.pending.size) return
  const keys = [...state.pending]
  state.running = keys
  state.pending.clear()
  try {
    const { data } = await supabase.auth.getSession()
    if (data.session?.user.id !== owner) return
    const response = await fetch('/api/time-tree', {
      method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(15_000),
      headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'sync', protocol: 2, operationId: crypto.randomUUID(), day: state.day, planSubjects: keys,
      }),
    })
    if (!response.ok) throw new Error('plan_sync_failed')
    const receipt: Receipt = await response.json()
    if (cache.get(owner) !== state || receipt.day !== state.day || state.day !== todayStr()) return
    state.retries = 0
    if (receipt.revision < state.revision) return
    state.revision = receipt.revision
    if (keys.length === subjects.length) state.lastCheck = Date.now()
    const changed = keys.filter(key => {
      const previous = state.completed[key] ?? []
      const current = receipt.completed[key] ?? []
      return previous.length !== current.length || current.some((id, index) => id !== previous[index])
    })
    if (changed.length) {
      const next = { ...state.completed }
      for (const key of changed) next[key] = receipt.completed[key] ?? []
      state.completed = next
      for (const listener of listeners) listener()
    }
    if (receipt.change) {
      const { applyPlanReceipt } = await import('@/components/time-tree/useTimeTree')
      applyPlanReceipt(owner, receipt.change)
    }
  } catch {
    for (const key of keys) state.pending.add(key)
    state.retries++
  } finally {
    state.running = undefined
    if (cache.get(owner) === state && state.pending.size && state.retries <= 2)
      schedule(owner, state, state.retries ? state.retries * 3000 : 180)
  }
}

export function usePlanSync(owner: string | undefined, pathname: string) {
  const day = useTodayStr()
  const visible = pathname === '/' || pathname === '/today' || pathname === '/today/calendar' ||
    pathname === '/time-tree' || pathname === '/tasks/homework' || pathname === '/tomato'
  useEffect(() => {
    if (!owner) return
    function saved(event: Event) {
      const { detail } = event as CustomEvent<PlanCompletionNotice>
      if (detail?.userId === owner && detail.date === todayStr()) requestPlanSync(detail.userId, [detail.subject])
    }
    const resume = () => {
      const pending = cache.get(owner)?.pending
      if (visible) requestPlanSync(owner, subjects, true)
      else if (pending?.size) requestPlanSync(owner, [...pending], true)
    }
    window.addEventListener(PLAN_COMPLETION_EVENT, saved)
    window.addEventListener('online', resume)
    window.addEventListener('focus', resume)
    return () => {
      window.removeEventListener(PLAN_COMPLETION_EVENT, saved)
      window.removeEventListener('online', resume)
      window.removeEventListener('focus', resume)
    }
  }, [owner, visible])
  useEffect(() => {
    if (visible && owner) requestPlanSync(owner, subjects, true)
  }, [owner, day, visible, pathname])
}
