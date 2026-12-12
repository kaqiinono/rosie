'use client'

import { useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { createMasteryPersistence, todayStr, type WordMasteryInfo } from '@rosie/core'
import { masteryKey } from '../utils/chinese-helpers'
import type { CharTrack } from '../utils/chinese-helpers'

export type CharMasteryMap = Record<string, WordMasteryInfo>

export interface CharMasteryResult {
  charKey: string
  track: CharTrack
  correct: boolean
  answeredAt?: string
}

const mastery = createMasteryPersistence({
  storeKey: 'chinese_char_mastery',
  table: 'chinese_char_mastery',
  keys: ['char_key', 'track'],
  keyOf: row => masteryKey(row.char_key, row.track as CharTrack),
  history: true,
})
export const chineseCharMasteryStore = mastery.store

export function useCharMastery(user: User | null) {
  const { data: masteryMap, isLoading, error } = chineseCharMasteryStore.useSessionData(user)

  const recordBatch = useCallback(
    (results: CharMasteryResult[]) => {
      if (!user || !results.length) return
      const answers = results.map(({ charKey, track, correct, answeredAt }) => ({
        fields: { char_key: charKey, track }, correct, answeredAt,
      }))
      void mastery.record(user.id, todayStr(), answers)
        .catch(error => console.error('[chinese_char_mastery] save failed', error))
    },
    [user],
  )

  const getMastery = useCallback(
    (charKeyValue: string, track: CharTrack): WordMasteryInfo => {
      return masteryMap[masteryKey(charKeyValue, track)] ?? { correct: 0, incorrect: 0, lastSeen: '' }
    },
    [masteryMap],
  )

  return { masteryMap, recordBatch, getMastery, isLoading, error }
}
