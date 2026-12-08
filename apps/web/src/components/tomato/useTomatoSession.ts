'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import type { TomatoState } from './timerTypes'

type Session = { initialState: unknown }

const readFailure = '番茄计时记录读取失败，请刷新重试。'
const saveFailure = '记录保存失败。可在设置中导出备份，然后刷新页面。'

export function useTomatoSession(userId: string) {
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState('')
  const enqueue = useRef<((state: TomatoState) => void) | null>(null)
  const onSave = useCallback((state: TomatoState) => enqueue.current?.(state), [])

  useEffect(() => {
    let mounted = true
    let revision = 0
    let pending: TomatoState | null = null
    let writing = false
    const table = () => supabase.from('tomato_timer_sessions')

    async function load() {
      try {
        const { data, error } = await table().select('revision,state').eq('user_id', userId).maybeSingle()
        if (!mounted) return
        if (error) throw error
        revision = data?.revision ?? 0
        setSession({ initialState: data?.state ?? {} })
      } catch {
        if (mounted) setError(readFailure)
      }
    }

    async function save() {
      if (writing) return
      writing = true
      try {
        while (pending) {
          const state: TomatoState = pending
          pending = null
          const next = revision + 1
          try {
            const query = revision
              ? table().update({ revision: next, state }).eq('user_id', userId).eq('revision', revision)
              : table().insert({ user_id: userId, revision: next, state })
            const { error } = await query.select('revision').single()
            if (error) throw error
          } catch (error) {
            pending ??= state
            throw error
          }
          revision = next
          if (mounted) setError('')
        }
      } catch {
        if (mounted) setError(saveFailure)
      } finally {
        writing = false
      }
    }

    enqueue.current = state => {
      pending = state
      void save()
    }
    void load()

    return () => {
      mounted = false
      enqueue.current = null
    }
  }, [userId])

  return { session, error, onSave }
}
