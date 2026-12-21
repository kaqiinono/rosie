import type { SpecialQuestion } from './bank'
import { syncWritingDraft } from './client'
import { emptyWriting, parseWritingDraft, type WritingDraft, type WritingState } from './writingDraft'

export type DraftTarget = { owner: string; id: string; draft?: WritingDraft }
export type DraftStatus = 'empty' | 'local' | 'unsaved' | 'synced' | 'conflict' | 'closed'
type Pending = { base: string | null; sending?: string; draft: WritingDraft }
const storageKey = (owner: string, id: string) => 'rosie:chinese:ink:1:' + owner + ':' + id

function read(key: string, question: SpecialQuestion): Pending | undefined {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return
    const item = JSON.parse(raw)
    const draft = parseWritingDraft(question, item.draft)
    if (draft && (item.base === null || typeof item.base === 'string')) {
      return { base: item.base, sending: item.sending, draft }
    }
  } catch { /* Private browsing and corrupt data must never block writing. */ }
}

export function clearWritingDraft(owner: string, id: string) {
  try { localStorage.removeItem(storageKey(owner, id)) } catch { /* Storage is optional. */ }
}

// Only unacknowledged work lives in browser storage. Each reservation has its own
// queue, so finishing an old request cannot update the next board.
export function writingSession(question: SpecialQuestion, target?: DraftTarget) {
  const key = target && storageKey(target.owner, target.id)
  const remote = target?.draft
  const local = key ? read(key, question) : undefined
  let base = remote?.version ?? null
  let pending = local && local.draft.version !== base &&
    (local.base === base || local.sending === base) ? local.draft : undefined
  let state: WritingState = pending ?? remote ?? emptyWriting(question)
  let status: DraftStatus = pending ? 'local' : remote ? 'synced' : 'empty'
  // A lost response does not tell us whether the write committed. Retry the
  // identical version before sending newer ink, so it can be acknowledged safely.
  let uncertain: WritingDraft | undefined
  let sending: string | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let listener: ((status: DraftStatus) => void) | undefined
  let finished = false
  let retry = 1000

  function report(next: DraftStatus) {
    status = next
    listener?.(status)
  }

  function persist() {
    if (!key || !pending) return
    try {
      localStorage.setItem(key, JSON.stringify({ base, sending: sending ?? uncertain?.version, draft: pending }))
      report('local')
    } catch { report('unsaved') }
  }

  function removeIfCurrent(version: string) {
    if (!key) return
    try {
      const raw = localStorage.getItem(key)
      if (raw && JSON.parse(raw).draft.version === version) localStorage.removeItem(key)
    } catch { /* Another tab or unavailable storage. */ }
  }

  function schedule(delay: number) {
    clearTimeout(timer)
    if (listener && !finished && !sending) timer = setTimeout(flush, delay)
  }

  async function flush() {
    clearTimeout(timer)
    if (!pending || !target || finished || sending || status === 'conflict') return
    const sent = uncertain ?? pending
    sending = sent.version
    try {
      const result = await syncWritingDraft(target.owner, target.id, base, sent)
      if (finished) return
      if (result.status === 'closed') {
        finish()
        report('closed')
        return
      }
      if (result.status === 'conflict') {
        report('conflict')
        return
      }
      uncertain = undefined
      base = sent.version
      sending = undefined
      retry = 1000
      if (pending === sent) {
        pending = undefined
        removeIfCurrent(base)
        report('synced')
      } else {
        // A later stroke was already written while this request was in flight.
        persist()
        void flush()
      }
    } catch {
      if (finished) return
      uncertain = sent
      sending = undefined
      schedule(retry)
      retry = Math.min(30_000, retry * 2)
    }
  }

  function finish() {
    finished = true
    clearTimeout(timer)
    pending = undefined
    if (target) clearWritingDraft(target.owner, target.id)
  }

  function attach(notify: (status: DraftStatus) => void) {
    listener = notify
    notify(status)
    if (!pending && local) removeIfCurrent(local.draft.version)
    if (pending) void flush()
    const hide = () => { if (document.hidden) void flush() }
    window.addEventListener('online', flush)
    window.addEventListener('pagehide', flush)
    document.addEventListener('visibilitychange', hide)
    return () => {
      listener = undefined
      window.removeEventListener('online', flush)
      window.removeEventListener('pagehide', flush)
      document.removeEventListener('visibilitychange', hide)
      void flush()
    }
  }

  function update(change: Partial<WritingState>) {
    state = { ...state, ...change }
    if (target && !finished && status !== 'conflict') {
      pending = { ...state, version: crypto.randomUUID() }
      persist()
      schedule(600)
    }
    return state
  }

  return { get current() { return state }, update, attach, finish, flush, initialStatus: status }
}
