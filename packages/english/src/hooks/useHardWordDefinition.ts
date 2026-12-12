'use client'

import { useEffect } from 'react'
import { createUserSessionStore, supabase, useAuth, type WordEntry } from '@rosie/core'
import { acceptedSpellings } from '../utils/english-helpers'
import { hardWordKey } from '../utils/hard-words'
import { lookupStoryCardWord, type StoryCardDefinition } from '../utils/story-dictionary'

type DefinitionRow = {
  term_key: string
  ipa: string | null
  part_of_speech: string | null
  meaning_en: string | null
  meaning_cn: string | null
  generated: boolean
}

type Lookup = {
  definition?: StoryCardDefinition | null
  loading?: boolean
  error?: string
  unsaved?: boolean
}

const table = 'english_hard_word_definitions'
const definitions = createUserSessionStore<Map<string, Lookup>>(table, {
  empty: new Map(),
  async fetch(userId) {
    const entries = new Map<string, Lookup>()
    const limit = 500
    for (let offset = 0; ; offset += limit) {
      const { data, error } = await supabase.from(table)
        .select('term_key,ipa,part_of_speech,meaning_en,meaning_cn,generated')
        .eq('user_id', userId).order('term_key').range(offset, offset + limit - 1)
        .abortSignal(AbortSignal.timeout(12_000)).returns<DefinitionRow[]>()
      if (error) throw error
      for (const row of data) {
        entries.set(row.term_key, { definition: {
          ipa: row.ipa ?? undefined, partOfSpeech: row.part_of_speech ?? undefined,
          meaningEn: row.meaning_en ?? undefined, meaningCn: row.meaning_cn ?? undefined,
          generated: row.generated,
        } })
      }
      if (data.length < limit) return entries
    }
  },
})

function complete(value?: StoryCardDefinition | null) {
  return Boolean(value?.ipa && value.meaningCn && value.meaningEn)
}

function combine(primary: StoryCardDefinition, fallback?: StoryCardDefinition | null): StoryCardDefinition {
  return {
    ipa: primary.ipa || fallback?.ipa,
    partOfSpeech: primary.partOfSpeech || fallback?.partOfSpeech,
    meaningEn: primary.meaningEn || fallback?.meaningEn,
    meaningCn: primary.meaningCn || fallback?.meaningCn,
    generated: primary.generated || ((!primary.meaningEn || !primary.meaningCn) && fallback?.generated),
  }
}

async function loadTerm(userId: string, key: string, retry = false) {
  const entries = definitions.getSessionData(userId)
  const previous = entries?.get(key)
  if (!entries || previous?.loading || (previous && !retry)) return

  // Publish the pending state before any await so a card, popup and answer
  // showing the same term can share both the lookup and the write.
  const pending: Lookup = { definition: previous?.definition, loading: true }
  definitions.patchSessionData(userId, current => new Map(current).set(key, pending))
  function finish(result: Lookup) {
    if (definitions.getSessionData(userId)?.get(key) !== pending) return
    definitions.patchSessionData(userId, current => new Map(current).set(key, result))
  }

  let definition = previous?.definition
  if (!previous?.unsaved) {
    // Allow for one rate-limit window before the dictionary request.
    const found = await lookupStoryCardWord('en', key, AbortSignal.timeout(80_000), userId).catch(() => null)
    if (!found?.meaningCn && !found?.meaningEn) {
      finish({ definition: definition ?? null, error: '暂未查到完整释义' })
      return
    }
    definition = combine(found, definition)
  }
  if (!definition || definitions.getSessionData(userId)?.get(key) !== pending) return
  const record = {
    user_id: userId, term_key: key,
    ipa: definition.ipa || null, part_of_speech: definition.partOfSpeech || null,
    meaning_en: definition.meaningEn || null, meaning_cn: definition.meaningCn || null,
    generated: Boolean(definition.generated),
  }
  try {
    const { error } = await supabase.from(table).upsert(record, {
      onConflict: 'user_id,term_key', ignoreDuplicates: !complete(definition),
    }).abortSignal(AbortSignal.timeout(12_000))
    if (error) throw error
    finish({ definition })
  } catch {
    finish({ definition, unsaved: true, error: '释义尚未保存' })
  }
}

export function useHardWordDefinition(term: string, enabled: boolean, entry?: WordEntry) {
  const { user } = useAuth()
  const local = entry && {
    ipa: entry.ipa?.trim(), partOfSpeech: entry.partOfSpeech?.join(' / '),
    meaningEn: entry.explanation?.trim(), meaningCn: entry.chineseDef?.trim(),
  }
  const key = hardWordKey(entry ? (acceptedSpellings(entry)[0] ?? term) : term)
  const owner = enabled && key && !complete(local) ? user : null
  const userId = owner?.id
  const { data, error, isLoading } = definitions.useSessionData(owner)
  const lookup = data.get(key)

  useEffect(() => {
    if (userId && !isLoading && !error && !lookup) void loadTerm(userId, key)
  }, [userId, key, isLoading, error, lookup])

  return {
    definition: local ? combine(local, lookup?.definition) : lookup?.definition,
    loading: Boolean(userId && !error && (isLoading || !lookup || lookup.loading)),
    error: error ? '暂时无法读取释义' : lookup?.error ?? null,
    retry() {
      if (!userId) return
      if (error) void definitions.ensureLoaded(userId).catch(() => undefined)
      else void loadTerm(userId, key, true)
    },
  }
}
