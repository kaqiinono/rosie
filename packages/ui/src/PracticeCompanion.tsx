'use client'

import type { GainChannel } from '@rosie/rewards/practice-gains'
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { nextPulse, type CompanionSubject, type PracticePulse } from '@rosie/core/companion'

export type CompanionProps = {
  subject: CompanionSubject
  summary?: boolean
  track?: GainChannel | readonly GainChannel[]
  pulse?: PracticePulse
  silent?: boolean
  compact?: boolean
  sessionStars?: number
  sessionMoons?: number
  amount?: number
  talent?: boolean
  teachingTarget?: string
}

const slots = createContext<((props: CompanionProps) => ReactNode) | null>(null)
export const PracticeCompanionProvider = slots.Provider
export function PracticeCompanion(props: CompanionProps) {
  const renderCompanion = useContext(slots)
  return renderCompanion?.(props) ?? null
}

const initial: PracticePulse = { signal:'practice_started', streak:0, serial:0 }
export function usePracticePulse() {
  const [pulse,setPulse] = useState(initial)
  const respond = useCallback((correct: boolean, retry = false) => {
    setPulse(old => nextPulse(old,correct,retry))
  },[])
  const reset = useCallback(() => setPulse(initial),[])
  return { pulse, respond, reset }
}
