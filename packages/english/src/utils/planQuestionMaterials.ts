import type { EnglishPlanExtraQuestion, EnglishPlanQuizType, WordEntry } from '@rosie/core'
import { acceptedSpellings, shuffle } from './english-helpers'
import { hasExampleQuestion } from '../word-rounds/example-question'
import { generatePhonicsGaps, schedulePhonicsGaps } from '../word-rounds/phonics-gap'
import { PLAN_QUESTION_PROFILES } from './planQuestionOrder'

export const PLAN_TYPES = Object.keys(PLAN_QUESTION_PROFILES) as EnglishPlanQuizType[]
export const PLAN_TYPE_LABELS = Object.fromEntries(
  PLAN_TYPES.map(type => [type, PLAN_QUESTION_PROFILES[type].label]),
) as Record<EnglishPlanQuizType, string>

function buildGaps(word: WordEntry) {
  const spellings = acceptedSpellings(word)
  for (const answer of spellings) {
    if (/[()]/.test(answer) || !/[a-z]/i.test(answer)) continue
    const gaps = generatePhonicsGaps(answer, word.syllables, word.ipa, spellings)
    if (gaps.length) return { answer, gaps }
  }
  return null
}
const gapCache = new WeakMap<WordEntry, ReturnType<typeof buildGaps>>()
export function wordGapSource(word: WordEntry) {
  if (gapCache.has(word)) return gapCache.get(word)
  const choices = buildGaps(word)
  gapCache.set(word, choices)
  return choices
}

export function supportsPlanType(word: WordEntry, type: EnglishPlanQuizType,
  canUsePassage: (word: WordEntry) => boolean) {
  if (type === 'E') return canUsePassage(word)
  if (type === 'D') return Boolean(wordGapSource(word)?.gaps.length)
  if (type === 'F') return hasExampleQuestion(word)
  return true
}

export function planLetterGaps(words: WordEntry[], seed: number, owner?: string) {
  const entries = words.flatMap(word => {
    const source = wordGapSource(word)
    return source?.gaps.length ? [{ word, ...source }] : []
  })
  const result = new Map<WordEntry, Extract<EnglishPlanExtraQuestion, { type: 'D' }>>()
  for (const [source, gap] of schedulePhonicsGaps(entries, owner)) {
    result.set(source.word, { type: 'D', mask: gap.mask, answer: source.answer, options: shuffle(gap.options, seed + result.size) })
  }
  return result
}
