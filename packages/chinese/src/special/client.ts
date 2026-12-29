import { capturePracticeGain } from '@rosie/rewards/practice-gains'
import type { WritingDraft } from './writingDraft'
import { supabase } from '@rosie/core'
import { refreshChineseRewards } from '../utils/chineseRewards'
import type { ChineseBookSlug } from '../utils/chinese-books'
import type { SpecialScope, WorkbookRange } from './selection'
import type { WritingBook, GradedCell, SpecialAttempt, SpecialCell, SpecialStartResult, SpecialNextPreview, SpecialSubmitResult } from './types'

export { specialKindLabels } from './types'

export type SpecialOverview = { pendingCount: number; recent: SpecialAttempt[] }
export type ParentDecision = { index: number; correct: boolean; previous?: GradedCell['outcome'] }

async function request<T>(owner: string, query: string, body?: object, signal?: AbortSignal): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session || data.session.user.id !== owner) throw new Error('请重新登录后再试。')
  const action = body && 'action' in body ? String(body.action) : ''
  const receipt = ['submit', 'favorite-submit', 'refine-ink', 'grade'].includes(action)
    ? capturePracticeGain(owner,'chinese',action === 'grade' ? 'parent' : 'special') : undefined
  const payload = body ? JSON.stringify(body) : undefined
  const response = await fetch('/api/chinese/special' + query, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Bearer ' + data.session.access_token,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: payload,
    keepalive: !!body && 'action' in body && body.action === 'draft' && !!payload && payload.length < 60_000,
    cache: 'no-store',
    signal,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new Error(result?.message || result?.error || '暂时无法读取练习，请重试。')
  }
  if (receipt) {
    const id = result.attempt?.id ?? (body && 'id' in body ? body.id : undefined)
    if (id && !result.attempt?.pending) receipt('special:'+id)
    refreshChineseRewards(owner)
  }
  return result
}

export function openFavorite(owner: string, source: string, signal: AbortSignal) {
  return request<{ questions: SpecialAttempt['question'][] }>(owner, '', { action:'favorite-open', source }, signal)
}

export function submitFavorite(owner: string, source: string, pass: string, key: string, cells: SpecialCell[]) {
  return request<{ attempt: SpecialAttempt }>(owner, '', { action:'favorite-submit', source, pass, key, cells })
}

export function loadOverview(owner: string, book: ChineseBookSlug, signal: AbortSignal) {
  return request<SpecialOverview>(owner, '?book=' + book, undefined, signal)
}

export type FormalMistake = Pick<SpecialAttempt, 'id' | 'question'> & { indices: number[] }
export function loadFormalHistory(owner: string, signal: AbortSignal, range?: WorkbookRange) {
  const query = new URLSearchParams({ formalHistory: '1' })
  if (range) {
    query.set('books', '1')
    query.set('units', range.units.join(','))
    if (range.lessonKeys) query.set('lessonKeys', range.lessonKeys.join(','))
  }
  return request<{ pendingCount: number; books?: WritingBook[]; sharedIds?: string[]; resumeId?: string; completed: number; mistakes: FormalMistake[]; missed: FormalMistake[] }>(
    owner, '?' + query, undefined, signal,
  )
}

export function loadSpecialPlanProgress(owner: string) {
  return request<Record<string, { completed: number; total: number; lastSubmittedAt?: string | null }>>(owner, '?planProgress=1')
}

export function startPractice(owner: string, scope: SpecialScope, requestId: string, restart: boolean, resumePending = false, afterId?: string) {
  return request<SpecialStartResult>(owner, '', { action: 'start', ...scope, requestId, restart, resumePending, afterId })
}

export function readAttempt(owner: string, id: string) {
  return request<{ attempt: SpecialAttempt }>(owner, '?id=' + encodeURIComponent(id))
}

export function previewPractice(owner: string, currentId: string, signal: AbortSignal) {
  return request<SpecialNextPreview>(owner, '?previewAfter=' + encodeURIComponent(currentId), undefined, signal)
}

export function syncWritingDraft(owner: string, id: string, base: string | null, draft: WritingDraft, previous?: string) {
  return request<{ status: 'saved' | 'closed' | 'conflict' }>(owner, '',
    { action: 'draft', id, base, draft, previous }, AbortSignal.timeout?.(12_000))
}

export function submitPractice(owner: string, id: string, cells: SpecialCell[], nextRequestId: string, preview?: SpecialNextPreview, signal?: AbortSignal) {
  return request<SpecialSubmitResult>(owner, '', {
    action: 'submit', id, cells, next: { requestId: nextRequestId, previewMode: true,
      ...(preview && { key: preview.question?.key ?? null, stamp: preview.stamp }) },
  }, signal)
}

export function readReviews(owner: string, book: ChineseBookSlug, pin: string, offset: number, history = false) {
  return request<{ attempts: SpecialAttempt[]; hasMore: boolean }>(owner, '', { action: 'reviews', book, pin, offset, history })
}

export function saveReview(owner: string, id: string, pin: string, decisions: ParentDecision[]) {
  return request<{ attempt: SpecialAttempt }>(owner, '', { action: 'grade', id, pin, decisions })
}

export function refineSubmission(owner: string, id: string, batch: string, readings: unknown[],
  indices: number[], image?: string) {
  return request<{ cells: GradedCell[] }>(owner, '', {
    action: 'refine-ink', id, batch, readings, indices, image,
  }, AbortSignal.timeout?.(27_000))
}

export function sendReviewInk(owner: string, source: string, id: string, cells: SpecialCell[]) {
  return request<{ id: string }>(owner, '', { action: 'review-ink', id, source, cells }, AbortSignal.timeout(20_000))
}
