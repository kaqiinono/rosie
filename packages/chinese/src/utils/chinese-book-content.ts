import type { AccumulationUnit, LessonPassageEntry, PoemEntry } from './g1b/types'
import type { PinyinWriteWordEntry } from './g1b/pinyin-write-words'
import type { ChineseBookSlug } from './chinese-books'
import { alignWordPinyin } from './chinese-word-pinyin'
import wordReview from '../../scripts/pinyin-word-readings.json'
import {
  LESSON_PASSAGES as G1B_PASSAGES,
  POEMS as G1B_POEMS,
  ACCUMULATION as G1B_ACCUMULATION,
  PINYIN_WRITE_WORDS as G1B_PINYIN_WRITE_WORDS,
} from './g1b'
import {
  LESSON_PASSAGES as G2A_PASSAGES,
  POEMS as G2A_POEMS,
  ACCUMULATION as G2A_ACCUMULATION,
  PINYIN_WRITE_WORDS as G2A_PINYIN_WRITE_WORDS,
  PINYIN_WRITE_WORDS_TEACHER as G2A_PINYIN_WRITE_WORDS_TEACHER,
} from './g2a'
import {
  LESSON_PASSAGES as G2B_PASSAGES,
  POEMS as G2B_POEMS,
  ACCUMULATION as G2B_ACCUMULATION,
  PINYIN_WRITE_WORDS as G2B_PINYIN_WRITE_WORDS,
} from './g2b'

const PASSAGES_BY_BOOK: Record<ChineseBookSlug, LessonPassageEntry[]> = {
  g1b: G1B_PASSAGES,
  g2a: G2A_PASSAGES,
  g2b: G2B_PASSAGES,
}

const POEMS_BY_BOOK: Record<ChineseBookSlug, PoemEntry[]> = {
  g1b: G1B_POEMS,
  g2a: G2A_POEMS,
  g2b: G2B_POEMS,
}

const ACCUMULATION_BY_BOOK: Record<ChineseBookSlug, AccumulationUnit[]> = {
  g1b: G1B_ACCUMULATION,
  g2a: G2A_ACCUMULATION,
  g2b: G2B_ACCUMULATION,
}

type WordReviewIndex = Record<string, Record<string, string>>
const readings: WordReviewIndex = wordReview.readings
const pending: WordReviewIndex = wordReview.pending
const corrections: WordReviewIndex = wordReview.corrections
export const excludedDictation: Record<string, Record<string, { source: string; keepInPassage?: boolean }>> =
  wordReview.excludedDictation
const disputedWords = new Set<string>()

const PINYIN_WRITE_BY_BOOK: Record<ChineseBookSlug, PinyinWriteWordEntry[]> = {
  g1b: mergePinyinWriteWords('g1b', G1B_PINYIN_WRITE_WORDS),
  // 二上同课同音的重复记录保留老师来源，保证可以按来源筛选。
  g2a: mergePinyinWriteWords('g2a', G2A_PINYIN_WRITE_WORDS, G2A_PINYIN_WRITE_WORDS_TEACHER),
  g2b: mergePinyinWriteWords('g2b', G2B_PINYIN_WRITE_WORDS),
}

/** 同课同词同音时保留老师来源。待核词不参与出题，有冲突时不选边。 */
function mergePinyinWriteWords(book: ChineseBookSlug, ...lists: PinyinWriteWordEntry[][]): PinyinWriteWordEntry[] {
  const merged = new Map<string, PinyinWriteWordEntry>()
  const conflicts = new Set<string>()
  for (const list of lists) {
    for (const entry of list) {
      const key = `${entry.lessonKey}::${entry.word}`
      const scope = `${book}/${entry.lessonKey}`
      if (excludedDictation[scope]?.[entry.word]) continue
      const slots = alignWordPinyin(entry.word, entry.pinyin)
      if (entry.pendingReview || pending[scope]?.[entry.word] || corrections[scope]?.[entry.word]
          || entry.word.length < 2 || !slots) {
        conflicts.add(key)
        disputedWords.add(entry.word)
        merged.delete(key)
        continue
      }
      const previous = merged.get(key)
      const pinyin = slots.filter(Boolean).join(' ')
      const expected = readings[scope]?.[entry.word]
      if (expected && expected.normalize('NFC').toLowerCase() !== pinyin.toLowerCase()) conflicts.add(key)
      if (previous && previous.pinyin.toLowerCase() !== pinyin.toLowerCase()) conflicts.add(key)
      if (conflicts.has(key)) {
        disputedWords.add(entry.word)
        merged.delete(key)
      } else {
        merged.set(key, { ...entry, pinyin })
      }
    }
  }
  return [...merged.values()]
}

/** 待核词仍可保留其他课已核的注音，不可经无课次、无注音的组词回退重新出题。 */
export function isDisputedPhrase(word: string) {
  return disputedWords.has(word)
}

export function getBookLessonPassages(bookSlug: ChineseBookSlug): LessonPassageEntry[] {
  return PASSAGES_BY_BOOK[bookSlug] ?? G1B_PASSAGES
}

/** 仅课文原文朗读和点读使用。退出补充听写的词仍可随原句朗读。 */
export function passageReviewHolds(book: ChineseBookSlug, lessonKey: string, holds: readonly string[]) {
  const lesson = lessonKey.split('::').pop()!
  const excluded = excludedDictation[book + '/' + lesson]
  if (!excluded) return holds
  const prefix = 'text:' + lesson + ':'
  return holds.filter(key => !key.startsWith(prefix) || !excluded[key.slice(prefix.length)]?.keepInPassage)
}

export function isTextHeld(holds: readonly string[] | undefined, lessonKey: string, word: string) {
  if (!holds?.length) return false
  const lesson = lessonKey.split('::').pop()
  return holds.some(key => {
    if (key.startsWith('dictation:')) return false
    const [kind, scope, ...rest] = key.split(':')
    return scope === lesson && (kind === 'text' || kind === 'recognize' || kind === 'write') &&
      word.includes(rest.join(':'))
  })
}

/** 归档只移出本课的完整听写词，保留其它词和原句中的读音依据。 */
export function isDictationHeld(holds: readonly string[] | undefined, lessonKey: string, word: string) {
  if (!holds?.length) return false
  return holds.includes(`dictation:${lessonKey.split('::').pop()}:${word}`) || isTextHeld(holds, lessonKey, word)
}

export function isCharHeld(holds: readonly string[] | undefined, lessonKey: string, char: string) {
  const suffix = `:${lessonKey.split('::').pop()}:${char}`
  return !!holds?.some(key => key === 'recognize' + suffix || key === 'write' + suffix)
}

export function getBookPoems(bookSlug: ChineseBookSlug, holds?: readonly string[]): PoemEntry[] {
  const poems = POEMS_BY_BOOK[bookSlug] ?? G1B_POEMS
  if (!holds?.length) return poems
  return poems.filter(poem => {
    const key = poem.source === 'garden' ? `u${poem.unit}-garden` : `u${poem.unit}-l${poem.lesson}`
    return !holds.includes('poem:' + poem.id) && !isTextHeld(holds, key, poem.lines.join(''))
  })
}

export function getBookAccumulation(bookSlug: ChineseBookSlug): AccumulationUnit[] {
  return ACCUMULATION_BY_BOOK[bookSlug] ?? G1B_ACCUMULATION
}

export function getBookPinyinWriteWords(
  bookSlug: ChineseBookSlug, holds?: readonly string[], usage: 'dictation' | 'reading' = 'dictation',
): PinyinWriteWordEntry[] {
  const words = PINYIN_WRITE_BY_BOOK[bookSlug] ?? []
  const held = usage === 'reading' ? isTextHeld : isDictationHeld
  return holds?.length ? words.filter(w => !held(holds, w.lessonKey, w.word)) : words
}

/** 生字库传入数据库的课次键。旧版一下没有册别前缀。 */
export function getLessonReadingWords(lessonKey: string, holds?: readonly string[]): PinyinWriteWordEntry[] {
  const [book, key] = lessonKey.split('::')
  const slug = book === 'g2a' || book === 'g2b' ? book : 'g1b'
  return getBookPinyinWriteWords(slug, holds, 'reading').filter(w => w.lessonKey === (key ?? book))
}

export function getLessonPassageForBook(
  bookSlug: ChineseBookSlug,
  lessonKey: string,
): LessonPassageEntry | undefined {
  const localKey = lessonKey.includes('::') ? lessonKey.split('::').pop()! : lessonKey
  return getBookLessonPassages(bookSlug).find((p) => p.lessonKey === localKey)
}
