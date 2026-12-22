import { describe, expect, it } from 'vitest'
import {
  bossQuizTypesForWord,
  quizTypesForWord,
  resolveFamiliarityBox,
} from '../../../packages/english/src/utils/adaptivePlanQuizTypes'
import type { AdaptivePlanWordProgress } from '../../../packages/english/src/utils/adaptivePlanTypes'

function row(partial: Partial<AdaptivePlanWordProgress>): AdaptivePlanWordProgress {
  return {
    planId: 'p',
    userId: 'u',
    wordKey: 'w',
    status: 'LEARNING',
    boxIndex: 1,
    targetBox: null,
    streakWrong: 0,
    nextReviewDate: '2026-07-10',
    introducedOn: '2026-07-09',
    ...partial,
  }
}

describe('adaptivePlanQuizTypes', () => {
  it('schedules the five stages without inventing missing context questions', () => {
    expect([1, 2, 3, 4, 5].map(boxIndex => quizTypesForWord(row({ boxIndex })))).toEqual([
      ['B'], ['A', 'D'], ['D', 'C'], ['D', 'C'], ['C'],
    ])
  })

  it('uses the planned stage for a familiar word that skips directly to stage 3', () => {
    const pending = row({ status: 'LEARNING_PENDING', boxIndex: null, targetBox: 3 })
    expect(quizTypesForWord(pending)).toEqual(['D', 'C'])
  })

  it('falls back to mastery stage when no box', () => {
    expect(resolveFamiliarityBox(undefined, { correct: 0, incorrect: 0, lastSeen: '', stage: 0 })).toBe(1)
    expect(resolveFamiliarityBox(undefined, { correct: 0, incorrect: 0, lastSeen: '', stage: 3 })).toBe(3)
    expect(resolveFamiliarityBox(undefined, { correct: 0, incorrect: 0, lastSeen: '', stage: 5 })).toBe(5)
  })
})

describe('bossQuizTypesForWord', () => {
  it('always uses formal spelling and ignores legacy tier', () => {
    for (const tier of [0, 1, 2, 3, 7]) {
      expect(bossQuizTypesForWord(row({ boxIndex: 1 }), undefined, tier)).toEqual(['C'])
      expect(bossQuizTypesForWord(row({ boxIndex: 5 }), undefined, tier)).toEqual(['C'])
    }
  })
})
