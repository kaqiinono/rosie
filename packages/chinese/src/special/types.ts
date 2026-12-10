import type { SpecialQuestion } from './bank'

export type SpecialCell = {
  strokes: { x: number; y: number }[][]
  recognized: string | null
  guided?: boolean
  mistakes?: number
}

export type GradedCell = SpecialCell & {
  outcome: 'correct' | 'incorrect' | 'pending' | 'unanswered'
  manual?: boolean
}

export type SpecialAttempt = {
  id: string
  book: string
  units?: number[]
  question: SpecialQuestion
  cells: GradedCell[] | null
  created_at: string
}
