'use client'

import React, { createContext, useContext, useCallback, useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import type { WordMasteryInfo } from '@rosie/core'
import { useAuth } from '@rosie/core'
import { creditCharacters } from '../utils/chineseRewards'
import { useCharMastery, type CharMasteryMap, type CharMasteryResult } from '../hooks/useCharMastery'
import { useChineseCharData } from '../hooks/useChineseCharData'
import { useChineseWeeklyPlan } from '../hooks/useChineseWeeklyPlan'
import { useActiveChineseBook } from '../hooks/useActiveChineseBook'
import {
  useChineseWrong,
  type ChineseWrongItemType,
  type ChineseWrongKind,
  type ChineseWrongRow,
} from '../hooks/useChineseWrong'
import type { ChineseCharProfile, ChineseLessonRow, LessonCharGroup } from '../types/chineseCharData'
import type { CharTrack } from '../utils/chinese-helpers'
import {
  buildCharProfileMap,
  charKey,
  charFromKey,
  charKeyLookupAliases,
  masteryKey,
  normalizeMasteryMapForBook,
  parseBookSlug,
} from '../utils/chinese-helpers'
import type { ChineseBookSlug } from '../utils/chinese-books'
import { getChineseBook } from '../utils/chinese-books'
import type { ChineseWeeklyPlan, ChineseWeekDayProgress } from '../utils/chineseWeeklyPlan'

interface ChineseContextValue {
  reviewHolds: string[]
  bookSlug: ChineseBookSlug
  bookLabel: string
  charKeyForBook: (ch: string) => string
  user: User | null
  masteryMap: CharMasteryMap
  recordBatch: (results: CharMasteryResult[], reward?: 'session' | 'standalone') => void
  rewardChars: (results: CharMasteryResult[]) => void
  getMastery: (charKeyValue: string, track: CharTrack) => WordMasteryInfo
  weeklyPlan: ChineseWeeklyPlan | null
  allPlans: ChineseWeeklyPlan[]
  currentWeekStart: string | null
  defaultParams: {
    weekStartDay: number
    newRecognizePerDay: number
    newWritePerDay: number
  } | null
  savePlan: (plan: ChineseWeeklyPlan) => Promise<ChineseWeeklyPlan>
  generatePlan: (lessonKey?: string) => Promise<ChineseWeeklyPlan>
  updateDayProgress: (date: string, progress: ChineseWeekDayProgress) => Promise<void>
  isPlanLoading: boolean
  chars: ChineseCharProfile[]
  charByKey: Map<string, ChineseCharProfile>
  lessons: ChineseLessonRow[]
  lessonGroups: LessonCharGroup[]
  getCharProfile: (charKeyValue: string) => ChineseCharProfile | undefined
  isCharDataLoading: boolean
  charDataError: string | null
  isCharDataReady: boolean
  wrongRows: ChineseWrongRow[]
  unresolvedWrong: ChineseWrongRow[]
  addWrong: (itemKey: string, itemType: ChineseWrongItemType, wrongKind: ChineseWrongKind) => Promise<void>
  markWrongResolved: (itemKey: string, wrongKind: ChineseWrongKind) => Promise<void>
}

const ChineseContext = createContext<ChineseContextValue | null>(null)

export function ChineseProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth()
  const bookSlug = useActiveChineseBook()
  const bookMeta = getChineseBook(bookSlug)
  const { masteryMap, recordBatch: recordBatchRaw, getMastery } = useCharMastery(user)
  const {
    rows: wrongRows,
    unresolved: unresolvedWrong,
    addWrong,
    markResolved: markWrongResolved,
  } = useChineseWrong(user)
  const {
    chars,
    holds,
    lessons,
    lessonGroups,
    isLoading: isCharDataLoading,
    error: charDataError,
  } = useChineseCharData(user)
  const {
    weeklyPlan,
    allPlans,
    currentWeekStart,
    defaultParams,
    savePlan,
    generatePlan,
    updateDayProgress,
    isLoading: isPlanLoading,
  } = useChineseWeeklyPlan(user, lessonGroups, bookSlug)

  const bookFilter = useMemo(() => parseBookSlug(bookSlug), [bookSlug])

  const filteredLessons = useMemo(() => {
    if (!bookFilter) return lessons
    return lessons.filter(
      (l) => l.grade === bookFilter.grade && l.semester === bookFilter.semester,
    )
  }, [lessons, bookFilter])

  const filteredLessonKeys = useMemo(
    () => new Set(filteredLessons.map((l) => l.lessonKey)),
    [filteredLessons],
  )

  const filteredChars = useMemo(() => {
    if (!bookFilter) return chars
    return chars.filter(
      (c) => c.grade === bookFilter.grade && c.semester === bookFilter.semester,
    )
  }, [chars, bookFilter])

  const filteredLessonGroups = useMemo(
    () =>
      lessonGroups.filter((g) => filteredLessonKeys.has(g.lessonKey)),
    [lessonGroups, filteredLessonKeys],
  )

  const filteredCharByKey = useMemo(
    () => buildCharProfileMap(filteredChars, bookSlug),
    [filteredChars, bookSlug],
  )

  const masteryMapForBook = useMemo(
    () => normalizeMasteryMapForBook(masteryMap, bookSlug),
    [masteryMap, bookSlug],
  )

  const charKeyForBook = useCallback((ch: string) => charKey(ch, bookSlug), [bookSlug])

  const getFilteredCharProfile = useCallback(
    (charKeyValue: string) => {
      for (const alias of charKeyLookupAliases(charKeyValue, bookSlug)) {
        const profile = filteredCharByKey.get(alias)
        if (profile) return profile
      }
      return undefined
    },
    [filteredCharByKey, bookSlug],
  )

  const rewardChars = useCallback((results: CharMasteryResult[]) => {
    const keys = results.filter(r => r.correct).map(r => r.track + ':' + charFromKey(r.charKey))
    if (!user || !keys.length) return
    void creditCharacters(user.id, bookSlug, keys).catch(error => console.error('[chinese] 单字奖励保存失败', error))
  }, [user, bookSlug])

  const recordBatch = useCallback(
    (results: CharMasteryResult[], reward: 'session' | 'standalone' = 'standalone') => {
      if (reward === 'standalone') rewardChars(results)
      recordBatchRaw(results)
      for (const r of results) {
        const key = masteryKey(r.charKey, r.track)
        if (r.correct) void markWrongResolved(key, r.track === 'write' ? 'stroke' : 'pinyin')
        else void addWrong(key, 'char', r.track === 'write' ? 'stroke' : 'pinyin')
      }
    },
    [recordBatchRaw, addWrong, markWrongResolved, rewardChars],
  )

  return (
    <ChineseContext.Provider
      value={{
        reviewHolds: holds[bookSlug] ?? NO_HOLDS,
        bookSlug,
        bookLabel: bookMeta?.label ?? bookSlug,
        charKeyForBook,
        user,
        masteryMap: masteryMapForBook,
        recordBatch, rewardChars,
        getMastery,
        weeklyPlan,
        allPlans,
        currentWeekStart,
        defaultParams,
        savePlan,
        generatePlan,
        updateDayProgress,
        isPlanLoading,
        chars: filteredChars,
        charByKey: filteredCharByKey,
        lessons: filteredLessons,
        lessonGroups: filteredLessonGroups,
        getCharProfile: getFilteredCharProfile,
        isCharDataLoading,
        charDataError,
        isCharDataReady: filteredChars.length > 0 && filteredLessonGroups.length > 0,
        wrongRows,
        unresolvedWrong,
        addWrong,
        markWrongResolved,
      }}
    >
      {children}
    </ChineseContext.Provider>
  )
}

export function useOptionalChineseContext() {
  return useContext(ChineseContext)
}

export function useChineseContext() {
  const ctx = useOptionalChineseContext()
  if (!ctx) throw new Error('useChineseContext must be used within ChineseProvider')
  return ctx
}

const NO_HOLDS: string[] = []
