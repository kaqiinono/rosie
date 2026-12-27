import { describe, expect, it } from 'vitest'
import { shiftCalendarDay, todayStr } from '@rosie/core/calendar'
import type { EnglishPlanAttempt, EnglishPlanPractice, WeeklyPlan, WeeklyPlanSessionStash, WordEntry } from '@rosie/core'
import { buildConfiguredPlanQuestions, configuredPlanProgress } from '../../../packages/english/src/utils/configuredEnglishPlan'
import { settleStep3, type SessionOutcome } from '../../../packages/english/src/utils/adaptivePlanSettle'
import { planLevel, spellingPool, writingLevel } from '../../../packages/english/src/utils/spellingTraining'
import { resumablePlanSession } from '@rosie/english/utils/weeklyPlanProgress'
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
  it('rotates random questions before repeating a covered format', () => {
    const attempts: EnglishPlanAttempt[] = []
    const plan = fixture('random', attempts)
    for (let i = 0; i < 6; i++) {
      const questions = draw(plan)
      expect(questions).toHaveLength(1)
      const q = questions[0]
      attempts.push({ id: String(i), key, task: q.type, day, at: String(i),
        independent: true, correct: true, spellingLevel: q.spellingLevel })
    }
    expect(new Set(attempts.map(a => a.task)).size).toBe(6)
  })

  it('progresses through spelling levels without filling in unused choices or examples', () => {
    const attempts: EnglishPlanAttempt[] = []
    const plan = fixture('adaptive', attempts)
    const today = todayStr()
    for (const [i, expected] of ['B', 'D', 4, 5, 6, 6].entries()) {
      const [q] = draw(plan)
      expect(q).toMatchObject(typeof expected === 'number' ? { type: 'C', spellingLevel: expected } : { type: expected })
      attempts.push({ id: String(i), key, task: q.type, day: today, at: today + 'T01:00:0' + i + 'Z',
        correct: true, independent: q.type !== 'C' || q.spellingLevel === 6, spellingLevel: q.spellingLevel })
    }
  })

  it('keeps yesterday’s required words in dictation even when only A was practised', () => {
    const today = todayStr()
    const yesterday = shiftCalendarDay(today, -1)
    const words = ['stump', 'common'].map(word => ({
      entry: { ...entry, word }, kind: 'consolidate' as const, met: false,
    }))
    const keys = words.map(w => wordKey(w.entry))
    const attempts = keys.flatMap((key, i) => (['A', 'C'] as const).map((task, j): EnglishPlanAttempt => ({
      key, task, id: key + task, day: yesterday, at: yesterday + 'T10:0' + j + ':00Z',
      correct: true, independent: task === 'A' || i === 0, spellingLevel: task === 'C' ? 6 : undefined,
    })))
    const plan = fixture('adaptive', [])
    plan.days = [yesterday, today].map(date => ({ date, newWordKeys: keys }))
    plan.progress = { [yesterday]: { quizDone: true, wordAttempts: attempts } }
    const questions = buildConfiguredPlanQuestions(plan, words, 42, () => true)
    expect(questions).toHaveLength(2)
    expect(questions).toContainEqual({ key: keys[0], kind: 'consolidate', type: 'C', spellingLevel: 6 })
    expect(questions).toContainEqual({ key: keys[1], kind: 'consolidate', type: 'C', spellingLevel: 4 })
    expect(buildConfiguredPlanQuestions(plan, [{ ...words[0], kind: 'preview' }], 42, () => false)[0].type).toBe('B')
  })

  it('uses a fresh gap after a miss, then returns to guided spelling', () => {
    const today = todayStr()
    const attempts: EnglishPlanAttempt[] = [
      { id: '1', key, task: 'D', day: today, at: today + 'T01:00:00Z', correct: true, independent: true },
      { id: '2', key, task: 'C', day: today, at: today + 'T02:00:00Z', correct: false, independent: false, spellingLevel: 4 },
    ]
    const plan = fixture('adaptive', attempts)
    expect(draw(plan)[0].type).toBe('D')
    attempts.push({ ...attempts[0], id: '3', at: today + 'T03:00:00Z' })
    expect(draw(plan)[0]).toMatchObject({ type: 'C', spellingLevel: 4 })
  })
  it('offers context only in an extra round after independent spelling today', () => {
    const today = todayStr()
    const plan = fixture('adaptive', [{ id: '1', key, task: 'C', day: today, at: today,
      correct: true, independent: true, spellingLevel: 6 }])
    expect(draw(plan)[0]).toMatchObject({ type: 'C', spellingLevel: 6 })
    const words = [{ entry, kind: 'consolidate' as const, met: true }]
    expect(buildConfiguredPlanQuestions(plan, words, 42, () => true, undefined, today)[0].type).toBe('E')
  })

  it('rebuilds only untouched adaptive choices for previously spelled required words', () => {
    const attempts: EnglishPlanAttempt[] = [{ id: '1', key, task: 'C', day, at: day, correct: true, independent: true }]
    const plan = fixture('adaptive', attempts)
    const snap: WeeklyPlanSessionStash = {
      version: 3, savedAt: day, selectedDate: day, phase: 'quiz', subTask: 'consolidate', studyIdx: 0,
      words: [{ key, kind: 'consolidate' }], quizQs: [{ key, kind: 'consolidate', type: 'B' }],
      curQ: 0, quizResults: [],
    }
    expect(resumablePlanSession(plan, snap)).toBeNull()
    expect(resumablePlanSession(fixture('random', attempts), snap)).toBe(snap)
    expect(resumablePlanSession(fixture('adaptive', []), snap)).toBe(snap)
    for (const saved of [
      { ...snap, curQ: 1 }, { ...snap, quizResults: [{ key, correct: false }] }, { ...snap, starsAwarded: 1 },
      { ...snap, quizQs: [{ key, type: 'B' as const, kind: 'preview' as const }] },
      { ...snap, quizQs: [{ key, type: 'C' as const, kind: 'consolidate' as const }] },
    ]) expect(resumablePlanSession(plan, saved)).toBe(saved)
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
