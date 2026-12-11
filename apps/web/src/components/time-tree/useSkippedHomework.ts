'use client'

import { useEffect, useMemo, useState } from 'react'
import { supabase } from '@rosie/core'
import { dayOf, isRecentSkippedHomework, shift, skippedHomeworkWindowStart, type SkippedHomeworkStep } from '@/lib/time-tree/types'
import type { TreeController } from './useTimeTree'

export type { SkippedHomeworkStep } from '@/lib/time-tree/types'

export function useSkippedHomework(api: TreeController) {
  const owner = api.user?.id
  const { clockOffsetMs } = api
  const [today, setToday] = useState(() => dayOf(new Date(Date.now() + clockOffsetMs)))
  const [attempt, setAttempt] = useState(0)
  const key = [owner, today, api.revision, attempt].join('|')
  const [result, setResult] = useState<{
    owner: string; key: string; steps: SkippedHomeworkStep[]; error?: string
  }>()

  useEffect(() => {
    let timer: number
    const updateDay = () => {
      window.clearTimeout(timer)
      const now = Date.now() + clockOffsetMs
      const day = dayOf(new Date(now))
      setToday(day)
      const midnight = Date.parse(`${shift(day, 1)}T00:00:00+08:00`)
      timer = window.setTimeout(updateDay, Math.max(1, midnight - now))
    }
    updateDay()
    document.addEventListener('visibilitychange', updateDay)
    window.addEventListener('focus', updateDay)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', updateDay)
      window.removeEventListener('focus', updateDay)
    }
  }, [clockOffsetMs])

  useEffect(() => {
    if (!owner) return
    const controller = new AbortController()
    async function read() {
      const { data } = await supabase.auth.getSession()
      if (!data.session || data.session.user.id !== owner) throw new Error('请重新登录。')
      const response = await fetch('/api/time-tree?skipped=1', {
        cache: 'no-store', signal: controller.signal,
        headers: { Authorization: 'Bearer ' + data.session.access_token },
      })
      if (!response.ok) throw new Error('不做清单暂时无法读取。')
      const page: { steps: SkippedHomeworkStep[] } = await response.json()
      return page.steps
    }
    void read().then(steps => {
      if (!controller.signal.aborted) setResult({ owner, key, steps })
    }).catch(error => {
      if (!controller.signal.aborted) setResult(current => ({
        owner, key, steps: current?.owner === owner ? current.steps : [],
        error: error instanceof Error ? error.message : '不做清单暂时无法读取。',
      }))
    })
    return () => controller.abort()
  }, [owner, key])

  const steps = useMemo(() => {
    if (!owner) return []
    const from = skippedHomeworkWindowStart(today)
    const recent = (step: SkippedHomeworkStep) => isRecentSkippedHomework(step, today, from)
    if (result?.key === key && !result.error) return result.steps.filter(recent)
    // Reflect local skips and restores immediately while the historical listing refreshes.
    const byId = new Map((result?.owner === owner ? result.steps : []).map(step => [step.id, step]))
    for (const step of api.tree?.steps ?? []) {
      if (step.skipped) byId.set(step.id, step)
      else byId.delete(step.id)
    }
    return [...byId.values()].filter(recent)
  }, [owner, today, key, result, api.tree])

  return { steps, loading: !!owner && key !== result?.key,
    error: result?.key === key ? result.error ?? null : null, retry: () => setAttempt(n => n + 1) }
}
