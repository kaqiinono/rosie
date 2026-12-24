'use client'

import { useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '@rosie/core'
import type { StarSource } from './star-types'

/** Only a new, confirmed credit contributes to session totals and celebrations. */
export function useStarEarning(user: User | null) {
  const recordPracticeReward = useCallback(
    async (source: StarSource, amount: number, operationId?: string): Promise<'added' | 'replayed' | 'failed'> => {
      if (!user || !Number.isSafeInteger(amount) || amount <= 0) return 'failed'
      try {
        const { data, error } = await supabase.rpc('earn_practice_elements', {
          p_operation: operationId ?? crypto.randomUUID(),
          p_source: source,
          p_amount: amount,
        })
        if (error) throw error
        return data === true ? 'added' : data === false ? 'replayed' : 'failed'
      } catch (error) {
        console.error('[rewards] credit failed', { source, amount, error })
        return 'failed'
      }
    },
    [user],
  )
  const earnStars = useCallback(
    async (source: StarSource, amount: number, operationId?: string) =>
      (await recordPracticeReward(source, amount, operationId)) === 'added',
    [recordPracticeReward],
  )
  return { earnStars, recordPracticeReward }
}
