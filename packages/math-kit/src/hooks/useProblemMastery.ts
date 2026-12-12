'use client'

import { useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { createMasteryPersistence, todayStr } from '@rosie/core'

const mastery = createMasteryPersistence({
  storeKey: 'math_problem_mastery',
  table: 'problem_mastery',
  keys: ['problem_key'],
  keyOf: row => row.problem_key,
})
export const mathProblemMasteryStore = mastery.store

export function useProblemMastery(user: User | null) {
  const { data: masteryMap, isLoading, error } = mathProblemMasteryStore.useSessionData(user)

  const recordProblemResult = useCallback(
    (key: string, correct: boolean) => {
      if (!user) return
      return mastery.record(user.id, todayStr(), [{ fields: { problem_key: key }, correct }])
        .catch(error => console.error('[problem_mastery] save failed', error))
    },
    [user],
  )

  return { masteryMap, recordProblemResult, isLoading, error }
}
