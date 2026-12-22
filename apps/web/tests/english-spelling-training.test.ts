import { describe, expect, it } from 'vitest'
import type { EnglishPlanAttempt, EnglishPlanPractice, WeeklyPlan, WordEntry } from '@rosie/core'
import { buildConfiguredPlanQuestions, configuredPlanProgress } from '../../../packages/english/src/utils/configuredEnglishPlan'
import { settleStep3, type SessionOutcome } from '../../../packages/english/src/utils/adaptivePlanSettle'
import { planLevel, spellingPool, writingLevel } from '../../../packages/english/src/utils/spellingTraining'
import { wordKey } from '../../../packages/english/src/utils/english-helpers'
import { parsePlanDataFromSupabase, serializePlanDataForSupabase } from '../../../packages/english/src/utils/weeklyPlanPayload'

const entry: WordEntry = { word: 'tour', ipa: '/tʊr/', unit: 'U5', lesson: 'L3',
  explanation: 'a short visit', example: 'We took a tour of the city.' }
const day = '2026-12-22'
const key = wordKey(entry)
function fixture(mode: EnglishPlanPractice['mode'], wordAttempts: EnglishPlanAttempt[]): WeeklyPlan {
  return { weekStart: day, weekStartDay: 2, newWordsPerDay: 1, unit: 'U5', lesson: 'L3',
    days: [{ date: day, newWordKeys: [key] }], progress: { [day]: { quizDone: false, wordAttempts } },
    practice: { mode, consolidateTypes: ['A', 'B', 'C', 'D', 'E', 'F'], previewTypes: ['A'] } }
}
function draw(plan: WeeklyPlan) {
  return buildConfiguredPlanQuestions(plan, [{ entry, kind: 'consolidate', met: false }], 42, () => true)
}

describe('spelling practice', () => {
  it('keeps adjacent teams together but never bundles separate gaps', () => {
    expect(spellingPool(['tour'], entry, 1, 't__r', ['ou', 'au'])).toEqual(['ou', 'au'])
    expect(spellingPool(['tour'], undefined, 1, 't__r', ['au', 'ou'])).toContain('ou')
    const tokens = spellingPool(['be about to do ...'], undefined, 1, 'b_ _b__t t_ d_ ...', ['eaouoo', 'aaouoo'])
    expect(tokens.every(token => !token.includes('_') && token.length <= 3)).toBe(true)
    expect(spellingPool(['tour'], entry, 6).every(token => token.length === 1)).toBe(true)
  })
  it('keeps one question per available format regardless of support level', () => {
    const plan = fixture('all', [])
    for (const spellingMode of ['smart', 'phonics', 'mixed', 'letters'] as const) {
      plan.practice!.spellingMode = spellingMode
      expect(draw(plan).map(q => q.type)).toEqual(['B', 'A', 'D', 'E', 'F', 'C'])
      expect(parsePlanDataFromSupabase(serializePlanDataForSupabase(plan)).practice?.spellingMode).toBe(spellingMode)
    }
  })
  it.each(['random', 'adaptive'] as const)('rotates %s before repeating a covered format', mode => {
    const attempts: EnglishPlanAttempt[] = []
    const plan = fixture(mode, attempts)
    for (let i = 0; i < 6; i++) {
      const questions = draw(plan)
      expect(questions).toHaveLength(1)
      const q = questions[0]
      attempts.push({ id: String(i), key, task: q.type, day, at: String(i),
        independent: true, correct: true, spellingLevel: q.spellingLevel })
    }
    expect(new Set(attempts.map(a => a.task)).size).toBe(6)
    if (mode === 'adaptive') expect(attempts[2]).toMatchObject({ task: 'C', spellingLevel: 6 })
  })
  it('requires a clean independent check after a guided adaptive round', () => {
    const guided: SessionOutcome = { wordKey: key, quizType: 'C', correct: true, usedHelp: true, guidedSpelling: true }
    const clean: SessionOutcome = { wordKey: key, quizType: 'C', correct: true }
    const box = (results: SessionOutcome[]) => settleStep3({
      progressRows: [{ wordKey: key, userId: 'u', planId: 'p', boxIndex: 2, targetBox: null,
        introducedOn: day, status: 'LEARNING', nextReviewDate: null, streakWrong: 0 }],
      results, today: day, masteryByKey: {}, consolidateExemptSet: new Set(),
    }).progressUpdates[0].boxIndex
    expect(box([guided])).toBe(2)
    expect(box([guided, { ...clean, usedRetry: true }])).toBe(2)
    expect(box([guided, clean])).toBe(3)
    expect(box([clean, guided])).toBe(2)
  })
  it('does not credit supported spelling and allows skipping levels', () => {
    const assisted: EnglishPlanAttempt = { id: '1', key, task: 'C', day, at: day,
      independent: false, correct: true, spellingLevel: 4 }
    expect(configuredPlanProgress(fixture('all', [assisted]), day).requiredSpelled).toBe(0)
    expect(planLevel('smart', 'C', [assisted])).toBe(6)
    expect(writingLevel('smart', 3)).toBe(4)
    expect(writingLevel('smart', 4)).toBe(5)
    expect(writingLevel('smart', 5)).toBe(6)
    expect(writingLevel('smart', 4, 2)).toBe(4)
  })
})
