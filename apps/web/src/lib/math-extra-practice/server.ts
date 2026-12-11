import { NextResponse } from 'next/server'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { gradeExtraAnswers } from '@rosie/math-content/utils/g2/worksheets/extra-grading'
import { evaluateVerticalPuzzle } from '@rosie/math-kit/utils/vertical-digit-puzzle'
import type { VerticalDigitPuzzleSpec } from '@rosie/core'
import type { ExtraStoredQuestion, ExtraStoredSection } from './generate'
import { EXTRA_ANSWER_MAX_LENGTH, EXTRA_PRACTICE_LIMIT, extraAnswerSlotCount, type ExtraAnswers, type ExtraLessonSelection, type ExtraMode, type ExtraPaper, type ExtraPaperSummary, type ExtraResult } from './model'

export const EXTRA_SUMMARY_COLUMNS = 'id,title,question_count,created_at,submitted_at'
export const EXTRA_PAPER_COLUMNS = `${EXTRA_SUMMARY_COLUMNS},sections,answers,result,revision`
export const EXTRA_PAPERS_TABLE = 'math_extra_practice_papers'

export type ExtraSummaryRow = {
  id: string; title: string; question_count: number; created_at: string; submitted_at: string | null
}
export type ExtraPaperRow = ExtraSummaryRow & {
  sections: ExtraStoredSection[]; answers: ExtraAnswers; result: ExtraResult | null; revision: number
}

export function extraJson(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function extraRequestUser(request: Request) {
  const { user, unreachable } = await lookupUserFromRequest(request)
  if (!user) {
    return { response: unreachable ? extraJson({ error: '暂时无法验证登录，请重试。' }, 503) : extraJson({ error: '请先登录。' }, 401) } as const
  }
  return { user, db: createAdminSupabase() } as const
}

export function readExtraSummary(row: ExtraSummaryRow): ExtraPaperSummary {
  return { id: row.id, title: row.title, questionCount: row.question_count, createdAt: row.created_at, submittedAt: row.submitted_at }
}

function publicVerticalPuzzle(spec: VerticalDigitPuzzleSpec) {
  const visible = { ...spec }
  delete visible.solutionFills
  return visible
}

export function readExtraPaper(row: ExtraPaperRow): ExtraPaper {
  return {
    ...readExtraSummary(row), answers: row.answers, result: row.result, revision: row.revision,
    sections: row.sections.map(({ questions, ...section }) => ({
      ...section,
      questions: questions.map(({ id, type, variant, text, figure, sharedStem, fields, verticalPuzzle, answer, answerFigure }) => ({
        id, type, variant, text, figure, sharedStem,
        ...(verticalPuzzle && { verticalPuzzle: publicVerticalPuzzle(verticalPuzzle) }),
        fields: fields.map(({ kind, label }) => ({ kind, label })),
        ...(row.submitted_at && { answer, answerFigure }),
      })),
    })),
  }
}

export function validPaperId(id: unknown): id is string {
  return typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(id)
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const modes: ReadonlySet<unknown> = new Set<ExtraMode>([
  'groups', 'variants', 'custom', 'classic', 'grouping-practice', 'supplement-practice',
  'balance-couplets', 'balance-calculation', 'relationship-diagram', 'relationship-calculation',
])

export function parseExtraCreate(input: unknown) {
  if (!record(input) || !validPaperId(input.id) || !modes.has(input.mode) || !Array.isArray(input.lessons) || !input.lessons.length || input.lessons.length > 20) return null
  const lessons: ExtraLessonSelection[] = []
  for (const lesson of input.lessons) {
    if (!record(lesson) || typeof lesson.seq !== 'number' || !Number.isInteger(lesson.seq)) return null
    if (lesson.grade !== undefined && (typeof lesson.grade !== 'number' || !Number.isInteger(lesson.grade))) return null
    const address = { seq: lesson.seq, ...(lesson.grade === undefined ? {} : { grade: lesson.grade }) }
    if (lesson.groups === undefined) {
      lessons.push(address)
      continue
    }
    if (!record(lesson.groups) || Object.keys(lesson.groups).length > 100) return null
    const groups: NonNullable<ExtraLessonSelection['groups']> = {}
    for (const [id, group] of Object.entries(lesson.groups)) {
      if (!/^[\w-]{1,80}$/.test(id) || id === '__proto__' || !record(group) || typeof group.count !== 'number' || !Number.isInteger(group.count) || group.count < 1 || group.count > 200 ||
          !Array.isArray(group.variants) || group.variants.length > 200 || !group.variants.every(variant => typeof variant === 'string' && /^[\w-]{1,80}$/.test(variant))) return null
      groups[id] = { count: group.count, variants: group.variants }
    }
    lessons.push({ ...address, groups })
  }
  return { id: input.id, mode: input.mode as ExtraMode, lessons }
}

const isGridValue = (value: unknown): value is string => typeof value === 'string' && (value === '' || /^[0-9]$/.test(value))

export function parseExtraProgress(input: unknown) {
  if (!record(input) || !validPaperId(input.id) || typeof input.revision !== 'number' || !Number.isSafeInteger(input.revision) || input.revision < 0 ||
    (input.action !== 'save' && input.action !== 'submit') || !record(input.answers) || Object.keys(input.answers).length > EXTRA_PRACTICE_LIMIT) return null
  const answers: ExtraAnswers = {}
  for (const [id, values] of Object.entries(input.answers)) {
    if (!/^(?:[1-9]\d?-)?\d{1,2}-\d{1,3}$/.test(id) || !Array.isArray(values)) return null
    // Longer arrays encode one digit per cell, bounded like one written response until the saved grid is loaded.
    if (values.length > 40 ? values.length > EXTRA_ANSWER_MAX_LENGTH || !values.every(isGridValue) :
      !values.every(value => typeof value === 'string' && value.length <= EXTRA_ANSWER_MAX_LENGTH)) return null
    if (values.some(value => value.trim())) answers[id] = values
  }
  return { id: input.id, revision: input.revision, action: input.action, answers }
}

export function validExtraQuestionAnswers(question: ExtraStoredQuestion, values: string[]) {
  if (values.length !== (extraAnswerSlotCount(question) || 1)) return false
  return question.verticalPuzzle && !question.verticalPuzzle.readonly ? values.every(isGridValue) : values.length <= 40
}

export function gradeExtraPaper(sections: ExtraStoredSection[], answers: ExtraAnswers): ExtraResult {
  const checks: Record<string, boolean> = {}
  let correct = 0
  let graded = 0
  for (const { questions } of sections) {
    for (const question of questions) {
      const puzzle = question.verticalPuzzle
      const values = answers[question.id] ?? []
      let matches: boolean
      if (puzzle && !puzzle.readonly) {
        matches = validExtraQuestionAnswers(question, values) && values.every(value => value !== '') &&
          evaluateVerticalPuzzle(puzzle, Object.fromEntries(values.map((value, index) => ['b' + index, Number(value)])))
      } else {
        if (!question.fields.length) continue
        matches = gradeExtraAnswers(question.fields, values)
      }
      checks[question.id] = matches
      graded++
      if (matches) correct++
    }
  }
  return { checks, correct, graded }
}
