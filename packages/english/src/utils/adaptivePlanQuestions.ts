import type {
  EnglishPlanQuestionFormat, SpellingLevel, SpellingMode, WordEntry, WordMasteryMap,
} from '@rosie/core'
import { createExampleQuestionPicker } from '../word-rounds/example-question'
import {
  adaptivePassageSentence, adaptiveQuestionLevel, bossQuizTypesForWord, quizTypesForWord, resolveFamiliarityBox,
} from './adaptivePlanQuizTypes'
import type { AdaptivePlanWordProgress } from './adaptivePlanTypes'
import { wordKey } from './english-helpers'
import { planLetterGaps } from './planQuestionMaterials'
import { orderPlanQuestions } from './planQuestionOrder'
import { shuffle } from './seededShuffle'
import { expandMask } from './spellingTraining'

export type AdaptiveQuizSlot = EnglishPlanQuestionFormat & {
  key: string
  spellingLevel?: SpellingLevel
  revealedHalf?: number
  reinforcement?: boolean
  /** A review word interleaved with activations in a single main batch. */
  review?: boolean
  passageSentence?: string
}

type AdaptiveQuestionArgs = {
  keys: string[]
  rows: AdaptivePlanWordProgress[]
  masteryMap: WordMasteryMap
  vocab: WordEntry[]
  planId: string
  seed: number
  owner?: string
  spellingMode?: SpellingMode
  boss?: boolean
}

/** Pick materials once per new round; a restored round reuses the exact saved slots. */
export function buildAdaptiveQuestions({
  keys, rows, masteryMap, vocab, planId, seed, owner, spellingMode, boss,
}: AdaptiveQuestionArgs): AdaptiveQuizSlot[] {
  const byKey = new Map(rows.map(row => [row.wordKey, row]))
  const entries = new Map<string, WordEntry>()
  // Keep the first match, like findWordByKey when an old plan has ambiguous keys.
  for (const entry of vocab) {
    const key = wordKey(entry)
    if (!entries.has(key)) entries.set(key, entry)
  }
  const words = shuffle(keys, seed).flatMap(key => {
    const entry = entries.get(key)
    if (!entry) return []
    const row = byKey.get(key)
    const box = resolveFamiliarityBox(row, masteryMap[key])
    const types = boss ? bossQuizTypesForWord(row, masteryMap[key], 1)
      : quizTypesForWord(row, masteryMap[key], { entry, planId })
    return [{ key, entry, box, types, misses: row?.streakWrong }]
  })

  const gapWords = words.filter(word => word.types.includes('D')).map(word => word.entry)
  const gaps = gapWords.length ? planLetterGaps(gapWords, seed, owner) : undefined
  const pickExample = words.some(word => word.types.includes('F'))
    ? createExampleQuestionPicker(vocab, seed) : undefined
  const groups = words.map(({ key, entry, box, types, misses }, index) => {
    const slots: AdaptiveQuizSlot[] = []
    for (const type of types) {
      if (type === 'D') {
        const gap = gaps?.get(entry)
        const spellingLevel = adaptiveQuestionLevel(type, box, spellingMode, misses)
        if (gap && spellingLevel) slots.push({ ...gap, key, spellingLevel,
          mask: expandMask(gap.answer, gap.mask, spellingLevel, seed + index) })
      } else if (type === 'E') {
        const passageSentence = adaptivePassageSentence(entry, box)
        if (passageSentence) slots.push({ key, type, passageSentence })
      } else if (type === 'F') {
        const question = pickExample?.(entry, index, box === 5 ? 1 : 0)
        if (question) slots.push({ ...question, key })
      } else if (type === 'C') {
        slots.push({ key, type, spellingLevel: boss ? 6 : adaptiveQuestionLevel(type, box, spellingMode, misses) })
      } else {
        slots.push({ key, type })
      }
    }
    return slots
  })
  return orderPlanQuestions(groups, words, seed + 1)
}
