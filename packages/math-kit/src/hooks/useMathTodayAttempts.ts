'use client'

import { useMemo } from 'react'
import type { User } from '@supabase/supabase-js'
import { businessDate, businessDayRange, createTodaySessionStore, supabase, useTodayStr } from '@rosie/core'
import type { MathPracticeAttemptRow } from '@rosie/math-kit/hooks/math-scratch-types'

type AttemptDbRow = {
  id: string
  user_id: string
  problem_id: string
  lesson_id: string
  section: string
  paper_id: string | null
  status?: string | null
  correct: boolean | null
  draft_id: string | null
  objects?: unknown
  answer_snapshot: unknown | null
  attempted_at: string
  record_origin?: string | null
}

function parseObjects(raw: unknown): MathPracticeAttemptRow['objects'] {
  if (!Array.isArray(raw)) return []
  return raw as MathPracticeAttemptRow['objects']
}

function rowToAttempt(r: AttemptDbRow): MathPracticeAttemptRow {
  return {
    id: r.id,
    userId: r.user_id,
    problemId: r.problem_id,
    lessonId: r.lesson_id,
    section: r.section,
    paperId: r.paper_id,
    status: r.status === 'in_progress' ? 'in_progress' : 'completed',
    correct: r.correct,
    draftId: r.draft_id,
    objects: parseObjects(r.objects),
    answerSnapshot: r.answer_snapshot,
    attemptedAt: r.attempted_at,
    recordOrigin: r.record_origin === 'math_solved_backfill' ? 'math_solved_backfill' : 'native',
  }
}

async function fetchMathTodayAttempts(userId: string, today: string): Promise<MathPracticeAttemptRow[]> {
  const { start, end } = businessDayRange(today)
  const rows: AttemptDbRow[] = []
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await supabase
      .from('math_practice_attempts')
      .select(
        'id,user_id,problem_id,lesson_id,section,paper_id,status,correct,draft_id,objects,answer_snapshot,attempted_at,record_origin',
      )
      .eq('user_id', userId)
      .eq('status', 'completed')
      .eq('record_origin', 'native')
      .gte('attempted_at', start)
      .lt('attempted_at', end)
      .order('attempted_at', { ascending: false })
      .order('id')
      .range(offset, offset + 499)
    if (error) throw error
    rows.push(...((data ?? []) as AttemptDbRow[]))
    if (!data || data.length < 500) break
  }
  return rows.map(rowToAttempt)
}

export const mathTodayAttemptsStore = createTodaySessionStore<MathPracticeAttemptRow[]>(
  'math_practice_attempts_today',
  [], fetchMathTodayAttempts,
)

export function useMathTodayAttempts(user: User | null) {
  const { data: attempts, isLoading } = mathTodayAttemptsStore.useSessionData(user)
  const today = useTodayStr()
  const todayAttempts = useMemo(
    () => attempts.filter((a) => businessDate(a.attemptedAt) === today),
    [attempts, today],
  )
  return { attempts: todayAttempts, isLoading }
}
