import type { ReactNode } from 'react'

type Props = { text: string; keywords?: [string, string][]; word?: string }

function example(text: string, word: string) {
  for (const candidate of new Set([word, word.split(' ')[0]])) {
    if (!candidate) continue
    const escaped = candidate.replace(/[-.*+?^${}()|[\]\\]/g, '\\$&')
    const parts = text.split(new RegExp('(?<![a-zA-Z])(' + escaped + ')(?![a-zA-Z])', 'gi'))
    if (parts.length > 1) return parts.map((part, i) => i % 2 ? <strong key={i}>{part}</strong> : part)
  }
  return text
}

export function HighlightedText({ text, keywords: pairs = [], word }: Props) {
  if (word !== undefined) return example(text, word)
  if (!pairs.length) return text
  const sorted = [...pairs].sort((a, b) => b[0].length - a[0].length)
  const matches: { start: number; end: number; cls: string }[] = []

  const lo = text.toLowerCase()
  for (const [phrase, cls] of sorted) {
    const ph = phrase.toLowerCase()
    if (!ph) continue // 空短语会让 indexOf 在每个位置命中、死循环
    let idx = 0
    while ((idx = lo.indexOf(ph, idx)) !== -1) {
      const end = idx + phrase.length
      const overlap = matches.some(m => idx < m.end && end > m.start)
      if (!overlap) matches.push({ start: idx, end, cls })
      idx = end
    }
  }

  if (!matches.length) return text
  const result: ReactNode[] = []
  let last = 0
  for (const { start, end, cls } of matches.sort((a, b) => a.start - b.start)) {
    result.push(text.slice(last, start), <span key={start} className={cls}>{text.slice(start, end)}</span>)
    last = end
  }
  result.push(text.slice(last))
  return result
}
