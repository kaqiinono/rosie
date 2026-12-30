import { describe, expect, it } from 'vitest'
import type { WordEntry } from '@rosie/core'
import { buildAdaptiveQuestions } from '@rosie/english/utils/adaptivePlanQuestions'
import { adaptiveLevel } from '@rosie/english/utils/adaptivePlanInit'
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

function draw(entry: WordEntry, stage: number, counts: Partial<Record<'A' | 'B' | 'E' | 'F', number>> = {}) {
  const current = row(entry, stage, 2)
  current.levelState = { ...adaptiveLevel(current), ...counts }
  return buildAdaptiveQuestions({ keys: [wordKey(entry)], rows: [current], vocab: [entry], seed: 42 })
}

describe('adaptive stage materials', () => {
  it('rotates A/B and available context materials across plans', () => {
    expect(draw(city, 1)[0].type).toBe('A')
    expect(draw(city, 1, { A: 1 })[0].type).toBe('B')
    const first = draw(city, 5)[0]
    expect(first.type).toBe('E')
    expect(blankWordInSentence(first.passageSentence!, city)).toContain('_______')
    const next = draw(city, 5, { E: 1 })[0]
    if (next.type !== 'F') throw new Error('Expected F')
    expect(next.options).toContain(next.answer)
    const passageOnly = { ...city, example: undefined }
    expect(draw(passageOnly, 5, { E: 1 })[0].passageSentence).not.toBe(first.passageSentence)
    expect(draw({ ...city, stage: 'other' }, 5)[0].type).toBe('F')
  })

  it('keeps both slots when context or gap material is unavailable', () => {
    expect(draw(tour, 5)).toMatchObject([{ type: 'D', spellingLevel: 3 }, { type: 'C', spellingLevel: 6 }])
    expect(draw({ ...tour, word: '123' }, 2)).toMatchObject([
      { type: 'C', spellingLevel: 4 }, { type: 'C', spellingLevel: 5 },
    ])
  })

  it('separates the two passes and preserves C5 and C6 for the same word', () => {
    const vocab = [tour, city, { ...tour, word: 'letter' }, { ...tour, word: 'final' }]
    const slots = buildAdaptiveQuestions({ keys: vocab.map(wordKey), rows: vocab.map(w => row(w, 3)), vocab, seed: 42 })
    expect(slots.map(s => s.spellingLevel)).toEqual([5, 5, 5, 5, 6, 6, 6, 6])
    expect(slots[3].key).not.toBe(slots[4].key)
    for (const first of slots.slice(0, 4)) {
      const second = slots.slice(4).find(s => s.key === first.key)!
      expect(first.pair).toMatchObject({ level: 2, position: 1 })
      expect(second.pair).toEqual({ ...first.pair, position: 2 })
    }
  })
})
