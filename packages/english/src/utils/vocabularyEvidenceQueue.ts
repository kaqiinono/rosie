import type { VocabularyEvidence } from '@rosie/core'

type Pending = { owner: string; attempt: VocabularyEvidence; queuedAt: number }

// One record per ID so a successful write in another tab cannot clear new work.
// Account-owned records survive sign-out and stay isolated until the owner returns.
async function openQueue() {
  if (typeof indexedDB === 'undefined') return
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('rosie-vocabulary-evidence', 1)
    request.onupgradeneeded = () => {
      const store = request.result.createObjectStore('pending', { keyPath: ['owner', 'attempt.id'] })
      store.createIndex('owner', 'owner')
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Vocabulary queue blocked'))
  })
}

function transaction(db: IDBDatabase, write: (store: IDBObjectStore) => void) {
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction('pending', 'readwrite')
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
    write(tx.objectStore('pending'))
  })
}

function prefix(owner: string) {
  return `rosie:vocabulary-evidence:v1:${owner}:`
}

function restoreLocal(owner: string, queue: Map<string, Pending>) {
  const start = prefix(owner)
  for (const key of Object.keys(localStorage)) {
    if (!key.startsWith(start)) continue
    try {
      const item = JSON.parse(localStorage.getItem(key) ?? 'null') as Pending | null
      if (item?.owner === owner && item.attempt?.id && key === start + item.attempt.id) {
        queue.set(item.attempt.id, item)
      }
    } catch {
      // An unreadable entry must not prevent other answers from syncing.
    }
  }
}

export function createVocabularyEvidenceQueue(
  send: (owner: string, attempts: VocabularyEvidence[]) => Promise<void>,
  refresh: (owner: string) => Promise<void>,
) {
  const queues = new Map<string, Map<string, Pending>>()
  const writes = new Map<string, Promise<void>>()
  let timestamp = 0

  async function flush(owner: string, queue: Map<string, Pending>) {
    try {
      restoreLocal(owner, queue)
    } catch (error) {
      console.warn('[vocabulary] localStorage unavailable', error)
    }
    const db = await openQueue().catch(error => {
      console.warn('[vocabulary] IndexedDB unavailable', error)
      return undefined
    })
    let sent = false
    try {
      if (db) {
        await transaction(db, store => {
          const request = store.index('owner').getAll(owner)
          request.onsuccess = () => {
            for (const item of request.result as Pending[]) {
              if (item.owner === owner) queue.set(item.attempt.id, item)
            }
          }
        }).catch(error => console.warn('[vocabulary] queue storage failed', error))
      }
      while (queue.size) {
        const batch = [...queue.values()].sort((a, b) => a.queuedAt - b.queuedAt).slice(0, 500)
        if (db) {
          // May include attempts submitted while an earlier batch was in flight.
          await transaction(db, store => {
            for (const item of batch) store.put(item)
          }).catch(error => console.warn('[vocabulary] queue storage failed', error))
        }
        await send(owner, batch.map(item => item.attempt))
        sent = true
        if (db) {
          await transaction(db, store => {
            for (const { attempt } of batch) store.delete([owner, attempt.id])
          }).catch(error => console.warn('[vocabulary] receipt cleanup failed', error))
        }
        for (const { attempt } of batch) {
          queue.delete(attempt.id)
          try {
            localStorage.removeItem(prefix(owner) + attempt.id)
          } catch {
            // The receipt is idempotent if a stale mirror is recovered later.
          }
        }
      }
      return sent
    } finally {
      db?.close()
    }
  }

  return function submit(owner: string, attempts: VocabularyEvidence[]) {
    const queue = queues.get(owner) ?? new Map<string, Pending>()
    queues.set(owner, queue)
    for (const attempt of attempts) {
      if (queue.has(attempt.id)) continue
      timestamp = Math.max(timestamp + 1, Date.now())
      // Freeze the receipt before any asynchronous work. queuedAt only orders the queue.
      const item = { owner, attempt: { ...attempt }, queuedAt: timestamp }
      queue.set(attempt.id, item)
      // Synchronous mirror covers navigation before the IndexedDB transaction
      // commits and browsers where IndexedDB is disabled.
      try {
        localStorage.setItem(prefix(owner) + attempt.id, JSON.stringify(item))
      } catch (error) {
        console.warn('[vocabulary] local mirror failed', error)
      }
    }
    const active = writes.get(owner)
    if (active) return active
    const run = flush(owner, queue)
      .finally(() => {
        writes.delete(owner)
        if (!queue.size) queues.delete(owner)
      })
      .then(saved => saved ? refresh(owner) : undefined)
      .catch(error => console.error('[vocabulary_skill_progress] sync failed', error))
    writes.set(owner, run)
    return run
  }
}
