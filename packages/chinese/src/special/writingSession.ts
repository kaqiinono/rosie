import type { SpecialQuestion } from './bank'
import { syncWritingDraft } from './client'
import { isG2aDictation } from './types'
import { emptyWriting, parseWritingDraft, type WritingDraft, type WritingState } from './writingDraft'

export type DraftTarget = { owner: string; id: string; draft?: WritingDraft }
export type DraftStatus = 'empty' | 'local' | 'saving' | 'failed' | 'unsaved' | 'synced' | 'conflict' | 'closed'
type Pending = { base: string | null; sending?: string; draft: WritingDraft }
const storageKey = (owner: string, id: string) => 'rosie:chinese:ink:1:' + owner + ':' + id

function read(key: string, question: SpecialQuestion, autoSkip: boolean): Pending | undefined {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return
    const item = JSON.parse(raw)
    // A predicted reservation can be reassigned when another device advances.
    if (item.questionKey !== undefined && item.questionKey !== question.key) return
    const draft = parseWritingDraft(question, item.draft, { autoSkip })
    if (draft && (item.base === null || typeof item.base === 'string')) {
      return { base: item.base, sending: item.sending, draft }
    }
  } catch { /* Private browsing and corrupt data must never block writing. */ }
}

export function clearWritingDraft(owner: string, id: string) {
  try { localStorage.removeItem(storageKey(owner, id)) } catch { /* Storage is optional. */ }
}

// A stroke is durable locally before the next input event. Only a button press
// sends a snapshot. Later edits must never join that request.
export function writingSession(question: SpecialQuestion, target?: DraftTarget, autoSkip = true) {
  const key = target && storageKey(target.owner, target.id)
  const remote = target?.draft && isG2aDictation(question)
    ? parseWritingDraft(question, target.draft, { autoSkip }) : target?.draft
  const local = key ? read(key, question, autoSkip) : undefined
  let base = target?.draft?.version ?? null
  let pending = local && local.draft.version !== base &&
    (local.base === base || local.sending === base) ? local.draft : undefined
  const initial = pending ?? remote ?? emptyWriting(question, autoSkip)
  let state: WritingState = initial
  let status: DraftStatus = pending ? 'local' : remote ? 'synced' : 'empty'
  let listener: ((status: DraftStatus) => void) | undefined
  let finished = false
  let saving = false
  let stored = true
  let conflict = false
  // A timeout or refresh may occur after the server committed the previous click.
  let sending = pending && local?.sending !== base ? local?.sending : undefined

  function report(next: DraftStatus) {
    status = next
    listener?.(status)
  }

  function persist() {
    if (!key || !pending) return
    try {
      localStorage.setItem(key, JSON.stringify({ questionKey: question.key, base, sending, draft: pending }))
      stored = true
    } catch { stored = false }
    report(saving ? 'saving' : !stored ? 'unsaved' : conflict ? 'conflict' : 'local')
  }

  function removeIfCurrent(version: string) {
    if (!key) return
    try {
      const raw = localStorage.getItem(key)
      if (raw && JSON.parse(raw).draft.version === version) localStorage.removeItem(key)
    } catch { /* Another tab or unavailable storage. */ }
  }

  async function saveToCloud() {
    if (!target || finished || saving || conflict || status === 'synced') return
    // Even an untouched question is a valid place to pause.
    pending ??= { ...state, version: crypto.randomUUID() }
    const sent = pending
    const previous = sending
    sending = sent.version
    saving = true
    persist()
    try {
      const result = await syncWritingDraft(target.owner, target.id, base, sent, previous)
      if (finished) return
      saving = false
      if (result.status === 'closed') {
        finish()
        report('closed')
        return
      }
      if (result.status === 'conflict') {
        conflict = true
        report(stored ? 'conflict' : 'unsaved')
        return
      }
      base = sent.version
      sending = undefined
      if (pending === sent) {
        pending = undefined
        removeIfCurrent(base)
        report('synced')
      } else if (listener) {
        // Keep the newer local revision. The next upload needs another click.
        persist()
      }
    } catch {
      saving = false
      if (!finished) report(stored ? 'failed' : 'unsaved')
    }
  }

  function finish() {
    finished = true
    pending = undefined
    if (target) clearWritingDraft(target.owner, target.id)
  }

  function attach(notify: (status: DraftStatus) => void) {
    listener = notify
    notify(status)
    if (!pending && local) removeIfCurrent(local.draft.version)
    // Ordinarily there is nothing to flush. Retry a failed local write only.
    const retryLocal = () => { if (!stored && !finished) persist() }
    const hide = () => { if (document.hidden) retryLocal() }
    window.addEventListener('pagehide', retryLocal)
    document.addEventListener('visibilitychange', hide)
    return () => {
      listener = undefined
      window.removeEventListener('pagehide', retryLocal)
      document.removeEventListener('visibilitychange', hide)
      retryLocal()
    }
  }

  function update(change: Partial<WritingState>) {
    state = { ...state, ...change }
    if (target && !finished) {
      pending = { ...state, version: crypto.randomUUID() }
      persist()
    }
    return state
  }

  return {
    get current() { return state },
    get untouched() { return status === 'empty' && state === initial },
    update, attach, finish, saveToCloud, initialStatus: status,
  }
}
