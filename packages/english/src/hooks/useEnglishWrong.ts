'use client'

import { useCallback, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, supabase } from '@rosie/core'

export type EnglishWrongRow = {
  wordKey: string
  addedAt: string
  resolved: boolean
  resolvedAt: string | null
}

function parseRows(
  data: {
    word_key: string
    added_at?: string
    resolved?: boolean
    resolved_at?: string | null
  }[],
): EnglishWrongRow[] {
  return data.map((r) => ({
    wordKey: r.word_key,
    addedAt: r.added_at ?? '',
    resolved: r.resolved ?? false,
    resolvedAt: r.resolved_at ?? null,
  }))
}

async function fetchEnglishWrong(userId: string, legacy = false): Promise<EnglishWrongRow[]> {
  const rows: EnglishWrongRow[] = []
  const pageSize = 500
  let total: number | null = null
  for (;;) {
    const offset = rows.length
    const table = supabase.from('english_wrong')
    const options = offset ? {} : { count: 'exact' as const }
    const query = legacy
      ? table.select('word_key, added_at', options)
      : table.select('word_key, added_at, resolved, resolved_at', options)
    const { data, count, error } = await query
      .eq('user_id', userId)
      .order('added_at', { ascending: false })
      .order('word_key')
      .range(offset, offset + pageSize - 1)
    if (error) {
      if (!legacy && (error.code === '42703' || error.code === 'PGRST204')) {
        return fetchEnglishWrong(userId, true)
      }
      throw error
    }
    total ??= count ?? null
    if (!data.length && total !== null && offset < total) throw new Error('Incomplete English wrong-word rows')
    rows.push(...parseRows(data))
    if (total === null ? data.length < pageSize : rows.length >= total) return rows
  }
}

export const englishWrongStore = createUserSessionStore<EnglishWrongRow[]>('english_wrong', {
  fetch: fetchEnglishWrong,
  empty: [],
})

export function useEnglishWrong(user: User | null) {
  const { data: rows, isLoading, error } = englishWrongStore.useSessionData(user)

  const wrongKeys = useMemo(
    () => new Set(rows.filter((r) => !r.resolved).map((r) => r.wordKey)),
    [rows],
  )

  const load = useCallback(async () => {
    if (!user) return
    englishWrongStore.invalidate(user.id)
    await englishWrongStore.ensureLoaded(user.id).catch(() => undefined)
  }, [user])

  const addWrong = useCallback(
    async (wordKeyValue: string) => {
      if (!user) return
      const now = new Date().toISOString()
      englishWrongStore.patchSessionData(user.id, (prev) => {
        const existing = prev.find((r) => r.wordKey === wordKeyValue)
        if (existing && !existing.resolved) return prev
        const next = prev.filter((r) => r.wordKey !== wordKeyValue)
        return [
          { wordKey: wordKeyValue, addedAt: now, resolved: false, resolvedAt: null },
          ...next,
        ]
      })
      const { error } = await supabase.from('english_wrong').upsert(
        { user_id: user.id, word_key: wordKeyValue, resolved: false, resolved_at: null },
        { onConflict: 'user_id,word_key' },
      )
      if (error) await englishWrongStore.refreshInBackground(user.id).catch(() => undefined)
    },
    [user],
  )

  const markResolved = useCallback(
    async (wordKeyValue: string) => {
      if (!user) return
      const now = new Date().toISOString()
      englishWrongStore.patchSessionData(user.id, (prev) => {
        const existing = prev.find((r) => r.wordKey === wordKeyValue)
        if (!existing || existing.resolved) return prev
        return prev.map((r) =>
          r.wordKey === wordKeyValue ? { ...r, resolved: true, resolvedAt: now } : r,
        )
      })
      const { error } = await supabase
        .from('english_wrong')
        .update({ resolved: true, resolved_at: now })
        .eq('user_id', user.id)
        .eq('word_key', wordKeyValue)
      if (error) await englishWrongStore.refreshInBackground(user.id).catch(() => undefined)
    },
    [user],
  )

  const removeWrong = useCallback(
    async (wordKeyValue: string) => {
      if (!user) return
      const { error } = await supabase
        .from('english_wrong')
        .delete()
        .eq('user_id', user.id)
        .eq('word_key', wordKeyValue)
      if (error) throw error
      englishWrongStore.patchSessionData(user.id, (prev) =>
        prev.filter((r) => r.wordKey !== wordKeyValue),
      )
    },
    [user],
  )

  return { rows, wrongKeys, addWrong, markResolved, removeWrong, refetch: load, isLoading, error }
}
