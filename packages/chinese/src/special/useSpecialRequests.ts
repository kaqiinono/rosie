'use client'

import { useCallback, useEffect, useRef } from 'react'
import { notifyPlanCompletion, todayStr } from '@rosie/core'
import { previewPractice, startPractice, submitPractice } from './client'
import { chineseSpecialPlanProgressStore } from './plans'
import type { SpecialScope } from './selection'
import type { SpecialAttempt, SpecialCell, SpecialNextPreview, SpecialStartResult } from './types'

type Reservation = { scope: string; id: string; afterId?: string; ready?: SpecialStartResult }

/** Keep the same reservation through a retry, including when a submission already reserved the next question. */
export function useSpecialRequests(owner: string, scope: SpecialScope, attempt: SpecialAttempt | null) {
  const pending = useRef<Reservation | null>(null)
  const preview = useRef<{ afterId: string; value: SpecialNextPreview } | null>(null)
  const writingId = attempt?.cells === null && !attempt.upcoming ? attempt.id : null
  useEffect(() => {
    preview.current = null
    if (!writingId) return
    const controller = new AbortController()
    void previewPractice(owner, writingId, controller.signal).then(value => {
      if (!controller.signal.aborted) preview.current = { afterId: writingId, value }
    }).catch(() => { /* Submission can select the next question without a preview. */ })
    return () => controller.abort()
  }, [owner, writingId])

  const clearReservation = useCallback(() => { pending.current = null }, [])
  const requestFor = useCallback((restart: boolean) => {
    const key = JSON.stringify([scope.book, scope.units, scope.kinds, scope.order, scope.lessonKeys,
      scope.skipPracticed !== false, scope.recitation, restart])
    if (pending.current?.scope !== key) pending.current = { scope: key, id: crypto.randomUUID() }
    return pending.current
  }, [scope])

  const reserve = useCallback(async (restart = false, resumePending = false) => {
    const request = requestFor(restart)
    const afterId = !restart && scope.skipPracticed === false && attempt?.cells ? attempt.id : undefined
    const next = request.ready ?? await startPractice(owner, scope, request.id, restart, resumePending, afterId)
    if (restart || (scope.skipPracticed === false && !resumePending && !afterId && !scope.recitation)) {
      chineseSpecialPlanProgressStore.invalidate(owner)
    }
    clearReservation()
    return next
  }, [scope, owner, attempt, requestFor, clearReservation])

  async function save(current: SpecialAttempt, prepareCells: () => Promise<SpecialCell[]>) {
    const request = requestFor(false)
    request.afterId = current.id
    const cells = await prepareCells()
    const prepared = current.upcoming?.[0] ?? (preview.current?.afterId === current.id ? preview.current.value : undefined)
    const saved = await submitPractice(owner, current.id, cells, request.id, prepared,
      current.question.choice ? AbortSignal.timeout?.(15_000) : undefined)
    chineseSpecialPlanProgressStore.invalidate(owner)
    const progress = saved.attempt.progress
    if (progress && progress.total > 0 && progress.completed >= progress.total) {
      notifyPlanCompletion(owner, 'chinese', todayStr())
    }
    if (!current.question.choice || !saved.nextError) request.id = saved.nextRequestId ?? request.id
    request.ready = saved.confirmed && prepared?.question ? { attempt: {
      ...saved.attempt, ...saved.confirmed, question: prepared.question, cells: null,
    } } : saved.next
    // Keep the original question reference so PracticeBoard preserves its ink and comparison state.
    return { attempt: { ...saved.attempt, question: current.question }, next: request.ready }
  }

  return { reserve, save, clearReservation, reservedAfter: (id: string) => pending.current?.afterId === id }
}
