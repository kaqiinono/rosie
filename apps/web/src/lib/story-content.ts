import 'server-only'

import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import type { StoryVolume } from '@rosie/english/utils/story-types'

type Content = { volume: StoryVolume; timings: Record<string, string> }
const unpack = promisify(gunzip)
const inFlight = new Map<string, Promise<Content>>()
const books = new Map<string, { bytes: number; book: Content }>()
const cacheLimit = 16 * 1024 * 1024
let usedBytes = 0

async function fetchBook(series: string, slug: string, version: string): Promise<Content> {
  if (![series, slug].every(part => /^[a-z0-9-]+$/.test(part))) throw Error('story_invalid_slug')
  const compressed = await readFile(join(process.cwd(), 'story-library', series, slug + '.json.gz'))
  if (createHash('sha256').update(compressed).digest('hex') !== version) throw Error('story_digest_mismatch')
  const raw = await unpack(compressed, { maxOutputLength: 64 * 1024 * 1024 })
  const book: Content & { manifest: { series: { slug: string }; format: number } } = JSON.parse(raw.toString('utf8'))
  if (book.manifest?.format !== 1 || book.manifest.series?.slug !== series ||
      book.volume?.slug !== slug || !Array.isArray(book.volume.chapters) ||
      !book.timings || typeof book.timings !== 'object') throw Error('story_book_invalid')

  // Bound the process cache by uncompressed bytes. A large edition is still readable.
  if (raw.length > cacheLimit) return book
  for (const [oldKey, old] of books) {
    if (usedBytes + raw.length <= cacheLimit) break
    books.delete(oldKey)
    usedBytes -= old.bytes
  }
  usedBytes += raw.length
  books.set(version, { bytes: raw.length, book })
  return book
}

export function readStoryContent(series: string, slug: string, version: string): Promise<Content> {
  const hit = books.get(version)
  if (hit) {
    books.delete(version)
    books.set(version, hit)
    return Promise.resolve(hit.book)
  }
  const pending = inFlight.get(version)
  if (pending) return pending
  const promise = fetchBook(series, slug, version).finally(() => inFlight.delete(version))
  inFlight.set(version, promise)
  return promise
}
