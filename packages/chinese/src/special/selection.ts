import { getChineseBook, type ChineseBookSlug } from '../utils/chinese-books'
import { localLessonKey } from '../utils/chinese-helpers'
import { parseBookLessonNumber, textbookLessonKey } from '../utils/chinese-lesson-display'
import type { SpecialKind, SpecialQuestion } from './bank'
import { specialKinds, type PracticeOrder } from './types'

export type SpecialScope = {
  book: ChineseBookSlug
  units: number[]
  lessonKeys?: string[]
  kinds: SpecialKind[]
  order: PracticeOrder
}

export type SpecialScopeParams = {
  units?: string | string[]
  lessonKeys?: string | string[]
  kinds?: string | string[]
  order?: string | string[]
  start?: string | string[]
}

export function defaultSpecialScope(book: ChineseBookSlug): SpecialScope {
  return { book, units: [getChineseBook(book)!.units[0].unit], kinds: ['pinyin'], order: 'lesson' }
}

export function readSpecialScope(book: ChineseBookSlug, params?: SpecialScopeParams): SpecialScope {
  if (typeof params?.units !== 'string' || typeof params.kinds !== 'string') {
    return defaultSpecialScope(book)
  }

  const unitValues = new Set(params.units.split(','))
  const kindValues = new Set(params.kinds.split(','))
  const units = getChineseBook(book)!.units.map(unit => unit.unit).filter(unit => unitValues.has(String(unit)))
  const kinds = specialKinds.filter(kind => kindValues.has(kind))
  if (!units.length || !kinds.length) return defaultSpecialScope(book)

  const requestedLessons = typeof params.lessonKeys === 'string' ? params.lessonKeys.split(',') : []
  const lessonKeys = params.lessonKeys === undefined ? undefined : specialLessonOptions(book, units)
    .map(lesson => lesson.value).filter(key => requestedLessons.includes(key))
  return { book, units, kinds, lessonKeys, order: params.order === 'kind' ? 'kind' : 'lesson' }
}

export function specialPracticeHref({ book, units, lessonKeys, kinds, order }: SpecialScope, { start = false } = {}) {
  const query = new URLSearchParams({ units: units.join(','), kinds: kinds.join(','), order })
  if (lessonKeys !== undefined) query.set('lessonKeys', lessonKeys.join(','))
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

export function canPracticeSpecialScope({ units, kinds, lessonKeys }: SpecialScope) {
  return units.length > 0 && kinds.length > 0 && lessonKeys?.length !== 0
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
