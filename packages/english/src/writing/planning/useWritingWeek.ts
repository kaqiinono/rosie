'use client'

import { useEffect, useState } from 'react'
import { calendarDayDiff } from '@rosie/core/calendar'
import { readLessonDates, readPlan } from './plans'
import { writingMonday, type WritingPlan } from './week'

interface WeekResult {
  key: string
  plan: WritingPlan | null
  dates: string[]
  failed: boolean
}

export function useWritingWeek(owner: string, date: string, view: 'editor' | 'workspace' | 'dashboard' = 'editor') {
  const monday = writingMonday(date)
  const dayIndex = view === 'dashboard' ? calendarDayDiff(monday, date) : null
  const key = [owner, monday, dayIndex].join('/')
  const [result, setResult] = useState<WeekResult>()
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let request = 0
    async function load() {
      const current = ++request
      try {
        const plan = await readPlan(owner, monday)
        if (current !== request) return
        const dates = dayIndex !== null && plan?.goals[dayIndex]
          ? await readLessonDates(owner, plan.grade) : []
        if (current === request) setResult({ key, plan, dates, failed: false })
      } catch {
        if (current === request) setResult({ key, plan: null, dates: [], failed: true })
      }
    }
    void load()
    // Only the settings form holds unsaved plan edits.
    if (view !== 'editor') window.addEventListener('focus', load)
    return () => {
      request++
      window.removeEventListener('focus', load)
    }
  }, [key, owner, monday, dayIndex, attempt, view])

  return {
    week: result?.key === key ? result : undefined,
    reload() {
      setResult(undefined)
      setAttempt(value => value + 1)
    },
  }
}
