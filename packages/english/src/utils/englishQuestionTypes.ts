import type { EnglishPlanQuizType, VocabularyEvidence } from '@rosie/core'

type QuestionProfile = {
  label: string
  difficulty: number
  phase: 'practice' | 'final'
  stars: number
  skill: VocabularyEvidence['skill'] | null
}

// Public codes. Keep catalog order stable for selection. Only the difficulty
// within a phase controls progression, never the letter or the display order.
export const PLAN_QUESTION_PROFILES = {
  A: { label: '看释义选单词', difficulty: 20, phase: 'practice', stars: 1, skill: 'meaning' },
  B: { label: '看单词选释义', difficulty: 10, phase: 'practice', stars: 1, skill: 'meaning' },
  C: { label: '看释义默写单词', difficulty: 60, phase: 'final', stars: 2, skill: 'spelling' },
  D: { label: '单词挖空', difficulty: 30, phase: 'practice', stars: 1, skill: null },
  E: { label: '课文语境填空', difficulty: 40, phase: 'practice', stars: 2, skill: 'usage' },
  F: { label: '扩展填空', difficulty: 50, phase: 'practice', stars: 1, skill: 'usage' },
} satisfies Record<EnglishPlanQuizType, QuestionProfile>

export function isPlanQuizType(value: unknown): value is EnglishPlanQuizType {
  return typeof value === 'string' && Object.hasOwn(PLAN_QUESTION_PROFILES, value)
}

export function questionStars(type: EnglishPlanQuizType) {
  return PLAN_QUESTION_PROFILES[type].stars
}
