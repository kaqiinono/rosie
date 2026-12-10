import { supabase } from '@rosie/core'
import type { ChineseBookSlug } from '../utils/chinese-books'
import type { SpecialKind } from './bank'
import type { SpecialAttempt, SpecialCell } from './types'

export const specialKindLabels: Record<SpecialKind, string> = {
  pinyin: '看拼音写字',
  character: '会写字书写',
  word: '会写词书写',
  accumulation: '日积月累挖空',
  poem: '古诗词挖空',
}

export type SpecialOverview = { pendingCount: number; recent: SpecialAttempt[] }
type StartResult = { attempt: SpecialAttempt | null; empty?: boolean; exhausted?: boolean }
export type ParentDecision = { index: number; correct: boolean }

async function request<T>(owner: string, query: string, body?: object, signal?: AbortSignal): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session || data.session.user.id !== owner) throw new Error('请重新登录后再试。')
  const response = await fetch('/api/chinese/special' + query, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + data.session.access_token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
    signal,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new Error(result?.message || result?.error || '暂时无法读取练习，请重试。')
  }
  return result
}

export function loadOverview(owner: string, book: ChineseBookSlug, signal: AbortSignal) {
  return request<SpecialOverview>(owner, '?book=' + book, undefined, signal)
}

export function startPractice(owner: string, book: ChineseBookSlug, kind: SpecialKind, units: number[], requestId: string, restart: boolean) {
  return request<StartResult>(owner, '', { action: 'start', book, kind, units, requestId, restart })
}

export function readAttempt(owner: string, id: string) {
  return request<{ attempt: SpecialAttempt }>(owner, '?id=' + encodeURIComponent(id))
}

export type SpecialNextRequest = {
  book: ChineseBookSlug
  kind: SpecialKind
  units: number[]
  requestId: string
  restart: boolean
}

export function submitPractice(owner: string, id: string, cells: SpecialCell[], next?: SpecialNextRequest) {
  return request<{ attempt: SpecialAttempt; next?: StartResult; nextError?: boolean }>(
    owner,
    '',
    { action: 'submit', id, cells, ...(next ? { next } : {}) },
  )
}

export function readReviews(owner: string, book: ChineseBookSlug, pin: string, offset: number) {
  return request<{ attempts: SpecialAttempt[]; hasMore: boolean }>(owner, '', { action: 'reviews', book, pin, offset })
}

export function saveReview(owner: string, id: string, pin: string, decisions: ParentDecision[]) {
  return request<{ attempt: SpecialAttempt }>(owner, '', { action: 'grade', id, pin, decisions })
}
