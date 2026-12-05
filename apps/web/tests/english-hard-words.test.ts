import { describe, expect, it } from 'vitest'
import { createHardWordMatcher, hardWordKey } from '../../../packages/english/src/utils/hard-words'

describe('difficulty word highlighting', () => {
  it('prefers a saved phrase and keeps the original text offsets', () => {
    const match = createHardWordMatcher(['look', 'Look up', 'cat'])
    expect(match('LOOK  UP, cat and scatter.')).toEqual([
      { index: 0, text: 'LOOK  UP', key: 'look up' },
      { index: 10, text: 'cat', key: 'cat' },
    ])
  })

  it('matches punctuation variants and leaves longer words and contractions intact', () => {
    const match = createHardWordMatcher(['can', "didn't", 'well-known'])
    expect(match('I can’t say she didn’t know this well‑known tale.').map(({ key }) => key))
      .toEqual(["didn't", 'well-known'])
    expect(hardWordKey('  WELL‑Known  ')).toBe('well-known')
  })
})
