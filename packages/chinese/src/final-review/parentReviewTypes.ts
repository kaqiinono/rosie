import type { HandwritingStroke } from '@rosie/ui'
import type { PaperMark } from './compositionPaper'

export type ReviewSource = 'picture' | 'reading' | 'workbook'
export type ParentGrade = 'excellent' | 'pass' | 'revise'
export type ReadingCell = { hint?: string; text: string; strokes: readonly HandwritingStroke[]; width: number }
export type Evidence = { paper?: PaperMark[]; cells?: ReadingCell[] }
export type Submission = {
  source: ReviewSource
  question_key: string
  answer: string
  evidence: Evidence
  work_id?: string | null
  previous_id?: string | null
}
export type ReviewSummary = {
  id: string
  source: ReviewSource
  question_key: string
  title: string
  outcome: 'pending' | ParentGrade
  created_at: string
}
export type ParentRecord = ReviewSummary & Submission & {
  prompt: string
  passage?: string
  reference?: string
  corrected: string | null
  note: string | null
  revised: boolean
}
export const gradeNames = { pending: '待家长批改', excellent: '优秀', pass: '通过', revise: '需要订正' } as const
