import { describe, it, expect } from 'vitest'
import { SAMPLE_WORDS_4B } from '../../../packages/english/src/utils/english-data-4b'
import { wordKey } from '../../../packages/english/src/utils/english-helpers'
import { buildAdaptiveQuestions } from '../../../packages/english/src/utils/adaptivePlanQuestions'
import { formatQuizTypes, simulateAdaptivePlan } from '../../../packages/english/src/utils/adaptivePlanSimulate'
import type {
  AdaptivePlanWordProgress,
  AdaptiveWordPlan,
} from '../../../packages/english/src/utils/adaptivePlanTypes'
import { activateWord } from '../../../packages/english/src/utils/adaptivePlanBoxes'

const PLAN: AdaptiveWordPlan = {
  id: 'sim-plan',
  userId: 'user-1',
  title: '4B 模拟',
  scope: { stages: ['4B'] },
  newWordsPerDay: 10,
  reviewCap: 40,
  reviewBatchSize: 20,
  backlogFuse: 50,
  bossEveryNNew: 50,
  bossStubbornThreshold: 15,
  bossPackLimit: 50,
  mode: 'normal',
  status: 'active',
  stats: {
    bossFailStreak: 0,
    bossQuestionTier: 1,
    everActivatedCount: 0,
    totalActivatedCount: 0,
    lastBossActivatedCount: 0,
  },
  createdAt: '2026-07-01T00:00:00Z',
  updatedAt: '2026-07-01T00:00:00Z',
}

describe('simulateAdaptivePlan', () => {
  it('simulates 4B all-correct path with 10 words/day', () => {
    const keys = SAMPLE_WORDS_4B.map((w) => wordKey(w))
    const result = simulateAdaptivePlan({
      plan: PLAN,
      wordKeys: keys,
      startDate: '2026-07-01',
      maxDays: 500,
    })

    expect(result.completed).toBe(true)
    expect(result.days.length).toBeGreaterThan(0)

    const day1 = result.days[0]
    expect(day1.newWordKeys).toHaveLength(10)
    expect(day1.reviewWordKeys).toHaveLength(0)
    expect(day1.studyCount).toBe(10)

    const totalIntroduced = result.days.reduce((n, d) => n + d.newWordKeys.length, 0)
    expect(totalIntroduced).toBe(keys.length)

    const firstWord = keys[0]
    const masteryDay = result.wordMasteryDay.get(firstWord)
    expect(masteryDay).toBeGreaterThan(0)
  })

  it('starts with B alone when there is no context material', () => {
    const keys = ['U1::L1::alpha', 'U1::L1::beta']
    const result = simulateAdaptivePlan({
      plan: { ...PLAN, newWordsPerDay: 1 },
      wordKeys: keys,
      startDate: '2026-07-01',
      maxDays: 30,
    })
    const day1 = result.days[0]
    const alphaFinal = day1.touches.find(
      (t) => t.wordKey === 'U1::L1::alpha' && t.phase === 'step3_final',
    )
    expect(alphaFinal?.quizTypes).toEqual(['B'])
    expect(day1.touches.some((t) => t.wordKey === 'U1::L1::alpha' && t.phase === 'study')).toBe(
      true,
    )
  })

  it('projects a complete 11-question path, with complementary contexts and one test per review', () => {
    const entry = { stage: '5A', unit: 'Unit 2', lesson: 'Lesson 1', word: 'absorb',
      explanation: 'to take in', example: 'Plants absorb water.' }
    const key = wordKey(entry)
    const result = simulateAdaptivePlan({ plan: PLAN, wordKeys: [key], vocab: [entry] })
    expect(result.completed).toBe(true)
    expect(result.days.map(day => day.totalQuestions)).toEqual([2, 2, 2, 2, 2, 1])
    const quizzes = result.days.flatMap(day => day.touches.filter(t => t.phase !== 'study'))
    expect(quizzes[0].quizTypes[0]).toBe('B')
    expect(quizzes[4].quizTypes[1]).toBe('C')
    expect([quizzes[0].quizTypes[1], quizzes[4].quizTypes[0]].sort()).toEqual(['E', 'F'])
    expect(quizzes.slice(1, 4).map(q => q.quizTypes)).toEqual([['A', 'D'], ['D', 'C'], ['D', 'C']])
    expect(quizzes[5].quizTypes).toEqual(['C'])
    expect(quizzes.map(q => q.spellingLevels)).toEqual([{}, { D: 1 }, { D: 2, C: 4 }, { D: 3, C: 5 }, { C: 6 }, { C: 6 }])
    expect(formatQuizTypes(quizzes[2].quizTypes, quizzes[2].spellingLevels)).toContain('D 单词挖空 L2')
    quizzes.forEach((touch, index) => {
      const row: AdaptivePlanWordProgress = {
        planId: PLAN.id, userId: PLAN.userId, wordKey: key, boxIndex: touch.boxBefore, status: touch.statusBefore,
        streakWrong: 0, targetBox: null, nextReviewDate: null, introducedOn: null,
      }
      const slots = buildAdaptiveQuestions({
        keys: [key], rows: [row], masteryMap: {}, vocab: [entry], planId: PLAN.id,
        seed: 100 + index, boss: touch.phase === 'boss',
      })
      expect(slots.map(slot => slot.type)).toEqual(touch.quizTypes)
      for (const slot of slots) expect(slot.spellingLevel).toBe(touch.spellingLevels?.[slot.type])
    })
  })

  it('omits both context slots when unavailable and uses the real mastery-based starting box', () => {
    const entry = { stage: 'other', unit: 'U1', lesson: 'L1', word: 'alpha', explanation: 'the first' }
    const key = wordKey(entry)
    const options = { plan: PLAN, wordKeys: [key], vocab: [entry] }
    expect(simulateAdaptivePlan(options).days.map(day => day.totalQuestions)).toEqual([1, 2, 2, 2, 1, 1])
    const known = { ...options, masteryMap: { [key]: { correct: 5, incorrect: 0, lastSeen: '2026-07-01', stage: 5 } } }
    expect(simulateAdaptivePlan(known).days).toEqual([])
    expect(simulateAdaptivePlan({ ...known, forceChallenge: true }).days.map(day => day.totalQuestions))
      .toEqual([2, 2, 1, 1])
  })

  it('counts only frozen words when a Boss batch postpones other reviews', () => {
    const result = simulateAdaptivePlan({
      plan: { ...PLAN, bossEveryNNew: 1, newWordsPerDay: 1 },
      wordKeys: ['U1::L1::alpha', 'U1::L1::beta'],
    })
    const firstBoss = result.days.find(day => day.mode === 'boss')!
    expect(firstBoss.reviewWordKeys).toEqual([])
    expect(firstBoss.bossWordKeys).toEqual(['U1::L1::alpha'])
    expect(firstBoss.totalQuestions).toBe(1)
  })

  it('uses saved progress as baseline and can immediately run another batch', () => {
    const keys = Array.from({ length: 15 }, (_, i) => `U1::L1::w${i}`)
    const today = '2026-08-01'
    const tomorrow = '2026-08-02'
    const progressedRows: AdaptivePlanWordProgress[] = keys.map((key, i) => {
      if (i < 5) {
        return {
          planId: PLAN.id,
          userId: 'user-1',
          wordKey: key,
          status: 'LEARNING',
          boxIndex: 2,
          targetBox: null,
          streakWrong: 0,
          nextReviewDate: tomorrow,
          introducedOn: today,
        }
      }
      return {
        planId: PLAN.id,
        userId: 'user-1',
        wordKey: key,
        status: 'NOT_STARTED',
        boxIndex: null,
        targetBox: null,
        streakWrong: 0,
        nextReviewDate: null,
        introducedOn: null,
      }
    })

    const result = simulateAdaptivePlan({
      plan: {
        ...PLAN,
        newWordsPerDay: 5,
        stats: {
          ...PLAN.stats,
          totalActivatedCount: 5,
          everActivatedCount: 5,
        },
      },
      wordKeys: keys,
      initialRows: progressedRows,
      startDate: today,
      maxDays: 30,
    })

    expect(result.resumedFromProgress).toBe(true)
    expect(result.baseline.date).toBe(today)

    const day1 = result.days[0]
    expect(day1.date).toBe(today)
    expect(day1.newWordKeys).toHaveLength(5)
    expect(day1.reviewWordKeys).toHaveLength(5)
    expect(day1.cumulative.totalActivated).toBe(10)

    const day2 = result.days[1]
    expect(day2.date).toBe(tomorrow)
    expect(day2.reviewWordKeys).toHaveLength(10)
    expect(day2.newWordKeys).toHaveLength(5)
    expect(day2.cumulative.totalActivated).toBe(15)
    expect(new Set(day2.touches.map((t) => t.wordKey)).size).toBe(15)
  })

  it('resumes from saved progress and projects fewer remaining days', () => {
    const keys = ['U1::L1::a', 'U1::L1::b', 'U1::L1::c']
    const fresh = simulateAdaptivePlan({
      plan: { ...PLAN, newWordsPerDay: 1 },
      wordKeys: keys,
      startDate: '2026-07-01',
      maxDays: 60,
    })

    const progressedRows: AdaptivePlanWordProgress[] = [
      {
        planId: PLAN.id,
        userId: 'user-1',
        wordKey: 'U1::L1::a',
        status: 'MASTERED',
        boxIndex: null,
        targetBox: null,
        streakWrong: 0,
        nextReviewDate: null,
        introducedOn: '2026-07-01',
      },
      activateWord(
        {
          planId: PLAN.id,
          userId: 'user-1',
          wordKey: 'U1::L1::b',
          status: 'LEARNING',
          boxIndex: 3,
          targetBox: null,
          streakWrong: 0,
          nextReviewDate: '2026-07-10',
          introducedOn: '2026-07-05',
        },
        '2026-07-10',
      ),
      {
        planId: PLAN.id,
        userId: 'user-1',
        wordKey: 'U1::L1::c',
        status: 'NOT_STARTED',
        boxIndex: null,
        targetBox: null,
        streakWrong: 0,
        nextReviewDate: null,
        introducedOn: null,
      },
    ]

    const resumed = simulateAdaptivePlan({
      plan: {
        ...PLAN,
        newWordsPerDay: 1,
        stats: {
          ...PLAN.stats,
          totalActivatedCount: 2,
          everActivatedCount: 2,
        },
      },
      wordKeys: keys,
      initialRows: progressedRows,
      startDate: '2026-07-10',
      maxDays: 60,
    })

    expect(resumed.resumedFromProgress).toBe(true)
    expect(resumed.baseline.tally.mastered).toBe(1)
    expect(resumed.baseline.tally.learning).toBe(1)
    expect(resumed.baseline.tally.notStarted).toBe(1)
    expect(resumed.days.length).toBeLessThan(fresh.days.length)
  })

  it('has no artificial idle batches between stages', () => {
    const keys = SAMPLE_WORDS_4B.slice(0, 1).map((w) => wordKey(w))
    const result = simulateAdaptivePlan({
      plan: PLAN,
      wordKeys: keys,
      startDate: '2026-07-01',
      maxDays: 500,
    })
    const idle = result.days.filter(
      (d) => d.totalQuestions === 0 && d.bossWordKeys.length === 0,
    )
    expect(idle).toHaveLength(0)
    expect(result.completed).toBe(true)
  })

  it('first batch progresses through all five stages continuously', () => {
    const keys = Array.from({ length: 10 }, (_, i) => `U1::L1::w${i}`)
    const result = simulateAdaptivePlan({
      plan: { ...PLAN, newWordsPerDay: 10 },
      wordKeys: keys,
      startDate: '2026-07-01',
      maxDays: 30,
      captureStageMatrix: true,
    })

    const first = keys[0]!
    const touchDays = result.days
      .filter((d) => d.reviewWordKeys.includes(first) || d.newWordKeys.includes(first))
      .map((d) => d.dayIndex)

    expect(touchDays).toEqual([1, 2, 3, 4, 5])
    // The fifth main-line touch enters Boss waiting; the next batch is the Boss checkpoint.
    expect(result.wordMasteryDay.get(first)).toBe(6)
  })
})
