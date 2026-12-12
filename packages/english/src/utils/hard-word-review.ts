import type { WordEntry, WordMasteryMap } from '@rosie/core'
import type { EnglishWrongRow } from '../hooks/useEnglishWrong'
import { acceptedSpellings, shuffle, wordKey } from './english-helpers'
import { createHardWordMatcher, hardWordKey, type HardWordSource } from './hard-words'

export type HardReviewProgress = {
  term_key: string
  reviewed_on: string
  due_on: string
  streak: number
  independent: boolean
}

export type SavedReviewItem = { kind: 'saved'; id: string; term: string; sources: HardWordSource[] }
export type WrongReviewItem = { kind: 'wrong'; id: string; term: string; entry: WordEntry; row: EnglishWrongRow }
export type HardReviewItem = SavedReviewItem | WrongReviewItem
export type ReviewQuestionData = { item: HardReviewItem; choices: string[] }

export function savedForReview(
  words: Map<string, { term: string; sources: HardWordSource[] }>,
  progress: Map<string, HardReviewProgress>,
  today: string,
) {
  // Due reviews, then unseen words (most contexts first), then future reviews.
  const priority = (id: string) => {
    const record = progress.get(id)
    return !record ? 1 : record.due_on <= today ? 0 : 2
  }
  return Array.from(words, ([id, word]): SavedReviewItem => ({ ...word, id, kind: 'saved' }))
    .sort((a, b) => priority(a.id) - priority(b.id)
      || (progress.get(a.id)?.due_on ?? '').localeCompare(progress.get(b.id)?.due_on ?? '')
      || b.sources.length - a.sources.length || a.id.localeCompare(b.id, 'en'))
}

export function wrongForReview(rows: EnglishWrongRow[], vocab: WordEntry[], mastery: WordMasteryMap) {
  const entries = new Map(vocab.map(entry => [wordKey(entry), entry]))
  return rows.flatMap((row): WrongReviewItem[] => {
    const entry = entries.get(row.wordKey)
    return entry ? [{ id: row.wordKey, term: entry.word, kind: 'wrong', entry, row }] : []
  }).sort((a, b) => Number(a.row.resolved) - Number(b.row.resolved)
    || (mastery[b.id]?.incorrect ?? 0) - (mastery[a.id]?.incorrect ?? 0))
}

export function todayReview(
  saved: SavedReviewItem[], wrong: WrongReviewItem[], progress: Map<string, HardReviewProgress>,
  today: string, practiced: ReadonlySet<string>,
) {
  const due = saved.filter(item => {
    const record = progress.get(item.id)
    return record && record.due_on <= today
  })
  const fresh = saved.filter(item => !progress.has(item.id))
  const mistakes = wrong.filter(item => !item.row.resolved)
  const waiting = mistakes.filter(item => !practiced.has(item.id))
  const group: HardReviewItem[] = []
  const seen = new Set<string>()
  function add(item: HardReviewItem | undefined) {
    if (!item || group.length === 5) return
    const key = hardWordKey(item.term)
    if (seen.has(key)) return
    seen.add(key)
    group.push(item)
  }
  for (let i = 0; group.length < 5 && (i < due.length || i < waiting.length); i++) {
    add(due[i])
    add(waiting[i])
  }
  for (const pool of [fresh, mistakes]) {
    for (const item of pool) {
      if (group.length === 5) break
      add(item)
    }
  }
  return { group, due: due.length, fresh: fresh.length, mistakes: mistakes.length }
}

export function blankSentence(sentence: string, term: string) {
  const matches = createHardWordMatcher([term])(sentence)
  let start = 0
  let masked = ''
  for (const { index, text } of matches) {
    masked += sentence.slice(start, index) + '_____'
    start = index + text.length
  }
  return masked + sentence.slice(start)
}

export function reviewSentence(item: HardReviewItem): string {
  // Keep the prompt and the source heading tied to the same saved occurrence.
  const source = item.kind === 'saved' ? item.sources[0] : undefined
  const sentence = item.kind === 'wrong' ? item.entry.example ?? ''
    : source?.kind === 'film'
      ? source.sentence.split('\n').filter(line => !/\p{Script=Han}/u.test(line)).join(' ').trim()
      : source?.sentence ?? ''
  const masked = blankSentence(sentence, item.term)
  return masked !== sentence && /[a-z]/i.test(masked) ? sentence : ''
}

// Draw separately for every question, even when a whole round starts in the same millisecond.
function draw<T>(values: T[]) {
  return shuffle(values, Math.floor(Math.random() * 0x100000000))
}

export function reviewQuestion(
  source: HardReviewItem, pool: string[], streak: number, retry = false,
): ReviewQuestionData {
  let item = source
  if (source.kind === 'saved') {
    const options = draw(source.sources)
    const match = options.find(option => reviewSentence({ ...source, sources: [option] }))
    item = { ...source, sources: match ? [match] : options }
  }
  const { term } = item
  // Move short words from recognition to spelling. Long phrases stay selectable.
  if ((retry || streak >= 2) && /^[a-z]{2,10}$/i.test(term)) return { item, choices: [] }

  const excluded = new Set(acceptedSpellings(item.kind === 'wrong' ? item.entry : term).map(hardWordKey))
  excluded.add(hardWordKey(term))
  const context = hardWordKey(reviewSentence(item))
  const phrase = term.includes(' ')
  const similar: string[] = []
  const other: string[] = []
  for (const choice of draw(pool)) {
    const key = hardWordKey(choice)
    if (!key || excluded.has(key) || context.includes(key)) continue
    excluded.add(key)
    if (phrase === choice.includes(' ') && Math.abs(term.length - choice.length) <= 4) similar.push(choice)
    else if (other.length < 2) other.push(choice)
    if (similar.length === 2) break
  }
  return { item, choices: draw([term, ...similar.concat(other).slice(0, 2)]) }
}
