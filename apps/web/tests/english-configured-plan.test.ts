import { describe, expect, it } from 'vitest'
import {
  buildConfiguredPlanDays,
  buildConfiguredPlanQuestions,
  configuredPreviewAccess,
  configuredRoundWords,
  mergeConfiguredPlanDay,
  configuredPlanProgress,
} from '@rosie/english/utils/configuredEnglishPlan'
import type { EnglishPlanAttempt, WeeklyPlan, WordEntry } from '@rosie/core'
import { getDailySessionWords } from '@rosie/english/utils/english-helpers'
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

describe('preview unlocks by scheduled date', () => {
  const date = dates[0]
  const keys = ['u::required::cat', 'u::required::dog']
  const previews = ['u::preview::sun', 'u::preview::moon', 'u::preview::star']
  const words = [...keys, ...previews].map(key => {
    const [unit, lesson, word] = key.split('::')
    return { entry: { unit, lesson, word, explanation: word } as WordEntry, met: false,
      kind: keys.includes(key) ? 'consolidate' as const : 'preview' as const }
  })
  function fixture(...answers: Partial<EnglishPlanAttempt>[]): WeeklyPlan {
    const wordAttempts = answers.map((answer, i): EnglishPlanAttempt => ({
      id: String(i), key: keys[0], task: 'C', independent: true, correct: true, spellingLevel: 6,
      day: date, at: `${date}T10:00:0${i}Z`, ...answer,
    }))
    return {
      ...plan, days: [{ date, newWordKeys: [...keys, ...previews] }, { date: dates[1], newWordKeys: [...keys, preview[0]] }],
      wordKinds: Object.fromEntries([...previews, preview[0]].map(key => [key, 'preview'])),
      progress: { [date]: { quizDone: false, wordAttempts } },
    }
  }

  it('blocks mixed and preview-only entry until an independent full spelling succeeds', () => {
    const current = fixture({ independent: false }, { correct: false }, { task: 'D' }, { task: 'cloze' },
      { spellingLevel: 4 }, { spellingLevel: 5 }, { key: previews[0] })
    expect(configuredRoundWords(current, date, words, 'all')).toEqual(words.slice(0, 2))
    expect(configuredRoundWords(current, date, words, 'preview')).toEqual([])
  })

  it('keeps unlocks across dates and counts each spelling once per assigned day', () => {
    const current = fixture({}, {}, { correct: false })
    expect(configuredRoundWords(current, date, words, 'preview')).toEqual([words[2]])
    expect(configuredRoundWords(current, date, words, 'consolidate')).toEqual(words.slice(0, 3))
    expect([...configuredPreviewAccess(current, dates[1]).unlocked]).toEqual([previews[0]])
    current.progress[dates[1]] = fixture({ id: 'next', day: dates[1] }).progress[date]
    expect([...configuredPreviewAccess(current, dates[1]).unlocked]).toEqual(previews.slice(0, 2))
    expect([...configuredPreviewAccess(current, date).unlocked]).toEqual([previews[0]])
  })

  it('carries all locked words through a missed day, then rotates previously unlocked words', () => {
    const current = fixture({ usedHint: true })
    current.days = buildConfiguredPlanDays(dates, keys, [{ keys: previews, perDay: 1 }], 'adaptive').days
    expect(current.days.map(day => day.newWordKeys)).toEqual([[...keys, ...previews], keys, keys])
    expect(configuredPreviewAccess(current, dates[1]).unlocked.size).toBe(0)
    current.progress[dates[1]] = fixture(
      { day: dates[1] }, { day: dates[1], key: keys[1] },
    ).progress[date]
    const session = getDailySessionWords(current, words.map(word => word.entry), {}, 1)
    expect(configuredRoundWords(current, dates[1], session, 'preview')).toEqual(words.slice(2, 4))
    const answer = fixture({ id: 'sun', day: dates[1], key: previews[0], task: 'A' })
      .progress[date].wordAttempts![0]
    current.progress[dates[1]] = mergeConfiguredPlanDay(current, dates[1], [answer], 100)
    expect(configuredPlanProgress(current, dates[1])).toMatchObject({
      previewPractised: 1, previewToday: 2, previewTotal: 3, previewCovered: 1,
    })
    expect(configuredRoundWords(current, dates[2], session, 'all')).toEqual([...words.slice(0, 2), words[3]])
    expect(configuredPlanProgress(current, dates[2])).toMatchObject({ previewToday: 2, previewPractised: 0 })
  })

  it('does not cap adaptive unlocks at an old quota or change manual and preview-only schedules', () => {
    const current = fixture({}, { key: keys[1] })
    const groups = [{ keys: previews, perDay: 1 }]
    current.days = buildConfiguredPlanDays(dates, keys, groups).days
    current.practice!.previewDailyCounts = { 'u::preview': 1 }
    expect([...configuredPreviewAccess(current, date).unlocked]).toEqual(previews.slice(0, 2))
    current.practice!.mode = 'all'
    expect([...configuredPreviewAccess(current, date).unlocked]).toEqual([previews[0]])
    expect(configuredPreviewAccess(current, dates[1]).unlocked.size).toBe(0)
    current.practice!.mode = 'adaptive'
    current.days = buildConfiguredPlanDays(dates, [], groups, 'adaptive').days
    expect([...configuredPreviewAccess(current, dates[1]).unlocked]).toEqual([previews[1]])
  })

  it('unlocks one preview for an independent level-three C6 even when the first answer was wrong', () => {
    const current = fixture(
      { spellingLevel: 5, correct: false, independent: false, pair: { id: 'round', level: 3, position: 1 } },
      { spellingLevel: 6, pair: { id: 'round', level: 3, position: 2 } },
    )
    expect([...configuredPreviewAccess(current, date).unlocked]).toEqual([previews[0]])
    expect(configuredPlanProgress(current, date).requiredSpelled).toBe(1)
    const questions = buildConfiguredPlanQuestions(current, [words[0]], 42, () => false)
    expect(questions).toMatchObject([
      { type: 'C', spellingLevel: 5, pair: { level: 3 } },
      { type: 'C', spellingLevel: 6, pair: { level: 3 } },
    ])
  })

  it('caps previews one for one and rotates consolidation without dropping passed words', () => {
    const current = fixture({}, { key: keys[1] })
    expect(configuredPreviewAccess(current, date).limit).toBe(2)
    expect(configuredRoundWords(current, date, words, 'preview')).toEqual(words.slice(2, 4))
    const round = configuredRoundWords(current, date, words, 'all')
    expect(round).toEqual([words[0], words[2]])
    const slots = buildConfiguredPlanQuestions(current, round, 42, () => false)
    expect(slots.filter(slot => slot.kind === 'preview')).toMatchObject([
      { key: previews[0], type: 'A', pair: { level: 1, position: 1, single: 'preview' } },
    ])
    const next = fixture({}, { key: keys[1] }, {}, { key: previews[0], task: 'A' })
    expect(configuredRoundWords(next, date, words, 'all')).toEqual([words[1], words[3]])
  })

  it('counts the same spelling from different lessons once', () => {
    const duplicate = 'u::another::Cat'
    const current = fixture({}, { key: duplicate })
    current.days[0].newWordKeys.push(duplicate)
    expect([...configuredPreviewAccess(current, date).unlocked]).toEqual([previews[0]])
  })

  it('uses the pair levels even if an adaptive plan once used fixed spelling support', () => {
    for (const spellingMode of ['phonics', 'mixed', 'letters'] as const) {
      const current = fixture()
      current.practice!.spellingMode = spellingMode
      expect(configuredRoundWords(current, date, words, 'preview')).toEqual([])
      expect(buildConfiguredPlanQuestions(current, [words[0]], 42, () => false))
        .toMatchObject([{ type: 'A' }, { type: 'C', spellingLevel: 4 }])
    }
  })

  it('requires both positions of the same pair per word, even in a partially saved round', () => {
    const current = fixture()
    current.days[0].newWordKeys = [keys[0]]
    const first: EnglishPlanAttempt = {
      id: 'a', key: keys[0], task: 'A', correct: false, independent: false,
      day: date, at: date, pair: { id: 'round', level: 1, position: 1 },
    }
    const second: EnglishPlanAttempt = {
      ...first, id: 'b', task: 'C', spellingLevel: 4, pair: { id: 'round', level: 1, position: 2 },
    }
    const partial = mergeConfiguredPlanDay(current, date, [
      first, { ...first, id: 'duplicate' }, { ...second, id: 'other', pair: { ...second.pair!, id: 'other-round' } },
    ], 0)
    expect(partial).toMatchObject({ consolidateDone: false, quizDone: false })
    current.progress[date] = partial
    expect(configuredPlanProgress(current, date).requiredPractised).toBe(0)
    const complete = mergeConfiguredPlanDay(current, date, [second], 0)
    expect(complete).toMatchObject({ consolidateDone: true, quizDone: true })
    current.progress[date] = complete
    expect(configuredPlanProgress(current, date)).toMatchObject({ requiredPractised: 1, requiredSpelled: 0 })
  })

  it('retains unrestricted preview for preview-only days and settings without independent spelling', () => {
    const current = fixture()
    current.practice = { mode: 'all', consolidateTypes: ['A'], previewTypes: ['B'] }
    expect(configuredRoundWords(current, date, words, 'preview')).toEqual(words.slice(2))
    current.practice.consolidateTypes = ['C']
    expect(configuredRoundWords(current, date, words, 'preview')).toEqual([])
    for (const mode of ['phonics', 'mixed'] as const) {
      current.practice.spellingMode = mode
      expect(configuredRoundWords(current, date, words, 'preview')).toEqual(words.slice(2))
    }
    current.practice.spellingMode = 'letters'
    current.days[0].newWordKeys = previews
    expect(configuredRoundWords(current, date, words.slice(2), 'all')).toEqual(words.slice(2))
  })
})

describe('configured English plans', () => {
  const empire: WordEntry = {
    stage: 'PS G2', unit: 'Unit 1 (PS G2)', lesson: 'Lesson 1', word: 'empire', explanation: 'lands ruled together',
    example: 'The empire stretched across the sea.',
  }
  const word = { entry: empire, kind: 'consolidate' as const, met: false }

  it('creates D, F and C from a PS G2 entry and preserves the generated questions in a snapshot', () => {
    const selected: WeeklyPlan = { ...plan, practice: { mode: 'all', consolidateTypes: ['C', 'D', 'F'], previewTypes: ['F'] } }
    expect(parsePlanDataFromSupabase(serializePlanDataForSupabase(selected)).practice).toEqual(selected.practice)
    const slots = buildConfiguredPlanQuestions(selected, [word], 42, () => false)
    expect(slots.map(slot => slot.type)).toEqual(['D', 'F', 'C'])
    expect(slots[2]).not.toHaveProperty('mask')
    const [gap, sentence] = JSON.parse(JSON.stringify(slots)) as typeof slots
    if (gap.type !== 'D' || sentence.type !== 'F') throw new Error('Missing practice question')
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
    const selected: WeeklyPlan = { ...plan, practice: { mode: 'random', consolidateTypes: ['C'], previewTypes: ['A', 'D', 'F'] } }
    expect(supportsPlanType(entry, 'D', () => false)).toBe(false)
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
    expect(supportsPlanType(entry, 'D', () => false)).toBe(true)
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
    const answers: EnglishPlanAttempt[] = (['D', 'F'] as const).map(task => ({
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
