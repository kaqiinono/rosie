import { useCallback, useEffect, useRef, useState } from 'react'
import { saveWork } from './works'
import type { WritingContent, WritingWork } from './types'

type SaveState = 'empty' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict'
type Submission = 'publish' | 'lesson' | 'copy'
export type ManuscriptPatch = Partial<WritingContent> |
  ((latest: WritingContent) => Partial<WritingContent> | undefined)

function conflictDraft({ content }: WritingWork): WritingWork {
  const { task, journal } = content
  const notes = journal
    ? [...content.notes, ...journal.entries, journal.response].filter(Boolean)
    : content.notes
  return {
    id: crypto.randomUUID(), revision: 0, finished: false,
    content: {
      ...content, journal: undefined, lessonDates: undefined, lessonHelp: undefined, notes,
      stage: journal?.response && !content.body.trim() ? 'plan' : 'draft',
      task: {
        ...task, mode: 'free', id: 'free', course: undefined, grade: undefined,
        assessment: undefined, lessonId: undefined, readingKey: undefined,
        title: task.title + '（副本）',
        plan: journal ? notes.map((_, i) => '原稿记录 ' + (i + 1)) : task.plan,
      },
    },
  }
}

// Mount once per work and owner. Only one request may advance the revision at a time.
// Changes typed during an in-flight save stay in the queue until their own response.
export function useManuscript(owner: string, initial: WritingWork) {
  const [work, setWork] = useState(initial)
  const [status, setStatus] = useState<SaveState>(initial.revision ? 'saved' : 'empty')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState<Submission>()
  const current = useRef(initial)
  const accepted = useRef(initial)
  const pending = useRef<Promise<boolean> | null>(null)
  const unconfirmedDraft = useRef<WritingWork | null>(null)
  const submission = useRef<WritingWork | null>(null)
  const conflict = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const locked = useRef(false)
  const discarded = useRef(false)

  const flush = useCallback(async function flush(manual = false): Promise<boolean> {
    window.clearTimeout(timer.current)
    if (discarded.current || conflict.current || (!manual && (locked.current || submission.current))) return false
    if (pending.current) return (await pending.current) && flush(manual)
    const target = submission.current ?? current.current
    if (target === accepted.current) return true
    setStatus('saving')

    async function save() {
      // A lost response may hide a successful write. Replay its exact JSON first:
      // the RPC returns the existing revision for identical content, even after publication.
      const prior = unconfirmedDraft.current
      for (const snapshot of prior && prior !== target ? [prior, target] : [target]) {
        const expected = snapshot.id === accepted.current.id ? accepted.current.revision : 0
        let revision: number
        try {
          revision = await saveWork(owner, { ...snapshot, revision: expected })
        } catch {
          if (snapshot !== submission.current) unconfirmedDraft.current = snapshot
          setStatus('error')
          return false
        }
        unconfirmedDraft.current = null
        if (revision < 0) {
          conflict.current = true
          setStatus('conflict')
          return false
        }
        accepted.current = { ...snapshot, revision }
      }
      if (current.current === target || submission.current === target) {
        current.current = accepted.current
        setWork(accepted.current)
        setStatus('saved')
      } else {
        setStatus('pending')
      }
      return true
    }
    pending.current = save().finally(() => { pending.current = null })
    return pending.current
  }, [owner])

  function update(change: ManuscriptPatch) {
    if (locked.current || submission.current || current.current.finished) return
    const patch = typeof change === 'function' ? change(current.current.content) : change
    if (!patch) return
    const next = { ...current.current, content: { ...current.current.content, ...patch } }
    current.current = next
    setWork(next)
    if (conflict.current) return
    setStatus('pending')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { void flush() }, 800)
  }

  function discard() {
    discarded.current = true
    window.clearTimeout(timer.current)
    current.current = accepted.current
  }

  async function commit(
    action: 'leave' | 'save' | 'retry' | Submission,
    patch?: Partial<WritingContent>,
  ) {
    if (locked.current || discarded.current || current.current.finished) return false
    if ((action === 'retry') !== Boolean(submission.current)) return false
    if ((action === 'copy') !== conflict.current) return false
    locked.current = true
    setBusy(true)
    try {
      if (action === 'copy') {
        submission.current = conflictDraft(current.current)
        conflict.current = false
      } else if (action === 'publish' || action === 'lesson') {
        const before = current.current
        const content = { ...before.content, ...patch }
        if (action === 'publish' && !content.body.trim()) return false
        // Keep the editor on the original day until the whole submission is acknowledged.
        submission.current = { ...before, content, finished: action === 'publish' }
      }
      const ok = await flush(true)
      if (ok || conflict.current) {
        submission.current = null
        setRetry(undefined)
      } else if (action === 'publish' || action === 'lesson' || action === 'copy') {
        setRetry(action)
      }
      return ok
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (discarded.current || (!submission.current && !conflict.current && current.current === accepted.current)) return
      event.preventDefault()
      event.returnValue = true
    }
    const saveHidden = () => {
      if (document.visibilityState === 'hidden') void flush()
    }
    window.addEventListener('beforeunload', protect)
    document.addEventListener('visibilitychange', saveHidden)
    return () => {
      window.removeEventListener('beforeunload', protect)
      document.removeEventListener('visibilitychange', saveHidden)
      if (!discarded.current) void flush()
    }
  }, [flush])

  return { work, status, busy, retry, update, commit, discard }
}
