import type { InkEvidence } from './inkPolicy'
import type { WritingDraft } from './writingDraft'
import type { SpecialKind, SpecialQuestion } from './bank'
import type { WritingAid } from '../types/chineseCharData'
import type { ChineseBookSlug } from '../utils/chinese-books'

export const specialKindLabels: Record<SpecialKind, string> = {
  pinyin: '看拼音写字',
  character: '会写字书写',
  radical: '会写字部首',
  'stroke-order': '会写字笔顺',
  word: '会写词书写',
  extension: '拓展词书写',
  accumulation: '日积月累默写',
  poem: '古诗词默写',
}
export const specialKinds = Object.keys(specialKindLabels) as SpecialKind[]
export function specialKindsForBook(book: ChineseBookSlug) {
  return book === 'g2a' ? specialKinds : specialKinds.filter(kind =>
    kind !== 'extension' && kind !== 'radical' && kind !== 'stroke-order')
}
export type PracticeOrder = 'lesson' | 'kind'
export type RecitationTarget = { poemId: string } | { accumulationId: string }

export type SpecialCell = {
  strokes: { x: number; y: number }[][]
  recognized: string | null
  evidence?: InkEvidence
  selection?: string
  /** 显式跳过标记，可以由新题偏好初始化，不能从空白笔迹推断。 */
  skipped?: boolean
  guided?: boolean
  mistakes?: number
  /** Absent on older submissions; an empty list means no assistance was shown. */
  writingAids?: WritingAid[]
}

export type GradedCell = SpecialCell & {
  outcome: 'correct' | 'incorrect' | 'pending' | 'unanswered' | 'practice' | 'assisted' | 'skipped'
  manual?: boolean
}

export function usesWritingOptions(question: SpecialQuestion) {
  return (question.kind === 'poem' || question.kind === 'accumulation' ||
    question.kind === 'word' || question.kind === 'extension') && question.key.startsWith('g2a:')
}

export function isOptionalWriting(question: SpecialQuestion, index: number) {
  return question.unlearned?.includes(index) === true &&
    (question.kind === 'poem' || question.kind === 'accumulation' || usesWritingOptions(question))
}

/** Only independently assessed cells go through recognition or parent review. */
export function practiceOutcome(
  question: SpecialQuestion, index: number, aids?: readonly WritingAid[], guided = false,
): 'assisted' | 'practice' | undefined {
  if (question.kind === 'character' && !guided) return 'practice'
  const optional = isOptionalWriting(question, index)
  if ((optional || question.kind === 'character') && aids?.length) return 'assisted'
  if (optional) return 'practice'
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
  recitation?: RecitationTarget
  kinds?: SpecialKind[]
  skipPracticed?: boolean
  order?: PracticeOrder
  question: SpecialQuestion
  draft?: WritingDraft
  /** Read-only predictions. Only a successful submission reserves the next ID. */
  upcoming?: (SpecialNextPreview & { id: string })[]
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
  confirmed?: Pick<SpecialAttempt, 'id' | 'created_at' | 'upcoming' | 'draft'>
  next?: SpecialStartResult
  nextError?: boolean
}
