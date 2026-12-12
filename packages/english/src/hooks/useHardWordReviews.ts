'use client'

import { useEffect, useState } from 'react'
import { supabase, withAbortTimeout } from '@rosie/core'
import { englishPlanToday } from '../utils/englishPlanDate'
import type { HardReviewProgress } from '../utils/hard-word-review'

async function loadProgress(userId: string, signal: AbortSignal) {
  const progress = new Map<string, HardReviewProgress>()
  const limit = 500
  for (let from = 0; ; from += limit) {
    const { data, error } = await supabase.from('english_hard_word_reviews')
      .select('term_key,reviewed_on,due_on,streak,independent')
      .eq('user_id', userId).order('term_key').range(from, from + limit - 1)
      .abortSignal(signal).returns<HardReviewProgress[]>()
    if (error) throw error
    for (const row of data) progress.set(row.term_key, row)
    if (data.length < limit) return progress
  }
}

// Mounted inside the account-keyed notebook. Reload on return from another
// device, preserving any answers committed while the read was in flight.
export function useHardWordReviews(userId: string) {
  const [progress, setProgress] = useState<Map<string, HardReviewProgress>>()
  const [failed, setFailed] = useState(false)
  const [today, setToday] = useState(englishPlanToday)
  const [revision, setRevision] = useState(0)

  useEffect(() => {
    let request: AbortController | undefined
    function reload() {
      if (document.hidden) return
      setToday(englishPlanToday())
      request?.abort()
      request = new AbortController()
      const { signal } = request
      void withAbortTimeout(signal, 15_000, requestSignal => loadProgress(userId, requestSignal)).then(rows => {
        if (signal.aborted) return
        setFailed(false)
        setProgress(current => {
          if (!current) return rows
          const merged = new Map(rows)
          for (const [key, record] of current) {
            if ((rows.get(key)?.reviewed_on ?? '') < record.reviewed_on) merged.set(key, record)
          }
          return merged
        })
      }).catch(() => { if (!signal.aborted) setFailed(true) })
    }
    reload()
    document.addEventListener('visibilitychange', reload)
    const tick = window.setInterval(() => setToday(englishPlanToday()), 60_000)
    return () => {
      request?.abort()
      window.clearInterval(tick)
      document.removeEventListener('visibilitychange', reload)
    }
  }, [userId, revision])

  async function save(termKey: string, independent: boolean) {
    const { data, error } = await supabase.rpc('review_english_hard_word', {
      p_user_id: userId, p_term_key: termKey, p_independent: independent,
    }).abortSignal(AbortSignal.timeout(12_000)).single<HardReviewProgress>()
    if (error) throw error
    setProgress(current => new Map(current).set(data.term_key, data))
    setToday(englishPlanToday())
    return data
  }

  function retry() {
    setFailed(false)
    setRevision(value => value + 1)
  }

  return { progress, today, failed, retry, save }
}
