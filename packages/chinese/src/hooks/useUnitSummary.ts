'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@rosie/core'
import type { ReviewRecord, SummaryResponse, SummaryRow } from '../utils/unit-summary-types'
import { useChineseContext } from '../context/ChineseContext'
import { chineseCharDataStore, updateReviewHolds } from './useChineseCharData'

async function request<T>(owner: string, url: string, body?: object, signal?: AbortSignal): Promise<T> {
  const { data } = await supabase.auth.getSession()
  if (!data.session || data.session.user.id !== owner) throw new Error('请重新登录后再试。')
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', cache: 'no-store', signal,
    headers: { Authorization: 'Bearer ' + data.session.access_token, 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  })
  const value = await response.json().catch(() => null)
  if (!response.ok || !value) throw new Error(value?.error || '单元总结暂时无法访问。')
  return value
}

const message = (e: unknown) => e instanceof Error ? e.message : '暂时无法访问，请稍后再试。'

export function useUnitSummary(unit: number) {
  const { bookSlug, user } = useChineseContext()
  const owner = user?.id
  const url = '/api/chinese/unit-summary?book=' + bookSlug + '&unit=' + unit
  const [data, setData] = useState<SummaryResponse>()
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function close() {
    setData(undefined)
    setError('')
    setReload(n => n + 1)
  }

  useEffect(() => {
    if (!owner) return
    const controller = new AbortController()
    request<SummaryResponse>(owner, url, undefined, controller.signal).then(result => {
      if (!controller.signal.aborted) setData(result)
    }).catch(e => {
      if (!controller.signal.aborted) setError(message(e))
    })
    return () => controller.abort()
  }, [owner, reload, url])

  useEffect(() => {
    if (!data?.ticket) return
    const timer = window.setTimeout(close, Math.max(0, Number(data.ticket.split('.')[0]) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [data?.ticket])

  async function open(pin: string) {
    if (!owner || busy) return
    setBusy(true)
    setError('')
    try {
      setData(await request<SummaryResponse>(owner, url, { action: 'open', pin }))
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }

  async function save(item: SummaryRow, decision: ReviewRecord['decision'], note: string) {
    if (!owner || !data?.ticket || busy) return false
    setBusy(true)
    setError('')
    try {
      const { review } = await request<{ review: ReviewRecord }>(owner, url, {
        action: 'save', ticket: data.ticket, key: item.key, hash: item.hash,
        version: item.review?.version ?? null, decision, note,
      })
      setData(prev => prev && prev.ticket === data.ticket
        ? { ...prev, items: prev.items.map(row => row.key === item.key ? { ...row, review } : row) }
        : prev)
      const holds = chineseCharDataStore.getSnapshot(owner).data.holds
      const next = new Set(holds[bookSlug])
      if (decision === 'revise') next.add(item.key)
      else next.delete(item.key)
      updateReviewHolds(owner, { ...holds, [bookSlug]: [...next] })
      return true
    } catch (e) {
      setError(message(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  return { data, busy, error, close, open, save }
}
