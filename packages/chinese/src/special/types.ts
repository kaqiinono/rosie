import type { SpecialKind, SpecialQuestion } from './bank'
import type { WritingAid } from '../types/chineseCharData'

export const specialKindLabels: Record<SpecialKind, string> = {
  pinyin: '看拼音写字',
  character: '会写字书写',
  word: '会写词书写',
  accumulation: '日积月累默写',
  poem: '古诗词默写',
}
export const specialKinds = Object.keys(specialKindLabels) as SpecialKind[]
export type PracticeOrder = 'lesson' | 'kind'

export type SpecialCell = {
  strokes: { x: number; y: number }[][]
  recognized: string | null
  guided?: boolean
  mistakes?: number
  /** Absent on older submissions; an empty list means no assistance was shown. */
  writingAids?: WritingAid[]
}

export type GradedCell = SpecialCell & {
  outcome: 'correct' | 'incorrect' | 'pending' | 'unanswered'
  manual?: boolean
}

type QuestionCount = { completed: number; total: number }
export type SpecialProgress = QuestionCount & {
  byKind?: Partial<Record<SpecialKind, QuestionCount>>
}

export type SpecialAttempt = {
  id: string
  book: string
  units?: number[]
  lessonKeys?: string[]
  kinds?: SpecialKind[]
  order?: PracticeOrder
  question: SpecialQuestion
  progress?: SpecialProgress
  cells: GradedCell[] | null
  created_at: string
}

export type SpecialStartResult = {
  attempt: SpecialAttempt | null
  empty?: boolean
  exhausted?: boolean
  progress?: SpecialAttempt['progress']
}

export type SpecialNextPreview = { question: SpecialQuestion | null; stamp: string }
export type SpecialSubmitResult = {
  attempt: SpecialAttempt
  nextRequestId?: string
  confirmed?: Pick<SpecialAttempt, 'id' | 'created_at'>
  next?: SpecialStartResult
  nextError?: boolean
}
