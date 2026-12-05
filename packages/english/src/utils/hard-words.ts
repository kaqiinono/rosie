export type HardWordSource = {
  id: string
  kind: 'film' | 'story' | 'reading'
  title: string
  sentence: string
  href: string
  positionMs?: number
}

export type HardWordMatch = { index: number; text: string; key: string }

export const hardWordHighlight = 'rounded-sm bg-amber-200 text-amber-950 underline decoration-dotted decoration-1 decoration-amber-700/70 underline-offset-2'

export function hardWordKey(term: string) {
  return term.normalize('NFKC').trim().toLowerCase()
    .replace(/[’‘]/g, "'").replace(/[‐‑–]/g, '-').replace(/\s+/g, ' ')
}

const wordCharacter = '[\\p{L}\\p{M}\\p{N}]'
const connector = "['’‘‐‑–-]"

export function createHardWordMatcher(terms: Iterable<string>): (text: string) => HardWordMatch[] {
  const keys = [...new Set(Array.from(terms, hardWordKey))].filter(Boolean).sort((a, b) => b.length - a.length)
  if (!keys.length) return () => []
  const alternatives = keys.map((term) => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/'/g, "['’‘]").replace(/-/g, '[-‐‑–]').replace(/ /g, '\\s+'))
  const pattern = new RegExp(
    '(?<!' + wordCharacter + '|' + wordCharacter + connector + ')(?:' + alternatives.join('|') +
    ')(?!' + wordCharacter + '|' + connector + wordCharacter + ')', 'giu',
  )
  return (text) => Array.from(text.matchAll(pattern), (match) => ({
    index: match.index,
    text: match[0],
    key: hardWordKey(match[0]),
  }))
}
