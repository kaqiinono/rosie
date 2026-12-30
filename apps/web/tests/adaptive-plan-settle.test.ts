import { describe, it, expect } from 'vitest'
import type { WordEntry, WordMasteryMap, WeeklyPlan } from '../../../packages/core/src/type'
import type {
  AdaptivePlanStats,
  AdaptivePlanWordProgress,
} from '../../../packages/english/src/utils/adaptivePlanTypes'
import {
  type SessionOutcome,
  collapseSessionOutcomes,
  buildConsolidateExemptSet,
  settleStep3,
  settleBossFirstPass,
} from '../../../packages/english/src/utils/adaptivePlanSettle'

const TODAY = '2026-07-09'

const row = (
  wordKey: string,
  overrides: Partial<AdaptivePlanWordProgress> = {},
): AdaptivePlanWordProgress => ({
  planId: 'plan-1',
  userId: 'user-1',
  wordKey,
  status: 'LEARNING',
  boxIndex: 2,
  targetBox: null,
  streakWrong: 0,
  nextReviewDate: TODAY,
  introducedOn: TODAY,
  ...overrides,
})

const stats = (overrides: Partial<AdaptivePlanStats> = {}): AdaptivePlanStats => ({
  bossFailStreak: 0,
  bossQuestionTier: 1,
  everActivatedCount: 0,
  totalActivatedCount: 0,
  lastBossActivatedCount: 0,
  ...overrides,
})

const vocab: WordEntry[] = [
  { unit: 'U1', lesson: 'L1', word: 'cat', explanation: 'a cat' },
  { unit: 'U1', lesson: 'L1', word: 'dog', explanation: 'a dog' },
  { unit: 'U1', lesson: 'L2', word: 'bird', explanation: 'a bird' },
]

const weeklyPlan: WeeklyPlan = {
  weekStart: '2026-07-03',
  unit: 'U1',
  lesson: 'L1',
  weekStartDay: 4,
  newWordsPerDay: 3,
  progress: {},
  days: [
    { date: '2026-07-03', newWordKeys: ['U1::L1::cat', 'U1::L1::dog'] },
    { date: '2026-07-04', newWordKeys: ['U1::L2::bird'] },
    ...Array.from({ length: 5 }, (_, i) => ({
      date: `2026-07-0${5 + i}`,
      newWordKeys: [] as string[],
    })),
  ],
  previewLessonKeys: ['U1::L2'],
}

describe('collapseSessionOutcomes', () => {
  it('last write wins per wordKey', () => {
    const m = collapseSessionOutcomes([
      { wordKey: 'a', correct: false },
      { wordKey: 'b', correct: true },
      { wordKey: 'a', correct: true },
    ])
    expect(m.get('a')).toBe(true)
    expect(m.get('b')).toBe(true)
  })
})

describe('buildConsolidateExemptSet', () => {
  it('returns consolidate keys from active weekly plan', () => {
    const exempt = buildConsolidateExemptSet(weeklyPlan, vocab)
    expect(exempt.has('U1::L1::cat')).toBe(true)
    expect(exempt.has('U1::L1::dog')).toBe(true)
    expect(exempt.has('U1::L2::bird')).toBe(false)
  })

  it('returns empty set when no active plan', () => {
    expect(buildConsolidateExemptSet(null, vocab).size).toBe(0)
  })
})

describe('settleStep3', () => {
  it('never lets a correct second question cancel a missed core task', () => {
    const out = settleStep3({
      progressRows: [row('a', { boxIndex: 1 }), row('b'), row('c', { boxIndex: 5 })],
      results: [
        { wordKey: 'a', quizType: 'B', correct: false },
        { wordKey: 'a', quizType: 'F', correct: true },
        { wordKey: 'b', quizType: 'A', correct: false },
        { wordKey: 'b', quizType: 'D', correct: true },
        { wordKey: 'c', quizType: 'E', correct: true },
      ],
      masteryByKey: {}, consolidateExemptSet: new Set(), today: TODAY,
    })
    expect(out.progressUpdates).toHaveLength(2)
    expect(out.progressUpdates).toEqual(expect.arrayContaining([
      expect.objectContaining({ wordKey: 'a', boxIndex: 1, streakWrong: 1 }),
      expect.objectContaining({ wordKey: 'b', boxIndex: 2, streakWrong: 1 }),
    ]))
    expect(out.masteryPatches).toEqual([])
  })

  it('requires a clean first try on the planned level, and independent spelling in stage 5', () => {
    const out = settleStep3({
      progressRows: [3, 4, 5].map(boxIndex => row(String(boxIndex), { boxIndex })),
      results: [
        { wordKey: '3', quizType: 'C', correct: true, spellingLevel: 4, plannedSpelling: true, usedRetry: true },
        { wordKey: '4', quizType: 'C', correct: true, spellingLevel: 5, usedHelp: true, usedHelpCount: 1 },
        { wordKey: '5', quizType: 'C', correct: true, spellingLevel: 5, plannedSpelling: true },
      ],
      masteryByKey: {}, consolidateExemptSet: new Set(), today: TODAY,
    })
    expect(out.progressUpdates).toHaveLength(3)
    for (const item of out.progressUpdates) {
      expect(item).toMatchObject({ status: 'LEARNING', boxIndex: Number(item.wordKey), streakWrong: 1 })
    }
    expect(out.masteryPatches).toEqual([])
  })

  it('promotes words that were never wrong in the session', () => {
    const key = 'U1::L1::cat'
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 2 })],
      results: [{ wordKey: key, correct: true }],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      today: TODAY,
    })
    expect(out.progressUpdates).toHaveLength(1)
    expect(out.progressUpdates[0].boxIndex).toBe(3)
    expect(out.progressUpdates[0].streakWrong).toBe(0)
  })

  it('does not promote after help or retry even when the answer is correct', () => {
    const key = 'U1::L1::cat'
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 2 })],
      results: [{ wordKey: key, correct: true, quizType: 'A', usedHelp: true }],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      today: TODAY,
    })
    expect(out.progressUpdates[0].boxIndex).toBe(2)
    expect(out.progressUpdates[0].streakWrong).toBe(1)
    expect(out.masteryPatches).toHaveLength(0)
  })

  it('keeps wrong-then-correct words at the same stage for later main-line validation', () => {
    const key = 'U1::L1::cat'
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 3, streakWrong: 1 })],
      results: [
        { wordKey: key, correct: false },
        { wordKey: key, correct: true },
      ],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      today: TODAY,
    })
    expect(out.progressUpdates).toHaveLength(1)
    expect(out.progressUpdates[0].boxIndex).toBe(3)
    expect(out.progressUpdates[0].streakWrong).toBe(2)
    expect(out.progressUpdates[0].nextReviewDate).toBeNull()
  })

  it('wrong-then-correct never regresses mastery (final outcome collapses to correct)', () => {
    const key = 'U1::L1::cat'
    const masteryByKey: WordMasteryMap = {
      [key]: { correct: 5, incorrect: 0, lastSeen: '2026-07-08', stage: 2 },
    }
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 2 })],
      results: [
        { wordKey: key, correct: false },
        { wordKey: key, correct: true },
      ],
      masteryByKey,
      consolidateExemptSet: new Set(),
      today: TODAY,
    })
    // Demoted to Box 1 → below the advance threshold, and never regressed.
    expect(out.masteryPatches).toHaveLength(0)
  })

  it('clean correct at high box advances mastery', () => {
    const key = 'U1::L1::cat'
    const masteryByKey: WordMasteryMap = {
      [key]: { correct: 5, incorrect: 0, lastSeen: '2026-07-08', stage: 2 },
    }
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 2 })],
      results: [{ wordKey: key, correct: true }],
      masteryByKey,
      consolidateExemptSet: new Set(),
      today: TODAY,
    })
    expect(out.masteryPatches).toHaveLength(1)
    expect(out.masteryPatches[0].wordKey).toBe(key)
    expect(out.masteryPatches[0].info.stage).toBe(3)
  })

  it('patch for a word with no prior mastery record stamps lastSeen (never empty string)', () => {
    // A brand-new record defaults to lastSeen '' — sent as-is it breaks the
    // Postgres DATE column (error 22007 "invalid input syntax for type date").
    const key = 'U1::L1::cat'
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 3 })],
      results: [{ wordKey: key, correct: true }],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      today: TODAY,
    })
    expect(out.masteryPatches).toHaveLength(1)
    expect(out.masteryPatches[0].info.lastSeen).toBe(TODAY)
  })

  it('exempt consolidate key blocks regress on final wrong', () => {
    const key = 'U1::L1::cat'
    const masteryByKey: WordMasteryMap = {
      [key]: { correct: 5, incorrect: 0, lastSeen: '2026-07-08', stage: 3 },
    }
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 4, streakWrong: 1 })],
      results: [{ wordKey: key, correct: false }],
      masteryByKey,
      consolidateExemptSet: new Set([key]),
      today: TODAY,
    })
    expect(out.progressUpdates[0].streakWrong).toBe(2)
    expect(out.masteryPatches).toHaveLength(0)
  })

  it('regresses when final wrong, streakWrong>=2, not exempt', () => {
    const key = 'U1::L2::bird'
    const masteryByKey: WordMasteryMap = {
      [key]: { correct: 5, incorrect: 0, lastSeen: '2026-07-08', stage: 3 },
    }
    const out = settleStep3({
      progressRows: [row(key, { boxIndex: 4, streakWrong: 1 })],
      results: [{ wordKey: key, correct: false }],
      masteryByKey,
      consolidateExemptSet: buildConsolidateExemptSet(weeklyPlan, vocab),
      today: TODAY,
    })
    expect(out.masteryPatches).toHaveLength(1)
    expect(out.masteryPatches[0].info.stage).toBe(1)
    expect(out.masteryPatches[0].info.isHard).toBe(true)
  })
})

describe('settleBossFirstPass', () => {
  it('failed Boss keeps the entire frozen cohort in Boss waiting', () => {
    const good = 'U1::L1::cat'
    const bad = 'U1::L1::dog'
    const out = settleBossFirstPass({
      progressRows: [
        row(good, { boxIndex: 2 }),
        row(bad, { boxIndex: 4, streakWrong: 0 }),
      ],
      firstPassResults: [
        { wordKey: good, correct: true },
        { wordKey: bad, correct: false },
      ],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      currentStats: stats(),
      today: TODAY,
      bossPassed: false,
    })
    const goodRow = out.progressUpdates.find(r => r.wordKey === good)!
    const badRow = out.progressUpdates.find(r => r.wordKey === bad)!
    expect(goodRow.status).toBe('LEARNING_PENDING')
    expect(goodRow.boxIndex).toBe(5)
    expect(badRow.status).toBe('LEARNING_PENDING')
    expect(badRow.boxIndex).toBe(5)
  })

  it('sink correct does not promote box', () => {
    const key = 'U1::L1::dog'
    const out = settleBossFirstPass({
      progressRows: [row(key, { boxIndex: 4 })],
      firstPassResults: [{ wordKey: key, correct: false }],
      sinkResults: [{ wordKey: key, correct: true }],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      currentStats: stats(),
      today: TODAY,
      bossPassed: false,
    })
    expect(out.progressUpdates[0].boxIndex).toBe(5)
    expect(out.progressUpdates[0].status).toBe('LEARNING_PENDING')
  })

  it('sink correct after first-pass wrong collapses to advance-only mastery', () => {
    const key = 'U1::L1::cat'
    const masteryByKey: WordMasteryMap = {
      [key]: { correct: 5, incorrect: 0, lastSeen: '2026-07-08', stage: 2 },
    }
    const out = settleBossFirstPass({
      progressRows: [row(key, { boxIndex: 2 })],
      firstPassResults: [{ wordKey: key, correct: false }],
      sinkResults: [{ wordKey: key, correct: true }],
      masteryByKey,
      consolidateExemptSet: new Set(),
      currentStats: stats(),
      today: TODAY,
      bossPassed: false,
    })
    expect(out.masteryPatches).toHaveLength(0)
    expect(out.masteryPatches.some(p => p.info.isHard)).toBe(false)
  })

  it('increments bossFailStreak without lowering formal Boss difficulty', () => {
    const out = settleBossFirstPass({
      progressRows: [row('a'), row('b'), row('c'), row('d'), row('e')],
      firstPassResults: [
        { wordKey: 'a', correct: true },
        { wordKey: 'b', correct: false },
        { wordKey: 'c', correct: false },
        { wordKey: 'd', correct: false },
        { wordKey: 'e', correct: false },
      ],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      currentStats: stats({ bossFailStreak: 1, bossQuestionTier: 2 }),
      today: TODAY,
      bossPassed: false,
    })
    expect(out.planStatsPatch.bossFailStreak).toBe(2)
    expect(out.planStatsPatch.bossQuestionTier).toBeUndefined()
  })

  it('increments bossFailStreak (but not tier) in the 60–85% band', () => {
    const out = settleBossFirstPass({
      progressRows: [row('a'), row('b'), row('c'), row('d'), row('e')],
      firstPassResults: [
        { wordKey: 'a', correct: true },
        { wordKey: 'b', correct: true },
        { wordKey: 'c', correct: true },
        { wordKey: 'd', correct: false },
        { wordKey: 'e', correct: false },
      ],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      currentStats: stats({ bossFailStreak: 1, bossQuestionTier: 2 }),
      today: TODAY,
      bossPassed: false,
    })
    expect(out.planStatsPatch.bossFailStreak).toBe(2)
    expect(out.planStatsPatch.bossQuestionTier).toBeUndefined()
  })

  it('resets bossFailStreak on pass >=85% with sink cleared', () => {
    const out = settleBossFirstPass({
      progressRows: [row('a'), row('b'), row('c'), row('d'), row('e'), row('f'), row('g')],
      firstPassResults: [
        { wordKey: 'a', correct: true },
        { wordKey: 'b', correct: true },
        { wordKey: 'c', correct: true },
        { wordKey: 'd', correct: true },
        { wordKey: 'e', correct: true },
        { wordKey: 'f', correct: true },
        { wordKey: 'g', correct: false },
      ],
      sinkResults: [{ wordKey: 'g', correct: true }],
      masteryByKey: {},
      consolidateExemptSet: new Set(),
      currentStats: stats({ bossFailStreak: 2, bossQuestionTier: 2 }),
      today: TODAY,
      bossPassed: true,
    })
    expect(out.planStatsPatch.bossFailStreak).toBe(0)
  })
})

describe('shared first-attempt progression', () => {
  const settle = (results: SessionOutcome[]) => settleStep3({
    progressRows: [row('a', { boxIndex: 3 })], results,
    masteryByKey: {}, consolidateExemptSet: new Set(), today: TODAY,
  }).progressUpdates
  const pair = (first: boolean, second: boolean): SessionOutcome[] => [
    { wordKey: 'a', quizType: 'C', spellingLevel: 5, plannedSpelling: true, usedHelp: true,
      correct: first, pair: { id: 'r', position: 1, level: 2 } },
    { wordKey: 'a', quizType: 'C', spellingLevel: 6, correct: second,
      pair: { id: 'r', position: 2, level: 2 } },
  ]

  it('advances, holds or drops one level on first submissions, ignoring repair successes', () => {
    expect(settle(pair(true, true))[0].boxIndex).toBe(4)
    expect(settle(pair(false, true))[0].boxIndex).toBe(3)
    expect(settle([...pair(false, false), { wordKey: 'a', correct: true, quizType: 'C' }])[0])
      .toMatchObject({ boxIndex: 2, streakWrong: 1 })
    const answers = pair(true, true)
    answers[1].usedRetry = true
    expect(settle(answers)[0].boxIndex).toBe(3)
    answers[1].usedRetry = false
    answers[0].usedHint = true
    expect(settle(answers)[0].boxIndex).toBe(3)
  })

  it('ignores partial pairs, duplicates and cross-round results', () => {
    const [a, b] = pair(true, true)
    expect(settle([a])).toEqual([])
    expect(settle([a, a, b])).toEqual([])
    expect(settle([a, { ...b, pair: { ...b.pair!, id: 'other' } }])).toEqual([])
  })

  it('counts context at Lv4 and requires unaided C6 to enter Boss waiting', () => {
    const answers: SessionOutcome[] = [
      { wordKey: 'a', quizType: 'F', correct: false, pair: { id: 'e', position: 1, level: 4 } },
      { wordKey: 'a', quizType: 'C', spellingLevel: 6, correct: true, pair: { id: 'e', position: 2, level: 4 } },
    ]
    expect(settle(answers)[0]).toMatchObject({ status: 'LEARNING', boxIndex: 5 })
    answers[0].correct = true
    answers[1].usedHelp = true
    expect(settle(answers)[0].status).toBe('LEARNING')
    answers[1].usedHelp = false
    expect(settle(answers)[0]).toMatchObject({
      status: 'LEARNING_PENDING', boxIndex: 5, targetBox: null, levelState: { mastered: true, F: 1 },
    })
  })
})
