'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import type { WordEntry } from '@rosie/core'
import { readEnglishPlanLevels } from '../utils/englishPlanLevels'
import type { PlanLevelMap } from '../utils/planQuestionPairs'

/** The editor and its schedule preview must use the same learner's level snapshot. */
export function usePlanEditorLevels(owner: string | undefined, vocab: WordEntry[], entries = vocab) {
  const [attempt, setAttempt] = useState(0)
  const request = useMemo(() => owner && entries.length ? { owner, vocab, entries, attempt } : null,
    [owner, vocab, entries, attempt])
  const [snapshot, setSnapshot] = useState<{ request: typeof request; levels: PlanLevelMap | null }>()

  useEffect(() => {
    if (!request) return
    let active = true
    void readEnglishPlanLevels(request.owner, request.entries, request.vocab).then(
      levels => { if (active) setSnapshot({ request, levels }) },
      () => { if (active) setSnapshot({ request, levels: null }) },
    )
    return () => { active = false }
  }, [request])

  const retry = useCallback(() => setAttempt(n => n + 1), [])
  return { levels: snapshot?.request === request ? snapshot?.levels : undefined, retry }
}
