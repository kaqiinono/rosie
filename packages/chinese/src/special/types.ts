import type { WritingResult } from '../practiceResults'
import { dailyWordScope } from '../final-review/dailyScope'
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
  /** 显式跳过标记，不能从空白笔迹推断。 */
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

export function isG2aDictation(question: SpecialQuestion) {
  return (question.kind === 'poem' || question.kind === 'accumulation' ||
    question.kind === 'word' || question.kind === 'extension') && question.key.startsWith('g2a:')
}

// outside 按字去重，作答格按原答案逐位展开。标点只出现在 answerText 中。
export function g2aOptionalIndices(answer: string) {
  const { outside } = dailyWordScope(answer, 0)
  return outside ? Array.from(answer).flatMap((char, i) => outside.includes(char) ? [i] : []) : []
}

/** 只校正未提交的二上题。原快照仍用于识别曾经展示过的范字，历史批改沿用已存的结果。 */
export function currentWritingScope(question: SpecialQuestion): SpecialQuestion {
  if (!isG2aDictation(question)) return question
  const indices = g2aOptionalIndices(question.answer)
  const saved = question.unlearned ?? []
  if (saved.length === indices.length && saved.every((i, n) => i === indices[n])) return question
  return { ...question, unlearned: indices.length ? indices : undefined }
}

export function isOptionalWriting(question: SpecialQuestion, index: number) {
  if (isG2aDictation(question)) return g2aOptionalIndices(question.answer).includes(index)
  return (question.kind === 'poem' || question.kind === 'accumulation') && question.unlearned?.includes(index) === true
}

/** Only independently assessed cells go through recognition or parent review. */
export function practiceOutcome(
  question: SpecialQuestion, index: number, aids?: readonly WritingAid[], guided = false,
): 'assisted' | 'practice' | undefined {
  if (question.kind === 'character' && guided) return 'assisted'
  const optional = isOptionalWriting(question, index)
  // 老题曾显示范字、现在改为必写的格子，要补写，但不能当作独立完成。
  // 服务端只从原题允许辅助的字位读取 aids；客户端看到的题面可能已经校正。
  if ((optional || isG2aDictation(question) || question.kind === 'character') && aids?.length) return 'assisted'
  if (optional) return 'practice'
}

type QuestionCount = { completed: number; total: number }
export type SpecialProgress = QuestionCount & {
  byKind?: Partial<Record<SpecialKind, QuestionCount>>
}

/** only 缺省为专项正练，空数组为全册加练，其余为指定原题键的加练。 */
export type WorkbookScope = { start?: string; only?: string[] }
export type WritingBook = {
  wrongKeys: string[]
  kind: SpecialKind
  repeat: boolean
  resumeId?: string
  drillId?: string
  questions: { key: string; unit: number; lessonKey?: string; pendingId?: string; latestId?: string; resultKey?: string; result?: WritingResult; resultId?: string; done: boolean; wrong: boolean }[]
}

export type SpecialAttempt = {
  workbook?: WorkbookScope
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
