import { describe, expect, it } from 'vitest'
import type { EnglishPlanAttempt, WeeklyPlan, WordEntry } from '@rosie/core'
import { buildConfiguredPlanQuestions, configuredPlanProgress } from '@rosie/english/utils/configuredEnglishPlan'
import { buildQuizQuestions, wordKey } from '@rosie/english/utils/english-helpers'
import { parsePrintTypes, serializePrintTypes } from '@rosie/english/utils/english-practice-print-helpers'
import { questionStars } from '@rosie/english/utils/englishQuestionTypes'
import { parsePlanDataFromSupabase, serializePlanDataForSupabase } from '@rosie/english/utils/weeklyPlanPayload'
import {
  decodeWeeklyPlanProgress, encodeWeeklyPlanProgress, loadLocalSessionSnapshot, weeklySessionStorageKey,
  writeLocalSessionSnapshot,
} from '@rosie/english/utils/weeklyPlanProgress'
import { vocabularyEvidence } from '@rosie/english/components/words/useQuizRunner'

const day = '2026-12-22'
const entry: WordEntry = { id: 'word', unit: 'U5', lesson: 'L3', word: 'tour', explanation: 'a short visit',
  ipa: '/tʊr/', practiceSenseId: 'sense', spellingGroupId: 'spelling' }
const key = wordKey(entry)
const word = { entry, kind: 'consolidate' as const, met: false }
const days = [{ date: day, newWordKeys: [key] }]
const plan: WeeklyPlan = { weekStart: day, weekStartDay: 2, newWordsPerDay: 1, unit: 'U5', lesson: 'L3',
  days, progress: {}, practice: { mode: 'all', consolidateTypes: ['D'], previewTypes: ['E'] } }
const legacyAttempts = (['E', 'D', 'cloze'] as const).map((task, i): EnglishPlanAttempt => ({
  id: String(i), key, task, day, at: day, correct: true, independent: true,
}))

describe('English question codes', () => {
  it('opens old gap selections as D and requires a passage only for E', () => {
    const raw = { days, practice: { mode: 'all', consolidateTypes: ['E'], previewTypes: ['D'] } }
    const loaded = { ...plan, ...parsePlanDataFromSupabase(raw) }
    expect(loaded.practice).toEqual(plan.practice)
    expect(serializePlanDataForSupabase(loaded)).toMatchObject(raw)
    const draw = (hasPassage: boolean) => buildConfiguredPlanQuestions(loaded, [word], 42, () => hasPassage)
    expect(draw(false)).toMatchObject([{ type: 'D', mask: 't__r', answer: 'tour', spellingLevel: 1 }])
    loaded.practice!.consolidateTypes = ['E']
    expect(() => draw(false)).toThrow(/课文/)
    expect(draw(true)).toEqual([{ key, kind: 'consolidate', type: 'E' }])
  })

  it('preserves old attempts, pending questions, answers and indices through cloud and local saves', () => {
    const raw = {
      [day]: { quizDone: false, wordAttempts: legacyAttempts },
      __rosie_session: { version: 3, savedAt: new Date().toISOString(), selectedDate: day,
        phase: 'quiz', subTask: 'all', studyIdx: 0, words: [{ key, kind: 'consolidate' }],
        quizQs: [
          { key, kind: 'consolidate', type: 'E', mask: 't__r', options: ['au', 'ou'], answer: 'tour' },
          { key, kind: 'consolidate', type: 'D' },
        ], curQ: 1, quizResults: [{ key, correct: true, planAttempt: legacyAttempts[0] }] },
    }
    const { progress, pendingSession } = decodeWeeklyPlanProgress(raw)
    expect(progress[day].wordAttempts?.map(a => a.task)).toEqual(['D', 'E', 'cloze'])
    expect(configuredPlanProgress({ ...plan, progress }, day).requiredSpelled).toBe(0)
    expect(pendingSession).toMatchObject({ curQ: 1,
      quizQs: [{ type: 'D', mask: 't__r', options: ['au', 'ou'] }, { type: 'E' }],
      quizResults: [{ planAttempt: { task: 'D' } }] })
    expect(encodeWeeklyPlanProgress(progress, undefined, pendingSession)).toEqual(raw)
    const storageKey = weeklySessionStorageKey('learner', 'plan')
    try {
      writeLocalSessionSnapshot('learner', 'plan', pendingSession!)
      expect(JSON.parse(localStorage.getItem(storageKey)!).stash).toEqual(raw.__rosie_session)
      expect(loadLocalSessionSnapshot('learner', 'plan', true)).toEqual(pendingSession)
    } finally {
      localStorage.removeItem(storageKey)
    }
  })

  it('advances from recognition to D then C without treating E as a spelling attempt', () => {
    const attempts: EnglishPlanAttempt[] = [{ ...legacyAttempts[0], task: 'B' }, { ...legacyAttempts[1], task: 'E' }]
    const adaptive: WeeklyPlan = { ...plan, practice: { ...plan.practice!, mode: 'adaptive' },
      progress: { [day]: { quizDone: false, wordAttempts: attempts } } }
    const draw = () => buildConfiguredPlanQuestions(adaptive, [word], 42, () => true)
    expect(draw()).toMatchObject([{ type: 'D', spellingLevel: 1 }])
    attempts.push({ ...legacyAttempts[0], id: 'gap', task: 'D', spellingLevel: 1 })
    expect(draw()).toMatchObject([{ type: 'C', spellingLevel: 6 }])
  })

  it('credits passage use but never scores letter gaps as independent writing', () => {
    const correct = { finalCorrect: true, usedRetry: false }
    expect(vocabularyEvidence({ word: entry, type: 'D' }, correct, false)).toBeUndefined()
    for (const type of ['E', 'F'] as const) {
      expect(vocabularyEvidence({ word: entry, type }, correct, false)).toMatchObject({ skill: 'usage', targetId: 'sense' })
    }
    expect([questionStars('D'), questionStars('E'), questionStars('F')]).toEqual([1, 2, 1])
  })

  it('converts old passage print links and keeps choice labels independent of question codes', () => {
    expect(parsePrintTypes('D,E,A')).toEqual(['A', 'E'])
    expect(serializePrintTypes(['E'])).toBe('E')
    expect(buildQuizQuestions([entry], ['C', 'E', 'A'], 42, () => true).map(q => q.type)).toEqual(['A', 'E', 'C'])
    expect(buildQuizQuestions([entry], ['E'], 42, () => false)).toEqual([])
  })
})
