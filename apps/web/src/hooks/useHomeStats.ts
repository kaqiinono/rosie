'use client'

import { useEffect, useMemo, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { allMathProblemStats } from '@rosie/math/utils/grade-stats'
import { homeRecognitionStats } from '@/lib/home-study-progress'
import { useMathPracticeStats } from '@rosie/math-kit/hooks/useMathPracticeStats'
import { useMathWrong } from '@rosie/math-kit/hooks/useMathWrong'
import { useWordMastery } from '@rosie/english'
import { useEnglishWrong } from '@rosie/english'
import { useCharMastery, useChineseCharData, useChineseWrong } from '@rosie/chinese'
import { useCalcMistakes } from '@rosie/calc'
import { useCalcPracticeStats } from '@rosie/calc'

export type HomeStats = {
  mathPracticed: number
  mathTotal: number
  englishPracticed: number
  chineseRecognized: number
  chineseRecognizeTotal: number
  calcTotal: number
  calcPracticeDays: number
  mistakesUnresolved: number
}

const EMPTY_STATS: HomeStats = {
  mathPracticed: 0,
  mathTotal: 0,
  englishPracticed: 0,
  chineseRecognized: 0,
  chineseRecognizeTotal: 0,
  calcTotal: 0,
  calcPracticeDays: 0,
  mistakesUnresolved: 0,
}

function countUnresolved(rows: { resolved?: boolean | null }[]): number {
  return rows.filter((r) => !(r.resolved ?? false)).length
}

/**
 * Homepage learning-overview stats.
 * Pass `user` only after the overview panel is near the viewport so cold
 * loads skip math practice stats / word_mastery / wrong-book fetches.
 */
export function useHomeStats(user: User | null) {
  const { practiceCount, isLoading: mathLoading } = useMathPracticeStats(user)
  const { masteryMap, isLoading: wmLoading } = useWordMastery(user)
  const { masteryMap: chineseMastery, isLoading: cmLoading } = useCharMastery(user)
  const { lessonChars, isLoading: charsLoading } = useChineseCharData(user)
  const { totalProblems, practiceDays, isLoading: calcLoading } = useCalcPracticeStats(user)

  const [mistakesEnabled, setMistakesEnabled] = useState(false)

  useEffect(() => {
    if (!user) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMistakesEnabled(false)
      return
    }
    let cancelled = false
    const run = () => {
      if (!cancelled) setMistakesEnabled(true)
    }
    // Wrong-book counts are lower priority than practiced/total counts.
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      const id = window.requestIdleCallback(run, { timeout: 2500 })
      return () => {
        cancelled = true
        window.cancelIdleCallback(id)
      }
    }
    const t = setTimeout(run, 400)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [user])

  const mistakeUser = mistakesEnabled ? user : null
  const { rows: mathWrong, isLoading: mwLoading } = useMathWrong(mistakeUser)
  const { mistakes: calcMistakes, isLoading: cmistLoading } = useCalcMistakes(mistakeUser, {
    loadProblemState: false,
  })
  const { rows: englishWrong, isLoading: ewLoading } = useEnglishWrong(mistakeUser)
  const { unresolved: chineseWrong, isLoading: cwLoading } = useChineseWrong(mistakeUser)
  const mistakesLoading = !!user && (!mistakesEnabled || mwLoading || cmistLoading || ewLoading || cwLoading)

  const isLoading =
    user !== null &&
    (mathLoading || wmLoading || cmLoading || charsLoading || calcLoading)

  const stats = useMemo((): HomeStats => {
    if (!user) return EMPTY_STATS

    const { practiced: mathPracticed, total: mathTotal } = allMathProblemStats(practiceCount)

    let englishPracticed = 0
    for (const row of Object.values(masteryMap)) {
      const attempts = (row.correct ?? 0) + (row.incorrect ?? 0)
      if (attempts > 0 || row.lastSeen) englishPracticed++
    }

    return {
      mathPracticed,
      mathTotal,
      englishPracticed,
      ...homeRecognitionStats(lessonChars, chineseMastery),
      calcTotal: totalProblems,
      calcPracticeDays: practiceDays,
      mistakesUnresolved:
        mistakesLoading
          ? 0
          : countUnresolved(mathWrong) +
            countUnresolved(calcMistakes) +
            countUnresolved(englishWrong) + chineseWrong.length,
    }
  }, [
    user,
    practiceCount,
    masteryMap,
    chineseMastery,
    totalProblems,
    practiceDays,
    lessonChars,
    mistakesLoading,
    chineseWrong,
    mathWrong,
    calcMistakes,
    englishWrong,
  ])

  return { stats, isLoading, mistakesLoading }
}
