import type { AccumulationKind, AccumulationUnit } from './g1b/types'
import { hashSeed, shuffle } from './chinese-helpers'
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
  prompt: string
  answer: string
  options: string[]
}

export function accumulationLessonKey(item: { unit: number; lessonKey?: string }): string {
  return item.lessonKey ?? `u${item.unit}-garden`
}

export function availableAccumulationItems(unit: AccumulationUnit, holds?: readonly string[]) {
  const key = accumulationLessonKey(unit)
  return unit.items.filter((item) =>
    !isTextHeld(holds, key, item.answer ? `${item.text}——${item.answer}` : item.text),
  )
}

function uniqueChars(text: string): string[] {
  return [...new Set([...text].filter((c) => /[\u4e00-\u9fff]/.test(c)))]
}

function buildOptions(answer: string, pool: string[], seed: number): string[] {
  const distractors = shuffle(
    [...new Set(pool.filter((p) => p !== answer))],
    seed,
  ).slice(0, 3)
  return shuffle([answer, ...distractors], seed + 1)
}

function blankOneChar(text: string, seed: number): { display: string; answer: string } | null {
  const chars = [...text]
  const indices = chars
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => /[\u4e00-\u9fff]/.test(c))
  if (indices.length === 0) return null
  const pick = indices[seed % indices.length]
  const display = chars.map((c, i) => (i === pick.i ? '□' : c)).join('')
  return { display, answer: pick.c }
}

function buildFromUnit(unit: AccumulationUnit, allAnswers: string[], holds?: readonly string[]): AccumulationQuizItem[] {
  const items: AccumulationQuizItem[] = []
  const available = availableAccumulationItems(unit, holds)

  // 题号按教材原序生成。暂停某题时，后续错题记录仍指向原条目。
  unit.items.forEach((item, index) => {
    if (!available.includes(item)) return
    const id = `${unit.lessonKey ?? `u${unit.unit}`}::${unit.kind}::${index}`
    const seed = hashSeed(id, 3)

    if (unit.kind === 'xiehouyu' && item.answer) {
      const prompt = `${item.text}——□`
      items.push({
        id,
        unit: unit.unit,
        kind: unit.kind,
        prompt,
        answer: item.answer,
        options: buildOptions(item.answer, allAnswers, seed),
      })
      return
    }

    if (unit.kind === 'quote' && item.source) {
      items.push({
        id,
        unit: unit.unit,
        kind: unit.kind,
        prompt: `「${item.text}」的出处是？`,
        answer: item.source,
        options: buildOptions(
          item.source,
          available.map((x) => x.source).filter((s): s is string => !!s),
          seed,
        ),
      })
      return
    }

    const blank = blankOneChar(item.text, seed)
    if (!blank) return
    const charPool = uniqueChars(available.map((x) => x.text).join(''))
    items.push({
      id,
      unit: unit.unit,
      kind: unit.kind,
      prompt: blank.display,
      answer: blank.answer,
      options: buildOptions(blank.answer, charPool, seed),
    })
  })

  return unit.lessonKey ? items.map((item) => ({ ...item, lessonKey: unit.lessonKey })) : items
}

export function buildAccumulationQuizItems(
  units: AccumulationUnit[],
  unitFilter?: number,
  holds?: readonly string[],
): AccumulationQuizItem[] {
  const filtered = unitFilter !== undefined ? units.filter((u) => u.unit === unitFilter) : units
  const xiehouyuAnswers = units
    .filter((u) => u.kind === 'xiehouyu')
    .flatMap((u) => availableAccumulationItems(u, holds).map((i) => i.answer).filter((a): a is string => !!a))

  return filtered.flatMap((u) =>
    buildFromUnit(u, u.kind === 'xiehouyu' ? xiehouyuAnswers : [], holds),
  )
}
