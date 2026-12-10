import type { WordEntry } from '@rosie/core'
import { normalizeSpelling, wordKey } from '../utils/english-helpers'

// The 5B U12L3 course used two entries cataloged in U12L2.
const crossLessonSpellings = new Set(['host', 'prop'])
const isWw5bUnit12 = (word: WordEntry) => word.stage === '5B' && word.unit === 'Unit 12'

export function dictationWords(words: WordEntry[], vocabulary: WordEntry[], wholeLessons: boolean): WordEntry[] {
  if (!wholeLessons || !words.some(word => isWw5bUnit12(word) && word.lesson === 'Lesson 3')) return words

  const selected = new Set(words.filter(isWw5bUnit12).map(wordKey))
  const crossLessonWords = vocabulary.filter(word =>
    isWw5bUnit12(word) && word.lesson === 'Lesson 2' &&
    crossLessonSpellings.has(normalizeSpelling(word.word)) && !selected.has(wordKey(word)),
  )
  return [...words, ...crossLessonWords]
}
