'use client'

import { useEffect, useSyncExternalStore } from 'react'
import type { User } from '@supabase/supabase-js'
import { businessDayRange, todayStr } from './constant'
import { createUserSessionStore } from './sessionStore'

const listeners = new Set<() => void>()
let midnight: number | undefined

function scheduleMidnight() {
  window.clearTimeout(midnight)
  const end = Date.parse(businessDayRange(todayStr()).end)
  midnight = window.setTimeout(notify, Math.max(1, end - Date.now()))
}

function notify() {
  for (const refresh of listeners) refresh()
  scheduleMidnight()
}

function subscribe(refresh: () => void) {
  listeners.add(refresh)
  if (listeners.size === 1) {
    scheduleMidnight()
    window.addEventListener('focus', notify)
    window.addEventListener('pageshow', notify)
    document.addEventListener('visibilitychange', notify)
  }
  return () => {
    listeners.delete(refresh)
    if (listeners.size) return
    window.clearTimeout(midnight)
    window.removeEventListener('focus', notify)
    window.removeEventListener('pageshow', notify)
    document.removeEventListener('visibilitychange', notify)
  }
}

/** Re-render at Shanghai midnight, including tabs that were asleep at the boundary. */
export function useTodayStr(): string {
  return useSyncExternalStore(subscribe, todayStr, todayStr)
}

/** Keep the stable store key used by settlement and offline invalidations. */
export function createTodaySessionStore<T>(
  key: string, empty: T, fetch: (owner: string, day: string) => Promise<T>,
) {
  const requested = new Map<string, { day: string; ready: boolean }>()
  const store = createUserSessionStore(key, {
    empty,
    async fetch(owner) {
      const day = todayStr()
      const last = requested.get(owner)
      const request = { day, ready: last?.day === day && last.ready }
      requested.set(owner, request)
      const data = await fetch(owner, day)
      request.ready = true
      return data
    },
  })
  function ensureLoaded(owner: string) {
    const request = requested.get(owner)
    if (request && request.day !== todayStr()) store.invalidate(owner)
    return store.ensureLoaded(owner)
  }

  function useSessionData(user: User | null) {
    const day = useTodayStr()
    const state = store.useSessionData(user)
    const owner = user?.id
    const request = owner ? requested.get(owner) : undefined
    const outdated = !!request && request.day !== day
    useEffect(() => {
      if (!owner || !outdated || requested.get(owner)?.day === day) return
      // Cancel even a previous day's unfinished initial read.
      void ensureLoaded(owner).catch(() => undefined)
    }, [owner, day, outdated])
    if (outdated) return { data: empty, isLoading: true, error: null }
    // The underlying store keeps stale data on invalidate and on fetch failure.
    return request && !request.ready ? { ...state, data: empty } : state
  }
  return { ...store, ensureLoaded, useSessionData }
}
