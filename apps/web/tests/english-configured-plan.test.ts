import { describe, expect, it } from 'vitest'
import {
  buildConfiguredPlanDays,
  buildConfiguredPlanQuestions,
  mergeConfiguredPlanDay,
  configuredPlanProgress,
} from '@rosie/english/utils/configuredEnglishPlan'
import type { EnglishPlanAttempt, WeeklyPlan, WordEntry } from '@rosie/core'
import { supportsPlanType } from '@rosie/english/utils/planQuestionMaterials'
import { createExampleQuestionPicker, hasExampleQuestion } from '@rosie/english/word-rounds/example-question'
import { dictationWords } from '@rosie/english/word-rounds/dictation-scope'
import { parsePlanDataFromSupabase, serializePlanDataForSupabase } from '@rosie/english/utils/weeklyPlanPayload'

const dates = ['2026-12-10', '2026-12-11', '2026-12-12']
const required = Array.from({ length: 40 }, (_, i) => `u::required::${i}`)
const preview = Array.from({ length: 10 }, (_, i) => `u::preview::${i}`)
const { days } = buildConfiguredPlanDays(dates, required, [{ keys: preview, perDay: 4 }])
const plan: WeeklyPlan = {
  weekStart: dates[0], weekStartDay: 4, newWordsPerDay: 44, unit: 'u', lesson: 'required,preview',
  days, progress: {}, practice: { mode: 'adaptive', consolidateTypes: ['C'], previewTypes: ['A'] },
  wordKinds: Object.fromEntries(preview.map(key => [key, 'preview'])),
}

describe('configured English plans', () => {
  const empire: WordEntry = {
    stage: 'PS G2', unit: 'Unit 1 (PS G2)', lesson: 'Lesson 1', word: 'empire', explanation: 'lands ruled together',
    example: 'The empire stretched across the sea.',
  }
  const word = { entry: empire, kind: 'consolidate' as const, met: false }

  it('creates C, E and F from a PS G2 entry and preserves the generated questions in a snapshot', () => {
    const selected: WeeklyPlan = { ...plan, practice: { mode: 'all', consolidateTypes: ['C', 'E', 'F'], previewTypes: ['F'] } }
    expect(parsePlanDataFromSupabase(serializePlanDataForSupabase(selected)).practice).toEqual(selected.practice)
    const slots = buildConfiguredPlanQuestions(selected, [word], 42, () => false)
    expect(slots.map(slot => slot.type)).toEqual(['C', 'E', 'F'])
    expect(slots[0]).not.toHaveProperty('mask')
    const [, gap, sentence] = JSON.parse(JSON.stringify(slots)) as typeof slots
    if (gap.type !== 'E' || sentence.type !== 'F') throw new Error('Missing practice question')
    expect(gap.options.some(option => {
      let i = 0
      return gap.mask.replace(/_/g, () => option[i++]) === empire.word
    })).toBe(true)
    expect(sentence.prompt).toBe('The ______ stretched across the sea.')
    expect(new Set(sentence.options).size).toBeGreaterThan(1)
    expect(sentence.options).toContain(sentence.answer)
    expect(sentence.answer).toBe('empire')
  })

  it('only uses supported formats when drawing a random preview question', () => {
    const entry = { ...empire, word: '123', example: '' }
    const selected: WeeklyPlan = { ...plan, practice: { mode: 'random', consolidateTypes: ['C'], previewTypes: ['A', 'E', 'F'] } }
    expect(supportsPlanType(entry, 'E', () => false)).toBe(false)
    const slots = buildConfiguredPlanQuestions(selected, [{ ...word, entry, kind: 'preview' }], 42, () => false)
    expect(slots.map(slot => slot.type)).toEqual(['A'])
  })

  it('uses the exact inflected phrase in the example and excludes aliases from the choices', () => {
    const entry = { ...empire, word: 'take off', wordForms: { past: ['took off'] },
      example: 'The plane took off at noon.' }
    const pick = createExampleQuestionPicker([entry, { ...empire, word: 'took off' }], 29)
    const question = pick(entry, 0)
    expect(question?.prompt).toBe('The plane ______ at noon.')
    expect(question?.answer).toBe('took off')
    expect(question?.options.filter(text => text.toLowerCase() === 'took off')).toHaveLength(1)
  })

  it('recognises regular forms and never blanks a substring of a different word', () => {
    const entry = { ...empire, word: 'cat', example: 'We went to the cathedral.' }
    expect(supportsPlanType(entry, 'E', () => false)).toBe(true)
    expect(hasExampleQuestion(entry)).toBe(false)
    expect(hasExampleQuestion({ ...entry, example: undefined })).toBe(false)
    expect(hasExampleQuestion({ ...empire, stage: '5A', example: '' })).toBe(false)
    const cats = { ...entry, example: 'Cats are curious.' }
    expect(createExampleQuestionPicker([cats], 1)(cats, 0)).toMatchObject({
      prompt: '______ are curious.', answer: 'Cats',
    })
  })

  it('keeps the original cross-lesson dictation words without adding them to a filtered word selection', () => {
    const script = { ...empire, stage: '5B', unit: 'Unit 12', lesson: 'Lesson 3', word: 'script' }
    const host = { ...script, lesson: 'Lesson 2', word: 'host' }
    expect(dictationWords([script], [script, host], true)).toEqual([script, host])
    expect(dictationWords([script], [script, host], false)).toEqual([script])
  })

  it('does not count a letter gap or extension sentence as independent full-word spelling', () => {
    const answers: EnglishPlanAttempt[] = (['E', 'F'] as const).map(task => ({
      id: task, key: required[0], task, correct: true, independent: true, day: dates[0], at: dates[0],
    }))
    const saved = mergeConfiguredPlanDay(plan, dates[0], answers, 100)
    const summary = configuredPlanProgress({ ...plan, progress: { [dates[0]]: saved } }, dates[0])
    expect(summary.requiredPractised).toBe(1)
    expect(summary.requiredSpelled).toBe(0)
  })

  it('covers every required word daily and schedules each preview word once', () => {
    expect(days.map(day => day.newWordKeys.filter(key => required.includes(key)).length)).toEqual([40, 40, 40])
    expect(days.flatMap(day => day.newWordKeys.filter(key => preview.includes(key)))).toEqual(preview)
    expect(buildConfiguredPlanDays(dates, required, [{ keys: preview, perDay: 3 }]).unassigned).toEqual([preview[9]])
  })

  it('uses the practised date, not the scheduled date, for independent spelling evidence', () => {
    function spell(date: string, hour: number): EnglishPlanAttempt {
      return { id: `${date}-${hour}`, key: required[0], task: 'C', correct: true, independent: true,
        day: date, at: `${date}T${hour}:00:00Z` }
    }

    const sameDay = {
      [dates[0]]: mergeConfiguredPlanDay(plan, dates[0], [spell(dates[0], 10)], 100),
      [dates[1]]: mergeConfiguredPlanDay(plan, dates[1], [spell(dates[0], 11)], 100),
    }
    expect(configuredPlanProgress({ ...plan, progress: sameDay }, dates[1]).requiredMastered).toBe(0)
    const progress = { ...sameDay,
      [dates[1]]: mergeConfiguredPlanDay({ ...plan, progress: sameDay }, dates[1], [spell(dates[1], 12)], 100) }
    expect(configuredPlanProgress({ ...plan, progress }, dates[1]).requiredMastered).toBe(1)
  })

  it('creates exactly one unassisted spelling prompt per selected word for a spelling-only daily plan', () => {
    const words = required.map((_, index) => ({
      entry: { unit: 'u', lesson: 'required', word: String(index) } as WordEntry,
      kind: 'consolidate' as const,
      met: false,
    }))
    const questions = buildConfiguredPlanQuestions({
      ...plan, planKind: 'daily', practice: { mode: 'all', consolidateTypes: ['C'], previewTypes: ['A'] },
    }, words, 42, () => false)
    expect(questions).toHaveLength(40)
    expect(new Set(questions.map(question => question.key)).size).toBe(40)
    expect(questions.every(question => question.type === 'C' && question.revealedHalf === undefined)).toBe(true)
  })

  it('records that a word was practised while excluding assisted spelling from mastery', () => {
    const attempt: EnglishPlanAttempt = {
      id: 'helped', key: required[0], task: 'C', correct: true, independent: false,
      day: dates[0], at: `${dates[0]}T12:00:00Z`,
    }
    const day = mergeConfiguredPlanDay(plan, dates[0], [attempt, attempt], 100)
    const stats = configuredPlanProgress({ ...plan, progress: { [dates[0]]: day } }, dates[0])
    expect(day.wordAttempts).toHaveLength(1)
    expect(stats.requiredPractised).toBe(1)
    expect(stats.requiredSpelled).toBe(0)
    expect(day.quizDone).toBe(false)
  })
})
