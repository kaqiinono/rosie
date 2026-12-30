'use client'

import { useCallback, useEffect, useRef } from 'react'
import { notifyPlanCompletion, todayStr } from '@rosie/core'
import { inkImage } from '@rosie/ui/handwriting-ocr'
import { clearWritingDraft } from './writingSession'
import { decideInk } from './inkPolicy'
import { readInk } from './inkReader'
import { previewPractice, refineSubmission, startPractice, submitPractice } from './client'
import { chineseSpecialPlanProgressStore } from './plans'
import type { SpecialScope } from './selection'
import type { SpecialAttempt, SpecialCell, SpecialNextPreview, SpecialStartResult } from './types'

export const advanceKey = (owner: string) => 'rosie:chinese:special:auto-advance:' + owner

export function readAutoAdvance(owner: string) {
  try { return localStorage.getItem(advanceKey(owner)) !== 'off' }
  catch { return true }
}

export function canAdvanceWriting(cells: SpecialAttempt['cells']) {
  return !!cells?.some(cell => cell.outcome === 'correct') &&
    cells.every(cell => !cell.evidence?.local?.confirmed && (cell.outcome === 'correct' || cell.outcome === 'skipped'))
}

// Run only after the original ink has been saved. Failure or page exit leaves a
// reviewable attempt. No cloud upload for conflicting votes, hints or skipped cells.
export async function finishGrading(owner: string, saved: SpecialAttempt, submitted: SpecialCell[]) {
  const cells = saved.cells
  if (!cells) return
  const batch = submitted.find(cell => cell.evidence)?.evidence?.batch
  if (!batch) return
  const active = cells.map((cell, i) => cell.outcome === 'pending' && !cell.manual &&
    cell.evidence?.batch === batch && !cell.evidence.complete && submitted[i]?.evidence?.batch === batch)
  if (!active.some(Boolean)) return
  const jobs = cells.map((cell, i) => active[i] ? readInk(submitted[i].strokes) : null)
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    await Promise.race([
      Promise.all(jobs.map(job => job?.done)),
      new Promise<void>(resolve => { timer = setTimeout(resolve, 12_000) }),
    ])
  } finally { clearTimeout(timer) }
  const readings = cells.map((cell, i) => active[i] ? cell.evidence?.local ?? jobs[i]?.result ?? null : null)
  const expected = Array.from(saved.question.answer)
  const indices = cells.flatMap((cell, i) => active[i] &&
    decideInk(expected[i], cell.strokes, { batch, local: readings[i] }).needsVision ? [i] : [])
  let image: string | undefined
  if (indices.length && indices.length <= 12) {
    try { image = inkImage(indices.map(i => ({ strokes: cells[i].strokes }))) }
    catch { /* No canvas: keep the local decisions and send the rest to parent review. */ }
  }
  return (await refineSubmission(owner, saved.id, batch, readings, indices, image)).cells
}

type Reservation = { scope: string; id: string; afterId?: string; ready?: SpecialStartResult }

/** Keep the same reservation through a retry, including when a submission already reserved the next question. */
export function useSpecialRequests(owner: string, scope: SpecialScope, attempt: SpecialAttempt | null,
  onSaved?: (saved: SpecialAttempt) => void) {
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
      scope.skipPracticed !== false, scope.recitation, scope.workbook, restart])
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
      AbortSignal.timeout?.(current.question.choice ? 15_000 : 25_000))
    if (saved.attempt.cells) clearWritingDraft(owner, current.id)
    onSaved?.(saved.attempt)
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
    const grading = finishGrading(owner, saved.attempt, cells).catch(() => undefined)
    return { attempt: { ...saved.attempt, question: current.question }, next: request.ready, grading }
  }

  return { reserve, save, clearReservation, reservedAfter: (id: string) => pending.current?.afterId === id }
}
