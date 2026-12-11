import { getChineseBook, type ChineseBookSlug } from '../utils/chinese-books'
import type { SpecialKind } from './bank'
import { specialKinds, type PracticeOrder } from './types'

export type SpecialScope = {
  book: ChineseBookSlug
  units: number[]
  kinds: SpecialKind[]
  order: PracticeOrder
}

export type SpecialScopeParams = {
  units?: string | string[]
  kinds?: string | string[]
  order?: string | string[]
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

  return { book, units, kinds, order: params.order === 'kind' ? 'kind' : 'lesson' }
}

export function specialPracticeHref({ book, units, kinds, order }: SpecialScope) {
  const query = new URLSearchParams({ units: units.join(','), kinds: kinds.join(','), order })
  return `/chinese/${book}/special?${query}`
}

export function specialUnitLabel(unit: number) {
  return `第 ${unit} 单元`
}

export const specialOrderLabels: Record<PracticeOrder, string> = {
  lesson: '按课练习',
  kind: '按题型练习',
}
