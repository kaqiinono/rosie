import type { AccumulationKind, AccumulationUnit } from './g1b/types'
import { isTextHeld } from './chinese-book-content'

export const ACCUMULATION_KIND_LABEL: Record<AccumulationKind, string> = {
  poem: '古诗',
  idiom_4: '四字词语',
  xiehouyu: '歇后语',
  proverb: '谚语',
  quote: '名言',
}

export interface AccumulationQuizItem {
  id: string
  unit: number
  lessonKey?: string
  kind: AccumulationKind
}

export function accumulationLessonKey(item: { unit: number; lessonKey?: string }): string {
  return item.lessonKey ?? `u${item.unit}-garden`
}

/** 积累记录和专项默写都使用教材原序，暂停条目时不重排题号。 */
export function accumulationItemId(unit: AccumulationUnit, index: number): string {
  return `${unit.lessonKey ?? `u${unit.unit}`}::${unit.kind}::${index}`
}

export function availableAccumulationItems(unit: AccumulationUnit, holds?: readonly string[]) {
  const key = accumulationLessonKey(unit)
  return unit.items.filter((item) =>
    !isTextHeld(holds, key, item.answer ? `${item.text}——${item.answer}` : item.text),
  )
}

export function buildAccumulationQuizItems(
  units: AccumulationUnit[],
  unitFilter?: number,
  holds?: readonly string[],
): AccumulationQuizItem[] {
  return units.flatMap(block => {
    if (unitFilter !== undefined && block.unit !== unitFilter) return []
    const available = new Set(availableAccumulationItems(block, holds))
    return block.items.flatMap((item, index) => available.has(item) ? [{
      id: accumulationItemId(block, index),
      unit: block.unit,
      kind: block.kind,
      lessonKey: block.lessonKey,
    }] : [])
  })
}
