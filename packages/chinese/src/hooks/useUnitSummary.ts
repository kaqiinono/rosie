'use client'

import { useEffect, useState } from 'react'
import { supabase } from '@rosie/core'
import { useChineseContext } from '../context/ChineseContext'
import { getChineseBook } from '../utils/chinese-books'
import { reviewKey } from '../utils/unit-review'
import type { BookReviewRow, ReviewRecord, SummaryResponse } from '../utils/unit-summary-types'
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
  const url = '/api/chinese/unit-summary?book=' + bookSlug
  const [data, setData] = useState<SummaryResponse>()
  const [reviewing, setReviewing] = useState(false)
  const [rows, setRows] = useState<BookReviewRow[]>()
  const [reload, setReload] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  function load(review: boolean) {
    setData(undefined)
    setRows(undefined)
    setError('')
    setReviewing(review)
    setReload(n => n + 1)
  }

  useEffect(() => {
    if (!owner) return
    const controller = new AbortController()
    const { signal } = controller
    async function read(userId: string) {
      if (!reviewing) {
        const result = await request<SummaryResponse>(userId, url + '&unit=' + unit, undefined, signal)
        if (!signal.aborted) setData(result)
        return
      }
      // 每次只传一单元，全部取齐后再允许全选，避免漏审加载失败的单元。
      const units = getChineseBook(bookSlug)?.units
      if (!units?.length) throw new Error('暂时无法读取本册单元。')
      const parts = await Promise.all(units.map(async ({ unit: unitNumber }) => {
        const result = await request<SummaryResponse>(userId, url + '&unit=' + unitNumber, { action: 'open' }, signal)
        return result.items.map(row => ({ ...row, unit: unitNumber }))
      }))
      if (!signal.aborted) setRows(parts.flat())
    }
    read(owner).catch(e => {
      if (!signal.aborted) setError(message(e))
      controller.abort()
    })
    return () => controller.abort()
  }, [owner, reload, reviewing, bookSlug, url, unit])

  async function save(selected: BookReviewRow[], decision: ReviewRecord['decision'], note = '') {
    if (!owner || !rows || !selected.length || busy) return false
    setBusy(true)
    setError('')
    try {
      const items = selected.map(({ unit, key, hash, review }) => ({ unit, key, hash, version: review?.version ?? null }))
      const { review } = await request<{ review: ReviewRecord }>(owner, url, { action: 'save', items, decision, note })
      const keys = new Set(selected.map(reviewKey))
      setRows(rows.map(row => {
        if (!keys.has(reviewKey(row))) return row
        const previousNote = decision === 'archived' && !review.note && row.review?.note
        return { ...row, review: previousNote ? { ...review, note: previousNote } : review }
      }))
      const holds = chineseCharDataStore.getSnapshot(owner).data.holds
      const next = new Set(holds[bookSlug])
      for (const { key } of selected) {
        if (decision === 'revise') next.add(key)
        else next.delete(key)
        if (key.startsWith('text:')) {
          const archiveKey = 'dictation:' + key.slice(5)
          if (decision === 'archived') next.add(archiveKey)
          else next.delete(archiveKey)
        }
      }
      updateReviewHolds(owner, { ...holds, [bookSlug]: [...next] })
      return true
    } catch (e) {
      setError(message(e))
      return false
    } finally {
      setBusy(false)
    }
  }

  return { data, rows, reviewing, busy, error, clearError: () => setError(''), load, save }
}
