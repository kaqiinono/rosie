import { keywordMatches } from '../../utils/keyword-matches'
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
  const matches = keywordMatches(text, pairs)
  if (!matches.length) return text
  const result: ReactNode[] = []
  let last = 0
  for (const { start, end, cls } of matches) {
    result.push(text.slice(last, start), <span key={start} className={cls}>{text.slice(start, end)}</span>)
    last = end
  }
  result.push(text.slice(last))
  return result
}
