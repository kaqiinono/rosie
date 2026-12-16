'use client'

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import type { SpecialAttempt, SpecialCell } from './types'
import type { useSpecialRequests } from './useSpecialRequests'

type Job = {
  current: SpecialAttempt
  cell: SpecialCell
  shown?: SpecialAttempt
}

function sameChoice(shown: SpecialAttempt, reserved: SpecialAttempt) {
  const a = shown.question.choice
  const b = reserved.question.choice
  return shown.id === reserved.id && shown.question.key === reserved.question.key &&
    shown.question.answer === reserved.question.answer && a && b &&
    a.strokeNumber === b.strokeNumber && a.correct === b.correct &&
    a.options.length === b.options.length && a.options.every((value, i) => value === b.options[i])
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

/** Show predicted choices immediately, but submit each only after its parent confirms its exact snapshot. */
export function useChoiceQueue(
  requests: ReturnType<typeof useSpecialRequests>,
  setAttempt: Dispatch<SetStateAction<SpecialAttempt | null>>,
  enter: (attempt: SpecialAttempt) => void,
  onConflict: (message: string) => void,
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
        const result = await requests.save(job.current, async () => [job.cell])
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
        const { attempt: saved, next } = await commit(job)
        queue.current.shift()
        if (!job.shown) {
          setAttempt(saved)
          if (saved.cells?.[0]?.selection !== job.cell.selection) {
            onConflict('本题已在其他设备提交，已显示先前保存的答案。')
          }
          continue
        }
        const reserved = next?.attempt
        if (!reserved || !sameChoice(job.shown, reserved)) {
          // A different device may have taken a preview. Never grade the queued picks against its replacement.
          queue.current = []
          if (reserved) requests.clearReservation()
          enter(reserved ?? saved)
          onConflict('练习进度已更新，已回到服务器确认的题目。')
          break
        }
        requests.clearReservation()
        const pending = queue.current
        if (!pending.length) {
          setAttempt(reserved)
          continue
        }
        // Replenish the visible preview window as each earlier answer arrives.
        pending[0].current = reserved
        const upcoming = reserved.upcoming
        if (upcoming) {
          const offset = pending.filter(item => item.shown).length
          const predicted = upcoming[offset - 1]
          setAttempt(current => {
            if (!current) return current
            if (!offset) return current.id === reserved.id ? { ...current, upcoming } : current
            if (!predicted?.question || !sameChoice(current, { ...reserved, id: predicted.id, question: predicted.question })) return current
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
    queue.current.push({ current, cell })
    setAttempt({ ...current, progress: countAnswer(current), cells: [{
      ...cell, outcome: selection === current.question.choice.correct ? 'correct' : 'incorrect',
    }] })
    void drain()
  }

  const advance = useCallback((current: SpecialAttempt) => {
    const job = queue.current.at(-1)
    if (!job) return 'saved'
    const preview = current.upcoming?.[0]
    if (job.current.id !== current.id || job.shown || !preview?.question?.choice || failure) return 'waiting'
    job.shown = {
      ...current, id: preview.id, question: preview.question, cells: null, upcoming: current.upcoming?.slice(1),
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

  return { pick, advance, saving, failure, retry: drain, discard }
}
