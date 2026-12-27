import { getChineseBook, type ChineseBookSlug } from '../utils/chinese-books'
import { localLessonKey } from '../utils/chinese-helpers'
import { parseBookLessonNumber, textbookLessonKey } from '../utils/chinese-lesson-display'
import type { SpecialKind, SpecialQuestion } from './bank'
import { type WorkbookScope, specialKindsForBook, type PracticeOrder, type RecitationTarget } from './types'

export type SpecialScope = {
  workbook?: WorkbookScope
  book: ChineseBookSlug
  units: number[]
  lessonKeys?: string[]
  recitation?: RecitationTarget
  kinds: SpecialKind[]
  order: PracticeOrder
  skipPracticed?: boolean
}

export type WorkbookRange = Pick<SpecialScope, 'book' | 'units' | 'lessonKeys'>

export type SpecialScopeParams = {
  units?: string | string[]
  lessonKeys?: string | string[]
  kinds?: string | string[]
  order?: string | string[]
  skipPracticed?: string | string[]
  start?: string | string[]
  resume?: string | string[]
  mode?: string | string[]
}

export function defaultSpecialScope(book: ChineseBookSlug): SpecialScope {
  return { book, units: [getChineseBook(book)!.units[0].unit], kinds: ['pinyin'], order: 'lesson', skipPracticed: true }
}

export function readSpecialScope(book: ChineseBookSlug, params?: SpecialScopeParams): SpecialScope {
  const skipPracticed = params?.skipPracticed !== '0'
  if (typeof params?.units !== 'string' || typeof params.kinds !== 'string') {
    return { ...defaultSpecialScope(book), skipPracticed }
  }

  const unitValues = new Set(params.units.split(','))
  const kindValues = new Set(params.kinds.split(','))
  const units = getChineseBook(book)!.units.map(unit => unit.unit).filter(unit => unitValues.has(String(unit)))
  const kinds = specialKindsForBook(book).filter(kind => kindValues.has(kind))
  if (!units.length || !kinds.length) return { ...defaultSpecialScope(book), skipPracticed }

  const requestedLessons = typeof params.lessonKeys === 'string' ? params.lessonKeys.split(',') : []
  const lessonKeys = params.lessonKeys === undefined ? undefined : specialLessonOptions(book, units)
    .map(lesson => lesson.value).filter(key => requestedLessons.includes(key))
  return { book, units, kinds, lessonKeys, order: params.order === 'kind' ? 'kind' : 'lesson', skipPracticed }
}

export function specialPracticeHref({ book, units, lessonKeys, kinds, order, skipPracticed }: SpecialScope, { start = false } = {}) {
  const query = new URLSearchParams({ units: units.join(','), kinds: kinds.join(','), order })
  if (lessonKeys !== undefined) query.set('lessonKeys', lessonKeys.join(','))
  if (skipPracticed === false) query.set('skipPracticed', '0')
  if (start) query.set('start', '1')
  return `/chinese/${book}/special?${query}`
}

export function specialUnitLabel(unit: number) {
  return `第 ${unit} 单元`
}

export function specialLessonOptions(book: ChineseBookSlug, units: readonly number[]) {
  return (getChineseBook(book)?.units ?? []).filter(unit => units.includes(unit.unit)).flatMap(unit =>
    unit.lessons.filter(lesson => lesson.kind !== 'happy_reading').map(lesson => ({
      value: textbookLessonKey(unit.unit, lesson),
      label: lesson.lesson > 0 ? `第 ${lesson.lesson} 课 ${lesson.title}` : lesson.title,
      unit: unit.unit,
      title: lesson.title,
    })),
  )
}

export function canPracticeSpecialScope({ book, units, kinds, lessonKeys }: SpecialScope) {
  const available = specialKindsForBook(book)
  return units.length > 0 && kinds.length > 0 && kinds.every(kind => available.includes(kind)) && lessonKeys?.length !== 0
}

export function specialScopeLabel({ book, units, lessonKeys }: SpecialScope) {
  if (!lessonKeys) return units.map(specialUnitLabel).join('、')
  return specialLessonOptions(book, units).filter(lesson => lessonKeys.includes(lesson.value))
    .map(lesson => `${specialUnitLabel(lesson.unit)} · ${lesson.label}`).join('、') || '所选课次已不可用'
}

export function specialQuestionLocation(book: ChineseBookSlug, question: SpecialQuestion) {
  const unit = specialUnitLabel(question.unit)
  if (!question.lessonKey) return unit
  const key = localLessonKey(question.lessonKey)
  const lesson = parseBookLessonNumber(key)
  if (lesson !== null) return `${unit} · 第 ${lesson} 课`
  const title = specialLessonOptions(book, [question.unit]).find(option => option.value === key)?.title
  return title ? `${unit} · ${title}` : unit
}

export const specialOrderLabels: Record<PracticeOrder, string> = {
  lesson: '按课练习',
  kind: '按题型练习',
}

export function specialOrderLabel({ order, skipPracticed }: SpecialScope) {
  return `${specialOrderLabels[order]} · ${skipPracticed === false ? '包含已练' : '跳过已练'}`
}
