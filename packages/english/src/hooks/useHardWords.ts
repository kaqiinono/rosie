'use client'

import { useMemo } from 'react'
import { createUserSessionStore, supabase, useAuth } from '@rosie/core'
import { createHardWordMatcher, hardWordKey, type HardWordSource } from '../utils/hard-words'
import type { ReadingPassage } from '../utils/reading-data'
import type { StoryChapterDirectory } from '../utils/story-types'
import { useEnglishWrong } from './useEnglishWrong'

type SavedWord = { term: string; source: HardWordSource }
type StoryRow = {
  series_slug: string; volume_slug: string; chapter_key: string; sentence_index: number
  sentence_text: string; sentence_fingerprint: string; term: string
}
type ReadingRow = { passage_key: string; passage_title: string; sentence_text: string; sentence_fingerprint: string; term: string }
type FilmRow = {
  film_id: string; item_key: string; position_ms: number; cue_text: string; detail: string; film?: { title: string }
}

async function readPages<T>(table: string, fields: string, order: string[], userId: string, wordsOnly = false) {
  const pageSize = 250
  const rows: T[] = []
  for (let offset = 0; ; offset += pageSize) {
    let query = supabase.from(table).select(fields).eq('user_id', userId)
    if (wordsOnly) query = query.eq('kind', 'word')
    for (const column of order) query = query.order(column)
    const { data, error } = await query.range(offset, offset + pageSize - 1).returns<T[]>()
    if (error) throw error
    rows.push(...data)
    if (data.length < pageSize) return rows
  }
}

async function readFilmRows(userId: string): Promise<FilmRow[]> {
  try {
    const { data } = await supabase.auth.getSession()
    if (data.session?.user.id !== userId) throw Error('登录已过期')
    const response = await fetch('/api/theater?wordSources=1', {
      headers: { Authorization: 'Bearer ' + data.session.access_token },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    if (!response.ok) throw Error('无法读取影片名称')
    const rows: FilmRow[] = await response.json()
    if (!Array.isArray(rows)) throw Error('无法读取影片名称')
    return rows
  } catch {
    return readPages<FilmRow>('theater_study_items', 'film_id,item_key,position_ms,cue_text,detail',
      ['film_id', 'item_key'], userId, true)
  }
}

function filmWord(row: FilmRow): SavedWord {
  return {
    term: row.detail || row.item_key,
    source: {
      id: 'film:' + row.film_id + ':' + row.item_key,
      kind: 'film', positionMs: row.position_ms,
      title: row.film?.title ?? '电影剧场', sentence: row.cue_text,
      href: '/english/theater/' + encodeURIComponent(row.film_id) + '?at=' + row.position_ms,
    },
  }
}

async function readStoryDirectory(userId: string): Promise<StoryChapterDirectory> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== userId) throw Error('登录已过期')
  const response = await fetch('/api/stories/chapter-directory', {
    headers: { Authorization: 'Bearer ' + session.access_token },
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw Error('无法读取故事章节目录')
  const directory: StoryChapterDirectory = await response.json()
  if (!Array.isArray(directory) || !directory.length || !directory.every(series => Array.isArray(series?.volumes)
    && series.volumes.every(volume => Array.isArray(volume?.chapters)))) {
    throw Error('无法读取故事章节目录')
  }
  return directory
}

const filmStore = createUserSessionStore<FilmRow[]>('english_saved_hard_words:film', {
  fetch: readFilmRows, empty: [],
})
const storyStore = createUserSessionStore<StoryRow[]>('english_saved_hard_words:story', {
  fetch: userId => readPages<StoryRow>('story_sentence_difficult_words',
    'series_slug,volume_slug,chapter_key,sentence_index,sentence_text,sentence_fingerprint,term',
    ['series_slug', 'volume_slug', 'chapter_key', 'sentence_index', 'sentence_fingerprint', 'term_key'], userId),
  empty: [],
})
const readingStore = createUserSessionStore<ReadingRow[]>('english_saved_hard_words:reading', {
  fetch: userId => readPages<ReadingRow>('english_reading_hard_words', 'passage_key,passage_title,sentence_text,sentence_fingerprint,term',
    ['passage_key', 'sentence_fingerprint', 'term_key'], userId),
  empty: [],
})
const directoryStore = createUserSessionStore<StoryChapterDirectory | null>('english_saved_hard_words:directory', {
  fetch: readStoryDirectory, empty: null,
})

function collectWords(films: FilmRow[], stories: StoryRow[], readings: ReadingRow[], directory: StoryChapterDirectory | null) {
  const words = films.map(filmWord)

  for (const row of stories) {
    const series = directory?.find(series => series.slug === row.series_slug)
    // Missing title metadata must not hide saved words, even with a partial directory.
    if (!series && row.series_slug.startsWith('zh-')) continue
    const volume = series?.volumes.find(volume => volume.slug === row.volume_slug)
    const chapter = volume?.chapters.find(chapter => chapter?.key === row.chapter_key)
    const path = [row.series_slug, row.volume_slug, row.chapter_key].map(encodeURIComponent).join('/')
    words.push({
      term: row.term,
      source: {
        id: 'story:' + [path, row.sentence_index, row.sentence_fingerprint].join(':'),
        kind: 'story', title: [volume?.title ?? row.volume_slug, chapter?.title ?? row.chapter_key].join(' · '),
        sentence: row.sentence_text, href: '/stories/' + path,
      },
    })
  }

  for (const row of readings) {
    words.push({
      term: row.term,
      source: {
        id: 'reading:' + row.passage_key + ':' + row.sentence_fingerprint,
        kind: 'reading', title: row.passage_title, sentence: row.sentence_text,
        href: '/english/words/reading/' + encodeURIComponent(row.passage_key),
      },
    })
  }
  return words
}

export function refreshSavedHardWords(userId: string) {
  for (const store of [filmStore, storyStore, readingStore]) {
    store.invalidate(userId)
    void store.ensureLoaded(userId).catch(() => undefined)
  }
}

export async function saveReadingHardWord(userId: string, passage: ReadingPassage, term: string, sentence: string) {
  const { error } = await supabase.from('english_reading_hard_words').upsert({
    user_id: userId, passage_key: passage.key, passage_title: passage.title, sentence_text: sentence, term: term.trim(),
  }, { onConflict: 'user_id,passage_key,sentence_fingerprint,term_key', ignoreDuplicates: true })
  if (error) throw error
  refreshSavedHardWords(userId)
}

export function useHardWords(enabled = true) {
  const { user } = useAuth()
  const owner = enabled ? user : null
  const films = filmStore.useSessionData(owner)
  const stories = storyStore.useSessionData(owner)
  const readings = readingStore.useSessionData(owner)
  const directory = directoryStore.useSessionData(stories.data.length ? owner : null)
  const { rows } = useEnglishWrong(owner)
  const savedWords = useMemo(() => {
    const terms = new Map<string, { term: string; sources: HardWordSource[] }>()
    const data = collectWords(films.data, stories.data, readings.data, directory.data)
    for (const { term, source } of data) {
      const key = hardWordKey(term)
      if (!key) continue
      const entry = terms.get(key)
      if (entry) {
        if (!entry.sources.some((existing) => existing.id === source.id)) entry.sources.push(source)
      } else {
        terms.set(key, { term, sources: [source] })
      }
    }
    return terms
  }, [films.data, stories.data, readings.data, directory.data])
  const match = useMemo(() => createHardWordMatcher([
    ...savedWords.keys(), ...rows.map(({ wordKey }) => wordKey.split('::').at(-1) ?? ''),
  ]), [rows, savedWords])

  const isLoading = films.isLoading || stories.isLoading || readings.isLoading
  const error = films.error || stories.error || readings.error
  const failures = [
    { label: '电影收藏', error: films.error, store: filmStore },
    { label: '故事收藏', error: stories.error, store: storyStore },
    { label: '课文收藏', error: readings.error, store: readingStore },
    { label: '故事章节标题', error: directory.error, store: directoryStore },
  ].filter(source => source.error).map(({ label, store }) => ({
    label,
    retry: () => { if (owner) void store.ensureLoaded(owner.id).catch(() => undefined) },
  }))
  return { savedWords, match, isLoading, error, failures }
}
