import { describe, expect, it } from 'vitest'
import { buildAdaptiveQuestions } from '@rosie/english/utils/adaptivePlanQuestions'
import { adaptiveLevel } from '@rosie/english/utils/adaptivePlanInit'
import { levelFormats } from '@rosie/english/utils/planQuestionPairs'
import { wordKey } from '@rosie/english/utils/english-helpers'

const entry = { word: 'city', unit: 'Unit 1', lesson: 'Lesson 1', explanation: 'a large town' }

describe('adaptive exercise types', () => {
  it('uses the required-word formats at all six levels', () => {
    expect(([0, 1, 2, 3, 4, 5] as const).map(level =>
      levelFormats({ ...adaptiveLevel(), level }, entry, () => true))).toEqual([
      ['A', 'C4'], ['C4', 'D3'], ['C5', 'C6'], ['D3', 'C6'], ['E', 'C6'], ['C6'],
    ])
  })

  it('always issues a standalone C6 for Boss without shared pair metadata', () => {
    const key = wordKey(entry)
    expect(buildAdaptiveQuestions({ keys: [key], rows: [], vocab: [entry], seed: 1, boss: true }))
      .toEqual([{ key, type: 'C', spellingLevel: 6 }])
  })
})
