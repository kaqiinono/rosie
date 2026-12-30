'use client'

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { practiceOutcome, type SpecialAttempt, type SpecialCell, type GradedCell } from './types'
import { decideInk } from './inkPolicy'
import type { useSpecialRequests } from './useSpecialRequests'

type Job = {
  current: SpecialAttempt
  cells: SpecialCell[]
  shown?: SpecialAttempt
}

function sameQuestion(shown: SpecialAttempt, reserved: SpecialAttempt) {
  if (shown.id !== reserved.id || reserved.cells || reserved.draft) return false
  if (shown.question === reserved.question) return true
  // JSONB can reorder object keys, including those in nested hints.
  const snapshot = (question: SpecialAttempt['question']) => JSON.stringify(question, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) : value)
  return snapshot(shown.question) === snapshot(reserved.question)
}

function previewWriting(current: SpecialAttempt, cells: SpecialCell[]): GradedCell[] {
  const answer = Array.from(current.question.answer)
  return cells.map((cell, i) => {
    const outcome = cell.skipped ? 'skipped' : practiceOutcome(current.question, i, cell.writingAids, cell.guided)
    if (outcome) return { ...cell, outcome }
    if (!cell.evidence) return { ...cell, outcome: 'pending' }
    const { recognized, outcome: grade } = decideInk(answer[i], cell.strokes, cell.evidence)
    return { ...cell, recognized, outcome: grade }
  })
}

function countAnswer(current: SpecialAttempt) {
  const { progress, question } = current
  if (!progress) return
  const count = progress.byKind?.[question.kind]
  return {
    ...progress, completed: Math.min(progress.total, progress.completed + 1),
    byKind: count ? { ...progress.byKind, [question.kind]: {
      ...count, completed: Math.min(count.total, count.completed + 1),
    } } : progress.byKind,
  }
}

/** Show predicted questions immediately, but submit each only after its parent confirms its exact snapshot. */
export function useChoiceQueue(
  requests: ReturnType<typeof useSpecialRequests>,
  setAttempt: Dispatch<SetStateAction<SpecialAttempt | null>>,
  enter: (attempt: SpecialAttempt) => void,
  onConflict: (message: string) => void,
  onWritingSaved: (saved: SpecialAttempt, grading: Promise<GradedCell[] | undefined>) => void,
) {
  const queue = useRef<Job[]>([])
  const running = useRef(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')

  useEffect(() => {
    if (!saving) return
    function warn(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [saving])

  async function commit(job: Job) {
    for (let retry = 0; ; retry++) {
      try {
        const result = await requests.save(job.current, async () => job.cells)
        if (job.shown && !result.next) throw new Error('暂时无法确认下一题。')
        return result
      } catch (cause) {
        if (retry >= 2) throw cause
        await new Promise(resolve => setTimeout(resolve, 500 * 2 ** retry))
      }
    }
  }

  async function drain() {
    if (running.current) return
    running.current = true
    setSaving(true)
    setFailure('')
    try {
      while (queue.current.length) {
        const job = queue.current[0]
        const { attempt: saved, next, grading } = await commit(job)
        if (!job.current.question.choice) onWritingSaved(saved, grading)
        queue.current.shift()
        if (!job.shown) {
          setAttempt(saved)
          if (job.current.question.choice && saved.cells?.[0]?.selection !== job.cells[0].selection) {
            onConflict('本题已在其他设备提交，已显示先前保存的答案。')
          }
          continue
        }
        const reserved = next?.attempt
        if (!reserved || !sameQuestion(job.shown, reserved)) {
          // A different device may have taken a preview. Never grade the queued answers against its replacement.
          queue.current = []
          if (reserved) requests.clearReservation()
          enter(reserved ?? saved)
          onConflict('练习进度已更新，已回到服务器确认的题目。')
          break
        }
        requests.clearReservation()
        const pending = queue.current
        if (!pending.length) {
          setAttempt({ ...reserved, question: job.shown.question })
          continue
        }
        // Replenish the visible preview window as each earlier answer arrives.
        pending[0].current = { ...reserved, question: job.shown.question }
        const upcoming = reserved.upcoming
        if (upcoming) {
          const offset = pending.filter(item => item.shown).length
          const predicted = upcoming[offset - 1]
          setAttempt(current => {
            if (!current) return current
            if (!offset) return current.id === reserved.id ? { ...current, upcoming } : current
            if (!predicted?.question || !sameQuestion(current, { ...reserved, id: predicted.id, question: predicted.question })) return current
            return { ...current, upcoming: upcoming.slice(offset) }
          })
        }
      }
      setSaving(false)
    } catch (cause) {
      setFailure(cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : '答案暂时无法保存。')
    } finally {
      running.current = false
    }
  }

  function pick(current: SpecialAttempt, selection: string) {
    if (!current.question.choice || current.cells || failure || queue.current.some(job => job.current.id === current.id)) return
    const cell = { selection, strokes: [], recognized: null }
    queue.current.push({ current, cells: [cell] })
    setAttempt({ ...current, progress: countAnswer(current), cells: [{
      ...cell, outcome: selection === current.question.choice.correct ? 'correct' : 'incorrect',
    }] })
    void drain()
  }

  function write(current: SpecialAttempt, cells: SpecialCell[]) {
    if (current.cells || failure || queue.current.some(job => job.current.id === current.id)) return
    const graded = previewWriting(current, cells)
    queue.current.push({ current, cells })
    setAttempt({ ...current, progress: countAnswer(current), cells: graded })
    void drain()
    return graded
  }

  const advance = useCallback((current: SpecialAttempt) => {
    const job = queue.current.at(-1)
    if (!job) return 'saved'
    const preview = current.upcoming?.[0]
    if (job.current.id !== current.id || job.shown || !preview?.question || failure) return 'waiting'
    job.shown = {
      ...current, draft: undefined, id: preview.id, question: preview.question, cells: null, upcoming: current.upcoming?.slice(1),
    }
    enter(job.shown)
    return 'shown'
  }, [enter, failure])

  function discard() {
    if (running.current) return
    queue.current = []
    setSaving(false)
    setFailure('')
  }

  return { pick, write, advance, saving, failure, retry: drain, discard }
}
