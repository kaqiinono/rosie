'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '@rosie/core'
import { refreshSavedHardWords } from './useHardWords'

export type StorySentenceAnchor = { chapterKey: string; index: number; text: string }

type WordRow = { chapter_key: string; sentence_index: number; sentence_text: string; term: string }
type ChapterWords = { chapterKey: string; rows: WordRow[]; failed: boolean }

const table = 'story_sentence_difficult_words'
const pageSize = 250

function matchesSentence(row: WordRow, sentence: StorySentenceAnchor) {
  return row.chapter_key === sentence.chapterKey && row.sentence_index === sentence.index && row.sentence_text === sentence.text
}

export function useStoryDifficultWords(userId: string | undefined, seriesSlug: string, volumeSlug: string, chapterKey?: string) {
  const [chapter, setChapter] = useState<ChapterWords | null>(null)
  const [added, setAdded] = useState<WordRow[]>([])

  useEffect(() => {
    if (!userId || !chapterKey) return
    const controller = new AbortController()
    const scope = { user_id: userId, series_slug: seriesSlug, volume_slug: volumeSlug, chapter_key: chapterKey }

    async function load() {
      const rows: WordRow[] = []
      for (let offset = 0; ; offset += pageSize) {
        const { data, error } = await supabase.from(table)
          .select('chapter_key, sentence_index, sentence_text, term')
          .match(scope)
          .order('sentence_index').order('sentence_fingerprint').order('term_key')
          .range(offset, offset + pageSize - 1).abortSignal(controller.signal)
        if (controller.signal.aborted) return
        if (error || !data) {
          setChapter({ chapterKey: scope.chapter_key, rows, failed: true })
          return
        }
        rows.push(...data)
        if (data.length < pageSize) break
      }
      setChapter({ chapterKey: scope.chapter_key, rows, failed: false })
    }

    void load().catch(() => {
      if (!controller.signal.aborted) setChapter({ chapterKey: scope.chapter_key, rows: [], failed: true })
    })
    return () => controller.abort()
  }, [chapterKey, seriesSlug, userId, volumeSlug])

  const add = useCallback(async (anchor: StorySentenceAnchor, term: string) => {
    if (!userId) return false
    const row = { chapter_key: anchor.chapterKey, sentence_index: anchor.index, sentence_text: anchor.text, term }
    const { error } = await supabase.from(table).upsert({ user_id: userId, series_slug: seriesSlug, volume_slug: volumeSlug, ...row }, {
      onConflict: 'user_id,series_slug,volume_slug,chapter_key,sentence_index,sentence_fingerprint,term_key',
      ignoreDuplicates: true,
    })
    if (error) return false
    refreshSavedHardWords(userId)
    setAdded((previous) => previous.some((entry) => matchesSentence(entry, anchor) && entry.term.toLowerCase() === term.toLowerCase())
      ? previous : [...previous, row])
    return true
  }, [seriesSlug, userId, volumeSlug])

  const loaded = chapter?.chapterKey === chapterKey ? chapter : null
  const getTerms = useMemo(() => {
    const rowsByIndex = new Map<number, WordRow[]>()
    for (const row of [...(loaded?.rows ?? []), ...added]) {
      if (row.chapter_key !== chapterKey) continue
      const rows = rowsByIndex.get(row.sentence_index)
      if (rows) rows.push(row)
      else rowsByIndex.set(row.sentence_index, [row])
    }

    return (sentence: StorySentenceAnchor) => {
      const terms = new Map<string, string>()
      for (const row of rowsByIndex.get(sentence.index) ?? []) {
        const key = row.term.toLowerCase()
        if (matchesSentence(row, sentence) && !terms.has(key)) terms.set(key, row.term)
      }
      return [...terms.values()]
    }
  }, [added, chapterKey, loaded])

  return { getTerms, loading: Boolean(userId && chapterKey && !loaded), failed: loaded?.failed ?? false, add }
}
