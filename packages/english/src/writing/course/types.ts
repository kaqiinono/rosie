import type { Genre, Grade } from '../types'
import type { CoachRecord } from '../coach/types'

export type CourseGrade = Grade

export interface CourseCheck {
  source: string
  genre: Genre
  title: string
  prompt: string
  goal: string
  plan: string[]
  revise: string[]
}
export const dayKinds = {
  note: '想一想',
  write: '写正文',
  revise: '改内容',
  edit: '校对',
  reflect: '记一记',
}
export type DayKind = keyof typeof dayKinds
export type CourseDay = [
  title: string, tip: string, prompt: string, kind: DayKind, lookBack?: 'earlyWork' | 'previousNote',
]

export interface CourseWeek {
  title: string
  pages: string
  genre: Genre | null
  project: string
  /** Some weekly texts are source material for the assignment, not worked examples. */
  reading?: string
  model: string
  notice: string
  days: [CourseDay, CourseDay, CourseDay, CourseDay, CourseDay]
}

export type Warmup = [
  source: string, question: string, options: [string, string, string], correct: number, why: string,
]

/** Consecutive weeks can build a single manuscript. Week numbers are one-based. */
export interface CourseProject {
  grade: CourseGrade
  firstWeek: number
  weeks: (CourseWeek & { warmup: Warmup })[]
}

export interface CourseJournal {
  response: string
  coach?: Record<number, CoachRecord>
  // Local week index → submitted choices, keeping the first attempt on retry.
  choices: Record<number, number[]>
  examples: number[]
  materialViews?: number[]
  // Day index → saved text at the end of that day, even if the text later changes.
  entries: string[]
}
