import type { WordEntry } from '@rosie/core'

/**
 * Return every spelling accepted for a vocabulary entry.
 *
 * Entries such as `honour (AmE honor)` accept the British spelling, the
 * American spelling, and the full catalog value. The AmE text may itself be a
 * phrase, for example `do a favour (AmE do a favor)`.
 */
export function acceptedSpellings(entry: WordEntry | string): string[] {
  const word = typeof entry === 'string' ? entry : entry.word
  const clean = (value: string) => value.replace(/\s+/g, ' ').trim()
  if (typeof entry !== 'string' && entry.acceptedSpellings?.length) {
    const preferred = entry.preferredSpelling
    // A shared spelling group can omit a variant explicitly taught in this lesson.
    const ame = /^(.+?)\s*\(AmE\s+([^()]+)\)$/i.exec(clean(word))
    const answers = ame
      ? [...new Set([...entry.acceptedSpellings, ame[1].trim(), ame[2].trim()])]
      : entry.acceptedSpellings
    return preferred && answers.includes(preferred)
      ? [preferred, ...answers.filter((answer) => answer !== preferred)]
      : answers
  }
  const parentheticals = Array.from(word.matchAll(/\(([^)]+)\)/g), (match) => match[1].trim())
  const primary = clean(word.replace(/\s*\([^)]+\)\s*/g, ' '))
  const aliases = parentheticals
    .map((content) => content.match(/^(?:AmE|also)\s+(.+)$/i)?.[1]?.trim())
    .filter((value): value is string => Boolean(value))
  const optionalText = parentheticals.some((content) => !/^(?:AmE|also)\s+/i.test(content) && !/^(?:verb|noun|adjective|adverb)$/i.test(content))
    ? clean(word.replace(/\(([^)]+)\)/g, '$1'))
    : ''

  return Array.from(new Set([primary, ...aliases, optionalText, clean(word)].filter(Boolean)))
}

export function normalizeSpelling(value: string, caseSensitive = false): string {
  const cleaned = value.normalize('NFC').replace(/[‘’]/g, "'").trim().replace(/\s+/g, ' ')
  return caseSensitive ? cleaned : cleaned.toLowerCase()
}

export function isAcceptedSpelling(value: string, entry: WordEntry | string): boolean {
  const caseSensitive = typeof entry !== 'string' && entry.caseSensitiveSpelling === true
  const normalized = normalizeSpelling(value, caseSensitive)
  return acceptedSpellings(entry).some((answer) => normalizeSpelling(answer, caseSensitive) === normalized)
}
