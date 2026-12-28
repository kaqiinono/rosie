'use client'

import { useEffect, useRef, useState } from 'react'
import { PracticeCompanion, usePracticePulse } from '@rosie/ui'
import type { Problem } from '@rosie/core'
import { canTeachProblem } from '../../utils/teachable-problem'

type Listener = (id: string, correct: boolean) => void
const listeners = new Set<Listener>()
export function reportMathResult(id: string, correct: boolean) {
  for (const notify of listeners) notify(id,correct)
}

export function MathCompanion({ problem, summary, silent }: { problem: Problem; summary?: boolean; silent?: boolean }) {
  const id = problem.id
  const { pulse,respond } = usePracticePulse()
  const missed = useRef(new Set<string>())
  const [solved,setSolved] = useState('')
  useEffect(() => {
    const receive: Listener = (key,correct) => {
      if (key !== id) return
      respond(correct,missed.current.has(key))
      if (correct) missed.current.delete(key)
      else missed.current.add(key)
      setSolved(correct ? key : '')
    }
    listeners.add(receive)
    return () => { listeners.delete(receive) }
  },[id,respond])
  return <PracticeCompanion subject="math" compact track="math" pulse={pulse} summary={summary} silent={silent}
    teachingTarget={!silent && solved === id && canTeachProblem(problem) ? id : undefined} />
}
