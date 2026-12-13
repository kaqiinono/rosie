import { useCallback, useEffect, useRef, useState } from 'react'
import { saveWork } from './works'
import type { WritingContent, WritingWork } from './types'

type SaveState = 'empty' | 'pending' | 'saving' | 'saved' | 'error' | 'conflict'

// Mount once per work and owner. Only one request may advance the revision at a time.
// Changes typed during an in-flight save stay in the queue until their own response.
export function useManuscript(owner: string, initial: WritingWork) {
  const [work, setWork] = useState(initial)
  const [status, setStatus] = useState<SaveState>(initial.revision ? 'saved' : 'empty')
  const [busy, setBusy] = useState(false)
  const current = useRef(initial)
  const accepted = useRef(initial)
  const pending = useRef<Promise<boolean> | null>(null)
  const conflict = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const locked = useRef(false)
  const discarded = useRef(false)

  const flush = useCallback(function flush(): Promise<boolean> {
    window.clearTimeout(timer.current)
    if (conflict.current) return Promise.resolve(false)
    if (pending.current) return pending.current.then(ok => ok ? flush() : false)
    const snapshot = current.current
    if (snapshot === accepted.current) return Promise.resolve(true)
    setStatus('saving')
    const request = saveWork(owner, { ...snapshot, revision: accepted.current.revision })
      .then(revision => {
        if (revision < 0) {
          conflict.current = true
          setStatus('conflict')
          return false
        }
        accepted.current = { ...snapshot, revision }
        if (current.current === snapshot) {
          current.current = accepted.current
          setStatus('saved')
        } else {
          setStatus('pending')
        }
        return true
      })
      .catch(() => {
        setStatus('error')
        return false
      })
      .finally(() => { pending.current = null })
    pending.current = request
    return request
  }, [owner])

  function update(patch: Partial<WritingContent>) {
    if (locked.current || current.current.finished) return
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
    action: 'leave' | 'publish' | 'copy' | 'save' | 'lesson',
    patch?: Partial<WritingContent>,
  ) {
    if (locked.current) return false
    locked.current = true
    setBusy(true)
    try {
      if (action === 'copy') {
        // An explicit choice after a revision conflict. Keep the remote original intact.
        const copy = { ...current.current, id: crypto.randomUUID(), revision: 0, finished: false }
        const { task, journal } = copy.content
        if (task.course && journal) {
          // A conflict copy belongs in the library. It must never compete with the
          // single shared progress record for this project.
          const notes = [...journal.entries, journal.response].filter(Boolean)
          copy.content = {
            ...copy.content, journal: undefined, lessonDates: undefined, notes, stage: 'draft',
            task: {
              ...task, mode: 'free', id: 'free', course: undefined, grade: undefined,
              title: task.title + '（副本）', plan: notes.map((_, i) => '原稿记录 ' + (i + 1)),
            },
          }
        }
        accepted.current = { ...copy }
        current.current = copy
        conflict.current = false
        setWork(copy)
      }
      const before = current.current
      if (action === 'publish' || action === 'lesson') {
        const content = { ...before.content, ...patch }
        if (action === 'publish' && !content.body.trim()) return false
        // The response, date and manuscript share one revision. Do not display the
        // next lesson (or record a completion) until Supabase acknowledges this step.
        current.current = { ...before, content, finished: action === 'publish' }
      }
      const ok = await flush()
      if (ok) setWork(accepted.current)
      else current.current = before
      return ok
    } finally {
      locked.current = false
      setBusy(false)
    }
  }

  useEffect(() => {
    const protect = (event: BeforeUnloadEvent) => {
      if (current.current === accepted.current) return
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

  return { work, status, busy, update, commit, discard }
}
