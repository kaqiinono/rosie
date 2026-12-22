import type { EnglishPlanQuizType, QuizType, SpellingLevel, SpellingMode, WordEntry, WordMasteryInfo } from '@rosie/core'
import type { AdaptivePlanWordProgress } from './adaptivePlanTypes'
import { clampAdaptiveBox, type AdaptiveBoxStage } from './adaptivePlanStages'
import { wordKey } from './english-helpers'
import { supportsPlanType } from './planQuestionMaterials'
import { findPassage, findSentenceForWord } from './reading-data'
import { gapLevel, writingLevel } from './spellingTraining'

export const ADAPTIVE_STAGE_TYPES = {
  1: ['B', 'context'],
  2: ['A', 'D'],
  3: ['D', 'C'],
  4: ['D', 'C'],
  5: ['context', 'C'],
} as const satisfies Record<AdaptiveBoxStage['box'], readonly (EnglishPlanQuizType | 'context')[]>

export function adaptiveQuestionLevel(
  type: EnglishPlanQuizType, box: number, mode?: SpellingMode, misses?: number,
): SpellingLevel | undefined {
  if (type === 'C') return writingLevel(mode, box, misses)
  if (type === 'D') return gapLevel(mode, box, misses)
}

const passageCache = new WeakMap<WordEntry, string[]>()

export function adaptivePassageSentence(entry: WordEntry, box: number): string | undefined {
  let sentences = passageCache.get(entry)
  if (!sentences) {
    const passage = findPassage(entry.stage, entry.unit, entry.lesson)
    const first = passage && findSentenceForWord(passage, entry)?.sentence
    const next = passage && first && findSentenceForWord(passage, entry, first)?.sentence
    sentences = first ? next ? [first, next] : [first] : []
    passageCache.set(entry, sentences)
  }
  return box === 5 ? sentences[1] ?? sentences[0] : sentences[0]
}

// A stable draw for each plan/word lets the preview and future rounds agree
// without persisting a separate random choice. Stage 5 takes the other type.
function contextType(entry: WordEntry, planId: string, box: number): 'E' | 'F' | undefined {
  const passage = adaptivePassageSentence(entry, box)
  const example = supportsPlanType(entry, 'F', () => Boolean(passage))
  if (!passage) return example ? 'F' : undefined
  if (!example) return 'E'
  let hash = 2166136261
  for (const char of planId + '::' + wordKey(entry)) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619)
  }
  const passageFirst = (hash >>> 31) === 0
  return passageFirst === (box === 1) ? 'E' : 'F'
}

export function quizTypesForWord(
  row: AdaptivePlanWordProgress | undefined,
  mastery?: WordMasteryInfo,
  opts?: { entry?: WordEntry; planId?: string },
): EnglishPlanQuizType[] {
  const box = resolveFamiliarityBox(row, mastery)
  const entry = opts?.entry
  const types: EnglishPlanQuizType[] = []
  for (const type of ADAPTIVE_STAGE_TYPES[box]) {
    if (type === 'context') {
      const selected = entry && contextType(entry, opts?.planId ?? row?.planId ?? '', box)
      if (selected) types.push(selected)
    } else if (!entry || supportsPlanType(entry, type, word => Boolean(adaptivePassageSentence(word, box)))) {
      types.push(type)
    }
  }
  return types
}

export function bossQuizTypesForWord(
  row: AdaptivePlanWordProgress | undefined,
  mastery: WordMasteryInfo | undefined,
  tier: number,
): QuizType[] {
  void row
  void mastery
  void tier
  // Formal Boss difficulty never downgrades. Scaffolding belongs only in the
  // weak-word sink between full attempts.
  return ['C']
}

/** Map plan row / mastery into a 1–5 familiarity band for quiz selection. */
export function resolveFamiliarityBox(
  row: AdaptivePlanWordProgress | undefined,
  mastery?: WordMasteryInfo,
): AdaptiveBoxStage['box'] {
  if (row?.status === 'LEARNING' && row.boxIndex != null) {
    return clampAdaptiveBox(row.boxIndex)
  }
  if (row?.status === 'LEARNING_PENDING' && row.targetBox != null) {
    return clampAdaptiveBox(row.targetBox)
  }
  if (row?.status === 'MASTERED') return 5

  const stage = mastery?.stage ?? 0
  if (stage <= 0) return 1
  if (stage <= 2) return 2
  if (stage <= 3) return 3
  if (stage <= 4) return 4
  return 5
}
