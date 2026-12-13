import { useEffect, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import type { WritingContent } from '../types'
import type { CourseJournal } from '../course/types'
import type { CoachFeedback, CoachRecord } from './types'

const empty: CoachRecord = { hints: 0, reviews: 0 }
type UpdateCoach = (change: (record: CoachRecord) => CoachRecord) => void

export function changeResponse(
  journal: CourseJournal, position: number, separate: boolean, value: string,
): Partial<WritingContent> {
  const previous = journal.coach?.[position]
  const next = separate ? { ...journal, response: value } : journal
  if (previous?.feedback && !previous.changed) {
    const coach = { ...journal.coach, [position]: { ...previous, changed: true } }
    return { journal: { ...next, coach }, ...(separate ? {} : { body: value }) }
  }
  return separate ? { journal: next } : { body: value }
}

export function useCoach(
  owner: string, task: string, position: number, text: string, busy: boolean,
  saved: CoachRecord | undefined, update: UpdateCoach,
) {
  const record = saved ?? empty
  const controller = useRef<AbortController | null>(null)
  const [pending, setPending] = useState(false)
  const [failure, setFailure] = useState<string>()
  const [level, setLevel] = useState(0)
  useEffect(() => () => { controller.current?.abort() }, [owner, task, position, text, busy])

  function hint(next: number) {
    setLevel(next)
    if (!next) setFailure(undefined)
    if (next > record.hints) update(old => ({ ...old, hints: Math.max(old.hints, next) }))
  }

  async function review() {
    if (controller.current || busy || !text.trim() || (record.feedback && !record.changed)) return
    setFailure(undefined)
    setPending(true)
    setLevel(0)
    const request = new AbortController()
    controller.current = request
    const timer = window.setTimeout(() => request.abort('timeout'), 22_000)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session || session.user.id !== owner) throw new Error('session')
      const response = await fetch('/api/ai/writing-coach', {
        method: 'POST',
        cache: 'no-store',
        signal: request.signal,
        headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ task, position, text }),
      })
      if (response.status === 429) throw new Error('limit')
      if (!response.ok) throw new Error('offline')
      const { feedback } = await response.json() as { feedback?: CoachFeedback }
      if (!feedback || !text.includes(feedback.quote)) throw new Error('offline')
      if (!request.signal.aborted) {
        update(old => ({ ...old, feedback, reviews: old.reviews + 1, changed: false }))
      }
    } catch (error) {
      if (!request.signal.aborted || request.signal.reason === 'timeout') {
        setFailure(error instanceof Error && error.message === 'limit'
          ? 'AI 现在没有可用次数，先用本课提示。'
          : 'AI 暂时没有回复，先用本课提示。')
        hint(1)
      }
    } finally {
      window.clearTimeout(timer)
      if (controller.current === request) {
        controller.current = null
        setPending(false)
      }
    }
  }

  return { record, pending, failure, review, level, hint }
}
