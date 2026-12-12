import { supabase } from '@rosie/core'
import type { StoryChapter } from './story-types'

type ChapterRequest = { owner: string; series: string; volume: string; version: string; chapter: string }
type CacheEntry = { version: string; body: StoryChapter }

const pending = new Map<string, Promise<StoryChapter>>()
let database: Promise<IDBDatabase> | undefined

function openCache() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('rosie-story-chapters', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('chapters')
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('story_cache_blocked'))
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        database = undefined
      }
      resolve(db)
    }
  })
}

async function readCache(key: string[]) {
  const db = await openCache()
  return new Promise<CacheEntry | undefined>((resolve, reject) => {
    const request = db.transaction('chapters').objectStore('chapters').get(key)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function writeCache(key: string[], value: CacheEntry) {
  const db = await openCache()
  const tx = db.transaction('chapters', 'readwrite')
  tx.objectStore('chapters').put(value, key)
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onabort = () => reject(tx.error)
  })
}

export class StoryVersionChanged extends Error {}

export function cacheStoryChapter({ owner, series, volume, version }: Omit<ChapterRequest, 'chapter'>, body: StoryChapter) {
  // Quota limits and private browsing must not prevent reading.
  void writeCache([owner, series, volume, body.key], { version, body }).catch(() => undefined)
}

async function load({ owner, ...query }: ChapterRequest) {
  // One edition per user and chapter. Older editions are replaced on first use.
  const { series, volume, chapter, version } = query
  const key = [owner, series, volume, chapter]
  const cached = await readCache(key).catch(() => undefined)
  if (cached?.version === version && cached.body?.key === chapter) return cached.body

  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw new Error('story_session_changed')
  const response = await fetch('/api/stories/chapter?' + new URLSearchParams(query), {
    headers: { Authorization: 'Bearer ' + session.access_token },
    cache: 'no-store',
    signal: AbortSignal.timeout(45_000),
  })
  if (response.status === 409) throw new StoryVersionChanged()
  if (!response.ok) throw new Error('story_chapter_unavailable')
  const body: StoryChapter = await response.json()
  if (body?.key !== chapter || !Array.isArray(body.paragraphs) || !Array.isArray(body.glossary)) {
    throw new Error('invalid_story_chapter')
  }
  cacheStoryChapter({ owner, series, volume, version }, body)
  return body
}

export function loadStoryChapter(request: ChapterRequest) {
  const key = JSON.stringify(request)
  const current = pending.get(key)
  if (current) return current
  const promise = load(request).finally(() => pending.delete(key))
  pending.set(key, promise)
  return promise
}
