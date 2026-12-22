import { describe, expect, it } from 'vitest'
import type { SpellingMode, WordEntry } from '@rosie/core'
import { buildAdaptiveQuestions } from '@rosie/english/utils/adaptivePlanQuestions'
import { quizTypesForWord } from '@rosie/english/utils/adaptivePlanQuizTypes'
import type { AdaptivePlanWordProgress } from '@rosie/english/utils/adaptivePlanTypes'
import { wordKey } from '@rosie/english/utils/english-helpers'
import { blankWordInSentence } from '@rosie/english/utils/reading-data'

const city: WordEntry = {
  stage: '5A', unit: 'Unit 1', lesson: 'Lesson 1', word: 'city', explanation: 'a large town',
  example: 'Our city has many parks. We saw the city from the hill.',
}
const tour: WordEntry = { word: 'tour', ipa: '/tʊr/', unit: 'U5', lesson: 'L3', explanation: 'a short visit' }

function row(entry: WordEntry, boxIndex: number, streakWrong = 0): AdaptivePlanWordProgress {
  return {
    planId: 'p', userId: 'u', wordKey: wordKey(entry), status: 'LEARNING',
    boxIndex, targetBox: null, streakWrong, nextReviewDate: null, introducedOn: null,
  }
}

function draw(entry: WordEntry, stage: number, options: {
  spellingMode?: SpellingMode; boss?: boolean; seed?: number; misses?: number; planId?: string
} = {}) {
  const { misses, ...overrides } = options
  return buildAdaptiveQuestions({
    keys: [wordKey(entry)], rows: [row(entry, stage, misses)], masteryMap: {},
    vocab: [entry], planId: 'p', seed: 42, ...overrides,
  })
}

describe('adaptive stage materials', () => {
  it('covers the full path in 11 questions with both context sources, 9 with neither', () => {
    for (const entry of [city, tour]) {
      const questions = [1, 2, 3, 4, 5].flatMap(stage => draw(entry, stage))
      questions.push(...draw(entry, 5, { boss: true }))
      expect(questions.map(q => q.type).sort()).toEqual([
        'A', 'B', 'C', 'C', 'C', 'C', 'D', 'D', 'D', ...(entry === city ? ['E', 'F'] : []),
      ])
      expect(questions.flatMap(q => q.spellingLevel ?? [])).toEqual([1, 2, 4, 3, 5, 6, 6])
    }
  })

  it('selects complementary E/F by word and plan, independent of the round seed and matching preview', () => {
    const firstTypes = new Set<string>()
    for (const planId of ['p1', 'p2', 'p3', 'p4', 'p5', 'p6']) {
      const first = draw(city, 1, { planId })
      const fifth = draw(city, 5, { planId, seed: 777 })
      expect(first[0].type).toBe('B')
      expect(fifth[1]).toMatchObject({ type: 'C', spellingLevel: 6 })
      expect([first[1].type, fifth[0].type].sort()).toEqual(['E', 'F'])
      expect(first.map(q => q.type)).toEqual(quizTypesForWord(row(city, 1), undefined, { entry: city, planId }))
      expect(draw(city, 1, { planId, seed: 123 })[1].type).toBe(first[1].type)
      firstTypes.add(first[1].type)
    }
    expect(firstTypes.size).toBe(2)
  })

  it('rotates passage sentences or example stems when only one context source is available', () => {
    const passageOnly = { ...city, example: undefined }
    const first = draw(passageOnly, 1)[1]
    const fifth = draw(passageOnly, 5)[0]
    expect([first.type, fifth.type]).toEqual(['E', 'E'])
    expect(first.passageSentence).not.toBe(fifth.passageSentence)
    for (const slot of [first, fifth]) {
      expect(blankWordInSentence(slot.passageSentence!, passageOnly)).toContain('_______')
    }

    const exampleOnly = { ...city, stage: 'unrelated' }
    const a = draw(exampleOnly, 1)[1]
    const b = draw(exampleOnly, 5)[0]
    if (a.type !== 'F' || b.type !== 'F') throw new Error('Expected F questions')
    expect(a.prompt).not.toBe(b.prompt)
    expect(a.options).toContain(a.answer)
    expect(b.options).toContain(b.answer)
  })

  it('uses phonics material and skips an unavailable gap without dropping the other question', () => {
    const slots = draw(tour, 2)
    expect(slots).toMatchObject([{ type: 'A' }, { type: 'D', mask: 't__r', answer: 'tour' }])
    const gap = slots[1]
    if (gap.type !== 'D') throw new Error('Expected a letter gap')
    expect(gap.options).toContain('ou')
    expect(gap.options.some(option => option.length === 2 && option !== 'ou')).toBe(true)
    expect(draw({ ...tour, word: '123' }, 2)).toEqual([{ type: 'A', key: 'U5::L3::123' }])
  })

  it('supports weak words without lowering the stage 5 or Boss requirement', () => {
    expect(draw(tour, 4, { misses: 1 }).map(q => q.spellingLevel)).toEqual([2, 4])
    expect(draw(tour, 4, { misses: 2 }).map(q => q.spellingLevel)).toEqual([1, 4])
    expect(draw(tour, 3, { spellingMode: 'letters' }).map(q => q.spellingLevel)).toEqual([3, 6])
    expect(draw(tour, 5, { spellingMode: 'phonics', misses: 3 })).toMatchObject([{ type: 'C', spellingLevel: 6 }])
    expect(draw(city, 1, { boss: true, spellingMode: 'mixed', misses: 2 })).toMatchObject([{ type: 'C', spellingLevel: 6 }])
  })

  it('spaces repeated words and schedules full spelling after all other questions', () => {
    const vocab = [tour, city, { ...tour, word: 'letter' }, { ...tour, word: 'final' }]
    const slots = buildAdaptiveQuestions({ keys: vocab.map(wordKey), rows: vocab.map(w => row(w, 3)), vocab,
      seed: 42, planId: 'p', masteryMap: {} })
    expect(slots.map(s => s.type)).toEqual(['D', 'D', 'D', 'D', 'C', 'C', 'C', 'C'])
    expect(slots.slice(4).map(s => s.key)).toEqual(slots.slice(0, 4).map(s => s.key))
  })
})
