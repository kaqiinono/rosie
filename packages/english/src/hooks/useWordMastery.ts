'use client'

import { useCallback, useEffect } from 'react'
import type { User } from '@supabase/supabase-js'
import {
  createMasteryPersistence,
  getWordMasteryLevel,
  refreshSessionStore,
  supabase,
  todayStr,
  type WordEntry,
  type WordMasteryInfo,
  type WordPracticeResult,
} from '@rosie/core'
import { wordKey } from '../utils/english-helpers'
import { createVocabularyEvidenceQueue } from '../utils/vocabularyEvidenceQueue'

const mastery = createMasteryPersistence({
  storeKey: 'word_mastery',
  table: 'word_mastery',
  keys: ['word_key'],
  keyOf: row => row.word_key,
  history: true,
  overlay: 'vocabulary_mastery_overlay',
})
export const wordMasteryStore = mastery.store

const submitVocabularyEvidence = createVocabularyEvidenceQueue(async (owner, attempts) => {
  const { error } = await supabase.rpc('record_vocabulary_practice', { p_user_id: owner, p_attempts: attempts })
  if (error) throw error
}, owner => refreshSessionStore(wordMasteryStore.storeKey, owner))

export function useWordMastery(user: User | null) {
  const { data: masteryMap, isLoading, error } = wordMasteryStore.useSessionData(user)
  const userId = user?.id
  useEffect(() => {
    if (!userId) return
    const retryPending = () => submitVocabularyEvidence(userId, [])
    retryPending()
    window.addEventListener('online', retryPending)
    return () => window.removeEventListener('online', retryPending)
  }, [userId])

  const recordBatch = useCallback(
    (results: WordPracticeResult[]) => {
      if (!user || !results.length) return
      const evidence = results.flatMap(result => result.evidence ? [result.evidence] : [])
      if (evidence.length) submitVocabularyEvidence(user.id, evidence)
      const legacy = results.flatMap(({ entry, correct, answeredAt, evidence }) =>
        evidence ? [] : [{ fields: { word_key: wordKey(entry) }, correct, answeredAt }])
      void mastery.record(user.id, todayStr(), legacy)
        .catch(error => console.error('[word_mastery] save failed', error))
    },
    [user],
  )

  const recordRecallAttempt = useCallback(
    (entry: WordEntry, correct: boolean) => {
      if (!user) return
      const answeredAt = new Date().toISOString()
      if (entry.id && entry.practiceSenseId) {
        submitVocabularyEvidence(user.id, [{
          id: crypto.randomUUID(),
          answeredAt,
          wordEntryId: entry.id,
          targetId: entry.practiceSenseId,
          skill: 'meaning',
          correct,
          independent: true,
        }])
        return
      }
      void mastery.record(user.id, todayStr(), [
        { fields: { word_key: wordKey(entry) }, correct, source: 'recall', answeredAt },
      ]).catch(error => console.error('[word_mastery] recall save failed', error))
    },
    [user],
  )

  const getMastery = useCallback(
    (entry: WordEntry): WordMasteryInfo => {
      return masteryMap[wordKey(entry)] ?? { correct: 0, incorrect: 0, lastSeen: '' }
    },
    [masteryMap],
  )

  const isMastered = useCallback(
    (entry: WordEntry): boolean => {
      return getWordMasteryLevel(getMastery(entry).correct) === 3
    },
    [getMastery],
  )

  return { masteryMap, recordBatch, recordRecallAttempt, getMastery, isMastered, isLoading, error }
}
