import type { EnglishPlanPair, EnglishPlanQuestionFormat, SpellingLevel, WordEntry } from '@rosie/core'
import { adaptivePassageSentence } from './adaptivePlanQuizTypes'
import { adaptiveLevel } from './adaptivePlanInit'
import type { AdaptivePlanWordProgress } from './adaptivePlanTypes'
import { wordKey } from './english-helpers'
import { buildLevelQuestions } from './planQuestionPairs'
import { shuffle } from './seededShuffle'

export type AdaptiveQuizSlot = EnglishPlanQuestionFormat & {
  key: string
  pair?: EnglishPlanPair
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
  vocab: WordEntry[]
  seed: number
  owner?: string
  boss?: boolean
}

/** Pick materials once per new round; a restored round reuses the exact saved slots. */
export function buildAdaptiveQuestions({
  keys, rows, vocab, seed, owner, boss,
}: AdaptiveQuestionArgs): AdaptiveQuizSlot[] {
  const byKey = new Map(rows.map(row => [row.wordKey, row]))
  const entries = new Map<string, WordEntry>()
  // Keep the first match, like findWordByKey when an old plan has ambiguous keys.
  for (const entry of vocab) {
    const key = wordKey(entry)
    if (!entries.has(key)) entries.set(key, entry)
  }
  const words = keys.flatMap(key => {
    const entry = entries.get(key)
    return entry ? [{ entry, key, kind: 'consolidate' as const, state: adaptiveLevel(byKey.get(key)) }] : []
  })
  if (boss) return shuffle(words, seed).map(({ key }) => ({ key, type: 'C', spellingLevel: 6 }))
  return buildLevelQuestions(words, seed, entry => !!adaptivePassageSentence(entry), {
    vocabulary: vocab, owner,
  }).map(slot => slot.type === 'E'
    ? { ...slot, passageSentence: adaptivePassageSentence(entries.get(slot.key)!, byKey.get(slot.key)?.levelState?.E) }
    : slot)
}
