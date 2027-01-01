import type { WordEntry } from '@rosie/core'
import { normalizeKwColor, wordKey } from './english-helpers'
import { keywordMatches } from './keyword-matches'

export const sizes = { 标准: 11, 大号: 14, 特大: 17 }
export const inks = {
  gold: { label: '黄', paper: '#fff2ac', line: '#916000' },
  red: { label: '红', paper: '#ffe1e1', line: '#b42639' },
  blue: { label: '蓝', paper: '#dcecff', line: '#1756ac' },
}
export const styles = { none: '无', solid: '直线', wavy: '波浪线', double: '双线' }
export type Ink = keyof typeof inks
export type Brush = { fill: Ink | 'none'; style: keyof typeof styles; lineColor: Ink }
export type Mark = Brush & { start: number; end: number }
/** Dimensions in PDF points, also used by the browser's print stylesheet. */
export type PrintPicture = { image: HTMLImageElement; width: number; height: number }
export type PrintSettings = {
  size: keyof typeof sizes
  marks: Map<string, Mark[]>
  pictures: Map<string, PrintPicture>
}

export function definitionId(word: WordEntry) {
  return word.id ?? `${word.stage}::${wordKey(word)}`
}

export function originalMarks(word: WordEntry): Mark[] {
  return keywordMatches(word.explanation, word.keywords).map(({ start, end, cls }) => {
    const color = normalizeKwColor(cls)
    const fill = color === 'kw-blue' ? 'blue' : color === 'kw-gold' ? 'gold' : 'red'
    return { start, end, style: 'none', fill, lineColor: fill }
  })
}

export function markRange(text: string, marks: Mark[], start: number, end: number, brush: Brush) {
  const next: Mark[] = []
  const erasing = brush.fill === 'none' && brush.style === 'none'
  const remove = erasing || marks.some(m =>
    m.start <= start && m.end >= end && m.fill === brush.fill && m.style === brush.style &&
    (brush.style === 'none' || m.lineColor === brush.lineColor),
  )
  for (const m of marks) {
    if (m.end <= start || m.start >= end) {
      next.push(m)
      continue
    }
    if (m.start < start) {
      const left = text.slice(m.start, start).trimEnd()
      if (left) next.push({ ...m, end: m.start + left.length })
    }
    if (m.end > end) {
      const right = text.slice(end, m.end).trimStart()
      if (right) next.push({ ...m, start: m.end - right.length })
    }
  }
  if (!remove) next.push({ start, end, ...brush })
  return next.sort((a, b) => a.start - b.start)
}

export function toKeywords(text: string, marks: Mark[]): [string, string][] {
  const pairs = new Map<string, string>()
  for (const m of marks) {
    const color = m.fill === 'none' ? m.lineColor : m.fill
    pairs.set(text.slice(m.start, m.end), `kw-${color}`)
  }
  return [...pairs]
}
