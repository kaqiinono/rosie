import type { EnglishPlanExtraQuestion, EnglishPlanPair, EnglishPlanQuizType, QuizQuestion, SpellingLevel, WordEntry } from '@rosie/core'
import { normalizeSpelling, orderVocabularyQuestions } from '../utils/english-helpers'
import { PLAN_TYPES, planLetterGaps, wordGapSource } from '../utils/planQuestionMaterials'
import { findPassage, findSentenceForWord } from '../utils/reading-data'
import { dictationWords } from './dictation-scope'
import { createExampleQuestionPicker } from './example-question'
import type { PhonicsGap } from './phonics-gap'

export type PracticeQuestion = (QuizQuestion | (EnglishPlanExtraQuestion & { word: WordEntry })) & {
  pair?: EnglishPlanPair
  spellingLevel?: SpellingLevel
}
export type GapPrompt = { lesson: string; kind: 'gap'; word: WordEntry; answer: string; gaps: PhonicsGap[] }

export function hasPracticePassage(word: WordEntry) {
  const passage = findPassage(word.stage, word.unit, word.lesson)
  return passage !== undefined && findSentenceForWord(passage, word) !== null
}

export function findGapPrompts(words: WordEntry[]): GapPrompt[] {
  const seen = new Set<string>()
  return words.flatMap(word => {
    const source = wordGapSource(word)
    if (!source?.gaps.length) return []
    const key = JSON.stringify([word.stage, word.unit, word.lesson, normalizeSpelling(source.answer)])
    if (seen.has(key)) return []
    seen.add(key)
    return [{ lesson: `${word.unit} · ${word.lesson}`, kind: 'gap' as const, word, ...source }]
  })
}

export function buildPracticeQuestions(
  words: WordEntry[], vocabulary: WordEntry[], selected: EnglishPlanQuizType[],
  seed: number, owner?: string, wholeLessons = false,
): PracticeQuestion[] {
  const types = PLAN_TYPES.filter(type => selected.includes(type))
  const gaps = types.includes('D')
    ? planLetterGaps(findGapPrompts(words).map(prompt => prompt.word), seed, owner) : undefined
  const pickExample = types.includes('F') ? createExampleQuestionPicker(vocabulary, seed) : undefined
  let exampleIndex = 0
  const questions = orderVocabularyQuestions<PracticeQuestion>(words, seed, word =>
    types.flatMap<PracticeQuestion>(type => {
      if (type === 'D' || type === 'F') {
        const material = type === 'D' ? gaps?.get(word) : pickExample?.(word, exampleIndex++)
        return material ? [{ word, ...material }] : []
      }
      if (type === 'E' && !hasPracticePassage(word)) return []
      return [{ word, type }]
    }),
  )
  // The extra 5B U12L3 spellings belong only to the dictation pass.
  if (wholeLessons && types.includes('C') && types.includes('D')) {
    for (const word of dictationWords(words, vocabulary, true).slice(words.length)) {
      if (word.explanation?.trim() || word.chineseDef?.trim()) questions.push({ word, type: 'C' })
    }
  }
  return questions
}
