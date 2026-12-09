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
    return await response.json() as FilmRow[]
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
  return response.json()
}

async function loadSavedWords(userId: string): Promise<SavedWord[]> {
  const [films, stories, readings] = await Promise.all([
    readFilmRows(userId),
    readPages<StoryRow>('story_sentence_difficult_words',
      'series_slug,volume_slug,chapter_key,sentence_index,sentence_text,sentence_fingerprint,term',
      ['series_slug', 'volume_slug', 'chapter_key', 'sentence_index', 'sentence_fingerprint', 'term_key'], userId),
    readPages<ReadingRow>('english_reading_hard_words', 'passage_key,passage_title,sentence_text,sentence_fingerprint,term',
      ['passage_key', 'sentence_fingerprint', 'term_key'], userId),
  ])
  const words = films.map(filmWord)

  if (stories.length) {
    const directory = await readStoryDirectory(userId)
    for (const row of stories) {
      const series = directory.find(series => series.slug === row.series_slug)
      if (!series) continue
      const volume = series.volumes.find(volume => volume.slug === row.volume_slug)
      const chapter = volume?.chapters.find(chapter => chapter.key === row.chapter_key)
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

const savedWordsStore = createUserSessionStore<SavedWord[]>('english_saved_hard_words', {
  fetch: loadSavedWords, empty: [],
})

export function refreshSavedHardWords(userId: string) {
  savedWordsStore.invalidate(userId)
  void savedWordsStore.ensureLoaded(userId).catch(() => undefined)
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
  const { data, isLoading, error } = savedWordsStore.useSessionData(owner)
  const { rows } = useEnglishWrong(owner)
  const savedWords = useMemo(() => {
    const terms = new Map<string, { term: string; sources: HardWordSource[] }>()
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
  }, [data])
  const match = useMemo(() => createHardWordMatcher([
    ...savedWords.keys(), ...rows.map(({ wordKey }) => wordKey.split('::').at(-1) ?? ''),
  ]), [rows, savedWords])

  return { savedWords, match, isLoading, error, retry: () => { if (owner) refreshSavedHardWords(owner.id) } }
}
