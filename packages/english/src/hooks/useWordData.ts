'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, invalidateSessionStore, supabase } from '@rosie/core'
import type { WordEntry } from '@rosie/core'
import { compareStages, wordKey } from '../utils/english-helpers'
import { archiveAdaptiveProgressForDeletedKeys } from './useAdaptiveWordPlan'
import { normalizeWordForms } from '../utils/word-forms'

const SELECT_COLS =
  'id, headword_id, spelling_group_id, verified_sense_ids, practice_sense_id, preferred_spelling, accepted_spellings, case_sensitive, catalog_revision, stage, unit, lesson, word, display_explanation, display_chinese_def, ipa, example, phonics, syllables, keywords, vocab_type, part_of_speech, word_forms, image_path, image_match_score, image_match_query, image_source, image_pexels_id'

const CACHE_VER = 'word_cache_v7'
/** v4 cached the entire word library locally; purge it on first use. */
const LEGACY_CACHE_PREFIX = 'word_cache_v4_'
const NULL_STAGE = '__null__'

let legacyCachePurged = false
function purgeLegacyFullCache() {
  if (legacyCachePurged) return
  legacyCachePurged = true
  try {
    const drop: string[] = []
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i)
      if (k && k.startsWith(LEGACY_CACHE_PREFIX)) drop.push(k)
    }
    drop.forEach((k) => localStorage.removeItem(k))
  } catch {
    /* ignore */
  }
}

function stageKey(stage: string | undefined) {
  return stage ?? NULL_STAGE
}

function cacheDataKey(userId: string, stage: string) {
  return `${CACHE_VER}_${userId}_${stage}`
}

function cacheIndexKey(userId: string) {
  return `${CACHE_VER}_${userId}_stages`
}

function stageIndexCacheKey(userId: string) {
  return `${CACHE_VER}_${userId}_stage_index`
}

/** Read one account-scoped textbook cache without starting a network request. */
export function readCachedStageVocab(userId: string, stage: string): WordEntry[] | null {
  try {
    const json = localStorage.getItem(cacheDataKey(userId, stage))
    if (!json) return null
    const { data } = JSON.parse(json) as { data: WordEntry[] }
    return data
  } catch {
    return null
  }
}

/**
 * The local cache holds at most ONE textbook: writing a stage evicts every
 * previously cached stage, so switching textbooks never accumulates data.
 */
function writeStageCache(userId: string, stage: string, words: WordEntry[]) {
  try {
    const indexJson = localStorage.getItem(cacheIndexKey(userId))
    const existing: string[] = indexJson ? JSON.parse(indexJson) : []
    for (const s of existing) {
      if (s !== stage) localStorage.removeItem(cacheDataKey(userId, s))
    }
    localStorage.setItem(cacheDataKey(userId, stage), JSON.stringify({ data: words }))
    localStorage.setItem(cacheIndexKey(userId), JSON.stringify([stage]))
  } catch {
    /* ignore */
  }
}

function clearCacheForStages(userId: string, stages: string[]) {
  try {
    for (const stage of stages) {
      localStorage.removeItem(cacheDataKey(userId, stage))
    }
    const indexJson = localStorage.getItem(cacheIndexKey(userId))
    if (indexJson) {
      const existing: string[] = JSON.parse(indexJson)
      const updated = existing.filter((s) => !stages.includes(s))
      localStorage.setItem(cacheIndexKey(userId), JSON.stringify(updated))
    }
  } catch {
    /* ignore */
  }
}

const FETCH_PAGE_SIZE = 1000
const UPSERT_CHUNK = 500

/**
 * wordKey (unit::lesson::word) ignores stage, so a key only leaves the vocab
 * when no other stage still carries the same word. Only those keys should have
 * their adaptive-plan progress archived.
 */
export function keysRemovedFromVocab(deleted: WordEntry[], remaining: WordEntry[]): string[] {
  const remainingKeys = new Set(remaining.map((x) => wordKey(x)))
  return [...new Set(deleted.map((x) => wordKey(x)))].filter((k) => !remainingKeys.has(k))
}

async function writePositions(action: 'save' | 'archive' | 'archive_stage' | 'rename_stage', rows: object[]) {
  const { data, error } = await supabase.rpc('write_vocabulary_positions', { p_action: action, p_rows: rows })
  if (error) throw error
  return (data ?? []) as string[]
}

async function fetchAllWordEntries(): Promise<WordEntry[]> {
  const all: WordEntry[] = []
  let from = 0
  while (true) {
    const { data, error } = await supabase
      .from('vocabulary_positions')
      .select(SELECT_COLS)
      .order('stage', { nullsFirst: true })
      .order('unit')
      .order('lesson')
      .order('id')
      .range(from, from + FETCH_PAGE_SIZE - 1)
    if (error) throw error
    if (!data || data.length === 0) break
    all.push(...data.map(fromRow))
    if (data.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }
  return all
}

// Full-library loads are never written to localStorage — only the single
// active textbook is cached (see writeStageCache).
async function fetchWordEntries(_userId: string): Promise<WordEntry[]> {
  return fetchAllWordEntries()
}

async function fetchStageWordEntries(stage: string): Promise<WordEntry[]> {
  const all: WordEntry[] = []
  let from = 0
  while (true) {
    let q = supabase.from('vocabulary_positions').select(SELECT_COLS)
    q = stage === NULL_STAGE ? q.is('stage', null) : q.eq('stage', stage)
    q = q.order('unit').order('lesson').order('id')
    const { data, error } = await q.range(from, from + FETCH_PAGE_SIZE - 1)
    if (error) throw error
    if (!data || data.length === 0) break
    all.push(...data.map(fromRow))
    if (data.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }
  return all
}

const stageFetchInflight = new Map<string, Promise<WordEntry[]>>()

/**
 * Fetch one stage's vocab, dedupe concurrent requests, and cache the result
 * locally. Called on every stage switch so the cache stays fresh.
 */
export function fetchStageVocab(userId: string, stage: string): Promise<WordEntry[]> {
  const key = stageKey(stage)
  const mapKey = `${userId}::${key}`
  const existing = stageFetchInflight.get(mapKey)
  if (existing) return existing
  const promise = fetchStageWordEntries(key)
    .then((words) => {
      writeStageCache(userId, key, words)
      stageFetchInflight.delete(mapKey)
      return words
    })
    .catch((err) => {
      stageFetchInflight.delete(mapKey)
      throw err
    })
  stageFetchInflight.set(mapKey, promise)
  return promise
}

/**
 * Lightweight stage metadata: distinct stages + lesson→stage map. Powers the
 * textbook switcher without downloading every word library.
 */
export interface StageIndex {
  stages: string[]
  lessonStage: Record<string, string>
}

export const EMPTY_STAGE_INDEX: StageIndex = { stages: [], lessonStage: {} }

async function fetchStageIndex(): Promise<StageIndex> {
  const lessonStage: Record<string, string> = {}
  const stageSet = new Set<string>()
  let from = 0
  while (true) {
    const { data, error } = await supabase
      .from('vocabulary_positions')
      .select('stage, unit, lesson')
      .order('id')
      .range(from, from + FETCH_PAGE_SIZE - 1)
    if (error) throw error
    if (!data || data.length === 0) break
    for (const row of data) {
      const st = (row.stage as string | null) ?? NULL_STAGE
      stageSet.add(st)
      const lessonKey = `${row.unit}::${row.lesson}`
      if (!(lessonKey in lessonStage)) lessonStage[lessonKey] = st
    }
    if (data.length < FETCH_PAGE_SIZE) break
    from += FETCH_PAGE_SIZE
  }
  return {
    stages: [...stageSet].filter((s) => s !== NULL_STAGE).sort(compareStages),
    lessonStage,
  }
}

function readCachedStageIndex(userId: string): StageIndex | null {
  try {
    const json = localStorage.getItem(stageIndexCacheKey(userId))
    if (!json) return null
    return JSON.parse(json) as StageIndex
  } catch {
    return null
  }
}

/** Stage list + lesson→stage map; hydrate from cache, refresh in background. */
export function useStageIndex(user: User | null): StageIndex & { isLoading: boolean; error: unknown } {
  const userId = user?.id ?? null
  const [status, setStatus] = useState<{ userId: string | null; loading: boolean; error: unknown }>({ userId, loading: !!userId, error: null })
  const [index, setIndex] = useState<StageIndex>(() => {
    if (!userId) return EMPTY_STAGE_INDEX
    return readCachedStageIndex(userId) ?? EMPTY_STAGE_INDEX
  })

  useEffect(() => {
    if (!userId) return
    purgeLegacyFullCache()
    let cancelled = false
    void fetchStageIndex()
      .then((fresh) => {
        if (cancelled) return
        try {
          localStorage.setItem(stageIndexCacheKey(userId), JSON.stringify(fresh))
        } catch {
          /* ignore */
        }
        setIndex(fresh)
        setStatus({ userId, loading: false, error: null })
      })
      .catch((error: unknown) => { if (!cancelled) setStatus({ userId, loading: false, error }) })
    return () => {
      cancelled = true
    }
  }, [userId])

  return { ...index, isLoading: !!userId && (status.userId !== userId || status.loading), error: status.userId === userId ? status.error : null }
}

async function upsertWordRows(creator: string, words: WordEntry[]) {
  const rows = words.map((w) => toRow(creator, w))
  for (let i = 0; i < rows.length; i += UPSERT_CHUNK) {
    const chunk = rows.slice(i, i + UPSERT_CHUNK)
    await writePositions('save', chunk)
  }
}

function toRow(creator: string, w: WordEntry) {
  return {
    creator,
    stage: w.stage ?? null,
    unit: w.unit,
    lesson: w.lesson,
    word: w.word,
    explanation: w.explanation,
    chinese_def: w.chineseDef ?? null,
    ipa: w.ipa ?? null,
    example: w.example ?? null,
    phonics: w.phonics ?? null,
    syllables: w.syllables ?? null,
    keywords: w.keywords ?? null,
    vocab_type: w.vocabType ?? null,
    part_of_speech: w.partOfSpeech ?? null,
    word_forms: w.wordForms ?? null,
    image_path: w.imagePath ?? null,
    image_match_score: w.imageMatchScore ?? null,
    image_match_query: w.imageMatchQuery ?? null,
    image_source: w.imageSource ?? null,
    image_pexels_id: w.imagePexelsId ?? null,
  }
}

function fromRow(row: Record<string, unknown>): WordEntry {
  const vt = row.vocab_type
  const src = row.image_source
  return {
    id: typeof row.id === 'string' ? row.id : undefined,
    headwordId: row.headword_id as string | undefined,
    spellingGroupId: (row.spelling_group_id as string | null) ?? undefined,
    preferredSpelling: (row.preferred_spelling as string | null) ?? undefined,
    acceptedSpellings: (row.accepted_spellings as string[] | null) ?? undefined,
    verifiedSenseIds: row.verified_sense_ids as string[] | undefined,
    practiceSenseId: (row.practice_sense_id as string | null) ?? undefined,
    caseSensitiveSpelling: row.case_sensitive === true,
    catalogRevision: typeof row.catalog_revision === 'number' ? row.catalog_revision : undefined,
    stage: (row.stage as string) ?? undefined,
    unit: row.unit as string,
    lesson: row.lesson as string,
    word: row.word as string,
    explanation: row.display_explanation as string,
    chineseDef: (row.display_chinese_def as string) ?? undefined,
    ipa: (row.ipa as string) ?? undefined,
    example: (row.example as string) ?? undefined,
    phonics: (row.phonics as string) ?? undefined,
    syllables: (row.syllables as string[]) ?? undefined,
    keywords: (row.keywords as [string, string][]) ?? undefined,
    vocabType:
      vt === 'Target' || vt === 'Context' || vt === 'Extension' ? vt : undefined,
    partOfSpeech: Array.isArray(row.part_of_speech)
      ? row.part_of_speech.filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
      : undefined,
    wordForms: normalizeWordForms(row.word_forms),
    imagePath: (row.image_path as string) ?? undefined,
    imageMatchScore: (row.image_match_score as number) ?? undefined,
    imageMatchQuery: (row.image_match_query as string) ?? undefined,
    imageSource: src === 'pexels' || src === 'upload' ? src : undefined,
    imagePexelsId: (row.image_pexels_id as string) ?? undefined,
  }
}

const EMPTY_WORDS: WordEntry[] = []
export const wordEntriesStore = createUserSessionStore<WordEntry[]>('word_entries', {
  fetch: fetchWordEntries,
  empty: EMPTY_WORDS,
})

async function reloadWordEntries(userId: string): Promise<void> {
  wordEntriesStore.invalidate(userId)
  wordEntriesStore.ensureLoaded(userId)
}

/**
 * Pass `opts` to stay textbook-scoped (never loads the full library into the
 * session store). `stage: null` waits for the caller to resolve a textbook;
 * `stage: string` loads that one book (local cache keeps at most one).
 * Omit `opts` for admin/full-library pages.
 */
export function useWordData(user: User | null, opts?: { stage: string | null }) {
  const userId = user?.id ?? null
  const isStageScoped = opts !== undefined
  const scopeStage = opts?.stage ?? null

  useEffect(() => {
    if (!userId || isStageScoped) return
    purgeLegacyFullCache()
  }, [userId, isStageScoped])

  // Stage mode must not trigger the full-library session-store fetch.
  const { data: fullVocab, isLoading: fullLoading, error: fullError } = wordEntriesStore.useSessionData(
    isStageScoped ? null : user,
  )

  // A new account or textbook immediately exposes only its own cached words.
  // Even when returning to the same stage, wait for this request before marking it ready.
  const stageRequest = useMemo(() => userId && scopeStage
    ? { userId, stage: scopeStage, cached: readCachedStageVocab(userId, scopeStage) }
    : null, [userId, scopeStage])
  const [stageResult, setStageResult] = useState<{
    request: NonNullable<typeof stageRequest>
    words?: WordEntry[]
    error?: unknown
  } | null>(null)

  useEffect(() => {
    if (!stageRequest) return
    let cancelled = false
    void fetchStageVocab(stageRequest.userId, stageRequest.stage)
      .then((words) => {
        if (!cancelled) setStageResult({ request: stageRequest, words })
      })
      .catch((error: unknown) => {
        if (!cancelled) setStageResult({ request: stageRequest, error })
      })
    return () => {
      cancelled = true
    }
  }, [stageRequest])

  const current = stageResult?.request === stageRequest ? stageResult : null
  const vocab = isStageScoped ? current?.words ?? stageRequest?.cached ?? EMPTY_WORDS : fullVocab
  const isLoading = isStageScoped ? !current && !stageRequest?.cached : fullLoading

  const upsertByStage = useCallback(
    async (words: WordEntry[]) => {
      if (!user || !words.length) return
      const stages = [...new Set(words.map((w) => w.stage).filter(Boolean))] as string[]
      clearCacheForStages(user.id, stages.map(stageKey))
      await upsertWordRows(user.id, words)
      invalidateSessionStore('word_entries')
      if (stageRequest) {
        const fresh = await fetchStageVocab(user.id, stageRequest.stage)
        setStageResult((prev) => prev?.request === stageRequest ? { request: stageRequest, words: fresh } : prev)
      } else {
        await reloadWordEntries(user.id)
      }
    },
    [user, stageRequest],
  )

  const saveWordKeywords = useCallback(async (changes: WordEntry[]) => {
    if (!user || !changes.length) return
    if (changes.length > UPSERT_CHUNK) throw new Error('一次最多保存 500 条释义')
    const rows = changes.map(word => {
      if (!word.id || word.catalogRevision == null) throw new Error('请刷新词库后重试')
      return { id: word.id, expected_revision: word.catalogRevision, keywords: word.keywords ?? null }
    })
    // Patch only the keywords, leaving the underlying course definition and spelling intact.
    await writePositions('save', rows)
    clearCacheForStages(user.id, [...new Set(changes.map(word => stageKey(word.stage)))])
    wordEntriesStore.invalidate(user.id)
    try {
      if (stageRequest) {
        const words = await fetchStageVocab(user.id, stageRequest.stage)
        setStageResult(prev => prev?.request === stageRequest ? { request: stageRequest, words } : prev)
      } else {
        await wordEntriesStore.ensureLoaded(user.id)
      }
    } catch {
      throw Object.assign(new Error('已保存，请刷新页面'), { code: 'CATALOG_RELOAD' })
    }
  }, [user, stageRequest])

  const addWords = useCallback(
    async (words: WordEntry[]) => {
      if (!user || !words.length) return
      await upsertWordRows(user.id, words)
      clearCacheForStages(user.id, [...new Set(words.map((w) => stageKey(w.stage)))])
      await reloadWordEntries(user.id)
    },
    [user],
  )

  const updateWord = useCallback(
    async (original: WordEntry, updated: WordEntry) => {
      if (!user) return
      if (!original.id || original.catalogRevision == null) {
        throw Object.assign(new Error('Missing vocabulary revision'), { code: '40001' })
      }
      await writePositions('save', [{
        ...toRow(user.id, updated),
        id: original.id,
        expected_revision: original.catalogRevision,
      }])
      clearCacheForStages(user.id, [stageKey(original.stage), stageKey(updated.stage)])
      // A correction can change the position ID, senses and spelling group.
      // Never combine the new text with the previous position's practice IDs.
      if (wordKey(original) !== wordKey(updated)) invalidateSessionStore('weekly_plans')
      wordEntriesStore.invalidate(user.id)
      try {
        await wordEntriesStore.ensureLoaded(user.id)
      } catch {
        throw Object.assign(new Error('Vocabulary saved but reload failed'), { code: 'CATALOG_RELOAD' })
      }
    },
    [user],
  )

  const deleteWord = useCallback(
    async (w: WordEntry) => {
      if (!user) return
      if (!w.id) throw new Error('Vocabulary position ID is required')
      try {
        await writePositions('archive', [{ id: w.id }])
        wordEntriesStore.patchSessionData(user.id, (prev) => prev.filter((x) => x.id !== w.id))
        clearCacheForStages(user.id, [stageKey(w.stage)])
        const remaining = wordEntriesStore.getSessionData(user.id) ?? []
        await archiveAdaptiveProgressForDeletedKeys(
          user.id,
          keysRemovedFromVocab([w], remaining),
        )
      } catch (err) {
        invalidateSessionStore('word_entries')
        await reloadWordEntries(user.id)
        throw err
      }
    },
    [user],
  )

  const deleteStage = useCallback(
    async (stage: string) => {
      if (!user || !stage) return
      const deleted = (wordEntriesStore.getSessionData(user.id) ?? []).filter(
        (x) => (x.stage ?? '') === stage,
      )
      try {
        await writePositions('archive_stage', [{ stage }])
        wordEntriesStore.patchSessionData(user.id, (prev) => prev.filter((x) => (x.stage ?? '') !== stage))
        clearCacheForStages(user.id, [stageKey(stage)])
        const remaining = wordEntriesStore.getSessionData(user.id) ?? []
        await archiveAdaptiveProgressForDeletedKeys(
          user.id,
          keysRemovedFromVocab(deleted, remaining),
        )
      } catch (err) {
        invalidateSessionStore('word_entries')
        await reloadWordEntries(user.id)
        throw err
      }
    },
    [user],
  )

  const renameStage = useCallback(
    async (oldStage: string, newStage: string) => {
      if (!user || !newStage.trim() || oldStage === newStage) return
      await writePositions('rename_stage', [{ stage: oldStage, next_stage: newStage.trim() }])
      clearCacheForStages(user.id, [stageKey(oldStage), stageKey(newStage)])
      wordEntriesStore.patchSessionData(user.id, (prev) => {
        return prev.map((x) =>
          (x.stage ?? '') === oldStage ? { ...x, stage: newStage } : x,
        )
      })
    },
    [user],
  )

  const error = isStageScoped ? current?.error ?? null : fullError
  const ready = !!user && !isLoading && !error && (!isStageScoped || !!current?.words)
  return { vocab, upsertByStage, saveWordKeywords, addWords, updateWord, deleteWord, deleteStage, renameStage, isLoading, ready, error }
}
