import { supabase, type EnglishPlanPair, type WordEntry } from '@rosie/core'
import { readEnglishPlanLevels } from '../utils/englishPlanLevels'
import { exchangeType } from '../utils/englishQuizCodec'
import { buildLevelQuestions, initialPlanProgress, planLevelKey, type PlanLevelMap } from '../utils/planQuestionPairs'
import { hasPracticePassage, type PracticeQuestion } from './practice-questions'

export type PracticeLevel = EnglishPlanPair['level'] | 'auto'
export type LevelPractice = { owner: string; level: PracticeLevel; questions: PracticeQuestion[] }

export function levelPracticeQuestions(
  words: WordEntry[], vocabulary: WordEntry[], owner: string, level: PracticeLevel, levels: PlanLevelMap,
) {
  // Multiple lessons can point to the same verified sense and spelling.
  const entries = new Map<string, WordEntry>()
  for (const entry of words) {
    if (!entry.id) throw new Error('单词信息不完整，请刷新词库后重试。')
    const key = planLevelKey(entry)
    if (!entries.has(key)) entries.set(key, entry)
  }
  const batch = Array.from(entries, ([key, entry]) => {
    const saved = levels.get(key) ?? initialPlanProgress()
    const state = level === 'auto' ? saved : { ...saved, level, mastered: level === 5 }
    return { key, entry, state, kind: 'consolidate' as const }
  })
  return buildLevelQuestions(batch, Date.now(), hasPracticePassage, { owner, vocabulary })
    .map(slot => ({ ...slot, word: entries.get(slot.key)! }))
}

export async function loadLevelPractice(
  owner: string, words: WordEntry[], vocabulary: WordEntry[], level: PracticeLevel,
): Promise<LevelPractice> {
  const levels = await readEnglishPlanLevels(owner, words, vocabulary)
  return { owner, level, questions: levelPracticeQuestions(words, vocabulary, owner, level, levels) }
}

export function levelPracticeAnswer(
  question: PracticeQuestion,
  result: { finalCorrect: boolean; usedRetry: boolean; usedContextHint?: boolean; answeredAt?: string },
  helped: boolean,
) {
  const { pair, word, type, spellingLevel } = question
  if (!pair || !word.id) throw new Error('缺少等级练习题目。')
  const usedHint = helped || !!result.usedContextHint
  return {
    id: pair.id + ':' + pair.position, pair, wordEntryId: word.id, key: word.id,
    task: exchangeType(type), spellingLevel, at: result.answeredAt ?? new Date().toISOString(),
    correct: result.finalCorrect && !result.usedRetry, usedHint,
    independent: !usedHint && !result.usedRetry && (type !== 'C' || spellingLevel === 6),
  }
}

export type LevelPracticeAnswer = ReturnType<typeof levelPracticeAnswer>

export async function settleLevelPractice(
  practice: LevelPractice, roundId: string, answers: LevelPracticeAnswer[],
) {
  const { error } = await supabase.rpc('settle_english_level_practice', {
    p_owner: practice.owner, p_round: roundId,
    p_manual_level: practice.level === 'auto' ? null : practice.level, p_answers: answers,
  })
  if (error) throw error
}
