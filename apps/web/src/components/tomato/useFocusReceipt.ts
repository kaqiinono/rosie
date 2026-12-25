'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { refreshSessionStore, useAuth } from '@rosie/core'
import { spiritRequest } from '@/lib/spirit-pets/request'
import type { TomatoState } from './timerTypes'

type Timer = TomatoState['timer']
type Receipt = { earned: boolean; cancelled?: boolean; wait?: number }
type Event = {
  round: string
  duration: number
  action: 'start' | 'pause' | 'resume' | 'finish' | 'cancel' | 'extend'
}

// Persist only the pending clock operations, never a client-calculated credit.
// The database measures elapsed time from start/resume and consumes a round once.
export function useFocusReceipt(preview: boolean) {
  const { user } = useAuth()
  const owner = preview ? undefined : user?.id
  const storageKey = 'spirit-focus:' + owner
  const events = useRef<Event[]>([])
  const sending = useRef(false)
  const [notice, setNotice] = useState('')
  const persist = useCallback(() => {
    try {
      if (events.current.length) localStorage.setItem(storageKey, JSON.stringify(events.current))
      else localStorage.removeItem(storageKey)
    } catch { /* A running timer can still use the memory queue. */ }
  }, [storageKey])

  const flush = useCallback(async () => {
    if (!owner || sending.current) return
    sending.current = true
    try {
      while (events.current.length) {
        const item = events.current[0]
        const result = await spiritRequest<Receipt>(owner, 'focus', item)
        if (result.wait) {
          if (result.wait > 30000) {
            setNotice('这轮缺少完整的在线计时记录，只保留专注统计。')
          } else {
            await new Promise(resolve => setTimeout(resolve, (result.wait ?? 0) + 100))
            continue
          }
        }
        events.current.shift()
        persist()
        if (item.action === 'finish' && result.earned) {
          setNotice('🍅 可用番茄 +1，墨墨自动获得成长经验！')
          void Promise.allSettled(['time_tree', 'spirit_pets'].map(k => refreshSessionStore(k, owner)))
        } else if (result.cancelled) setNotice('此轮已取消，未增加可用番茄。')
        else if (item.action === 'start') setNotice('')
      }
    } catch {
      setNotice('番茄记录待同步，请联网后重试。')
    } finally {
      sending.current = false
    }
  }, [owner, persist])

  useEffect(() => {
    if (!owner) return
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
      if (Array.isArray(saved) && !events.current.length) {
        events.current = saved.filter(item => item && typeof item.round === 'string'
          && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(item.round)
          && ['start','resume','pause','extend','cancel','finish'].includes(item.action)
          && Number.isInteger(item.duration) && item.duration >= 60000 && item.duration <= 5700000)
      }
    } catch { /* Ignore corrupt local storage. */ }
    void flush()
    const retry = () => { void flush() }
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [owner, storageKey, flush])

  const transition = useCallback((prev: Timer, next: Timer, finished: boolean) => {
    if (!owner) return
    const send = (round: string, duration: number, action: Event['action']) => {
      events.current.push({ round, duration: Math.round(duration), action })
      persist()
      void flush()
    }
    if (prev.focusRound && (finished || next.status === 'idle' || next.mode !== 'focus' ||
        prev.focusRound !== next.focusRound)) {
      send(prev.focusRound, prev.totalMs, finished ? 'finish' : 'cancel')
      delete next.focusRound
      if (finished) setNotice('正在确认本轮番茄…')
    }
    if (next.mode !== 'focus' || next.status === 'idle') return
    if (!next.focusRound && next.status === 'running' && prev.status === 'idle' &&
        next.totalMs >= 60000 && next.totalMs <= 5700000) {
      next.focusRound = crypto.randomUUID()
      send(next.focusRound, next.totalMs, 'start')
    } else if (next.focusRound) {
      if (next.totalMs > prev.totalMs) send(next.focusRound, next.totalMs, 'extend')
      if (prev.status !== next.status) send(next.focusRound, next.totalMs, next.status === 'paused' ? 'pause' : 'resume')
    }
  }, [owner, persist, flush])
  return { transition, notice, flush }
}
