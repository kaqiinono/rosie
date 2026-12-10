import type { SpecialKind, SpecialQuestion } from './bank'
import type { WritingAid } from '../types/chineseCharData'

export const specialKindLabels: Record<SpecialKind, string> = {
  pinyin: '看拼音写字',
  character: '会写字书写',
  word: '会写词书写',
  accumulation: '日积月累挖空',
  poem: '古诗词挖空',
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

export type SpecialAttempt = {
  id: string
  book: string
  units?: number[]
  kinds?: SpecialKind[]
  order?: PracticeOrder
  question: SpecialQuestion
  progress?: { completed: number; total: number }
  cells: GradedCell[] | null
  created_at: string
}
