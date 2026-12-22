import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, it, expect } from 'vitest'
import {
  normalizeQuizTypes,
  buildQuizQuestions,
  buildQuizOptions,
  buildPrintSections,
  HighlightedText,
  getFilteredWords,
  nextPrintSeed,
  shuffle,
  wordKey,
} from '@rosie/english'
import type { WordEntry } from '@rosie/core'

const w = (overrides: Partial<WordEntry>): WordEntry => ({
  unit: 'U1',
  lesson: 'L1',
  word: 'word',
  explanation: 'gloss',
  ...overrides,
})

const VOCAB: WordEntry[] = [
  w({ word: 'cat', explanation: '猫', unit: 'U1', lesson: 'L1' }),
  w({ word: 'dog', explanation: '狗', unit: 'U1', lesson: 'L1' }),
  w({ word: 'fish', explanation: '鱼', unit: 'U1', lesson: 'L1' }),
  w({ word: 'apple', explanation: '苹果', unit: 'U1', lesson: 'L2' }),
  w({ word: 'banana', explanation: '香蕉', unit: 'U1', lesson: 'L2' }),
  w({ word: 'grape', explanation: '葡萄', unit: 'U2', lesson: 'L3', stage: 'G2' }),
]

describe('normalizeQuizTypes', () => {
  it('preserves canonical A→B→C order', () => {
    expect(normalizeQuizTypes(['A', 'B', 'C'])).toEqual(['A', 'B', 'C'])
  })

  it('reorders to canonical regardless of input order', () => {
    expect(normalizeQuizTypes(['C', 'A'])).toEqual(['A', 'C'])
    expect(normalizeQuizTypes(['B', 'A'])).toEqual(['A', 'B'])
  })

  it('deduplicates', () => {
    expect(normalizeQuizTypes(['B', 'B', 'A', 'A'])).toEqual(['A', 'B'])
  })

  it('handles empty input', () => {
    expect(normalizeQuizTypes([])).toEqual([])
  })
})

describe('buildQuizQuestions', () => {
  it('returns empty when no words or no types', () => {
    expect(buildQuizQuestions([], ['A'], 1)).toEqual([])
    expect(buildQuizQuestions(VOCAB.slice(0, 1), [], 1)).toEqual([])
  })

  it('emits words × types questions', () => {
    const qs = buildQuizQuestions(VOCAB.slice(0, 3), ['A', 'B', 'C'], 42)
    expect(qs.length).toBe(9)
  })

  it('uses B → A → C difficulty order per word', () => {
    const qs = buildQuizQuestions(VOCAB.slice(0, 3), ['A', 'B', 'C'], 42)
    const order = new Map<string, ('A' | 'B' | 'C' | 'E')[]>()
    for (const q of qs) {
      const arr = order.get(q.word.word) ?? []
      arr.push(q.type)
      order.set(q.word.word, arr)
    }
    for (const seq of order.values()) {
      expect(seq).toEqual(['B', 'A', 'C'])
    }
  })

  it('is deterministic for a given seed', () => {
    const a = buildQuizQuestions(VOCAB.slice(0, 3), ['A', 'B'], 100)
    const b = buildQuizQuestions(VOCAB.slice(0, 3), ['A', 'B'], 100)
    expect(a.map((q) => `${q.word.word}|${q.type}`)).toEqual(
      b.map((q) => `${q.word.word}|${q.type}`),
    )
  })
})

describe('buildQuizOptions', () => {
  it('returns exactly 4 options including the correct word', () => {
    const opts = buildQuizOptions(VOCAB[0], VOCAB, 1)
    expect(opts.length).toBe(4)
    expect(opts.some((o) => o.word === VOCAB[0].word)).toBe(true)
  })

  it('never duplicates entries', () => {
    const opts = buildQuizOptions(VOCAB[0], VOCAB, 7)
    const set = new Set(opts.map((o) => o.word))
    expect(set.size).toBe(opts.length)
  })

  it('is deterministic for a given seed', () => {
    const a = buildQuizOptions(VOCAB[0], VOCAB, 9).map((o) => o.word)
    const b = buildQuizOptions(VOCAB[0], VOCAB, 9).map((o) => o.word)
    expect(a).toEqual(b)
  })
})

const renderKeywords = (text: string, keywords?: [string, string][]) =>
  renderToStaticMarkup(createElement(HighlightedText, { text, keywords }))
const renderExample = (text: string, word: string) =>
  renderToStaticMarkup(createElement(HighlightedText, { text, word }))

describe('HighlightedText keywords', () => {
  it('returns escaped text when no keywords supplied or matched', () => {
    expect(renderKeywords('a < b')).toBe('a &lt; b')
  })

  it('wraps matched keywords in span with class', () => {
    const out = renderKeywords('a quick fox', [['quick', 'kw']])
    expect(out).toContain('<span class="kw">quick</span>')
  })

  it('escapes hostile characters around matches', () => {
    const out = renderKeywords('<b>quick</b>', [['quick', 'kw']])
    expect(out).toContain('&lt;b&gt;')
    expect(out).toContain('<span class="kw">quick</span>')
    expect(out).not.toContain('<b>')
  })

  it('prefers longest keyword match (no overlap)', () => {
    const out = renderKeywords('quick brown fox', [
      ['quick', 'a'],
      ['quick brown', 'b'],
    ])
    expect(out).toContain('<span class="b">quick brown</span>')
    expect(out).not.toContain('<span class="a">')
  })
})

describe('HighlightedText examples', () => {
  it('matches the full phrase before falling back to its first word', () => {
    expect(renderExample('Take off and take turns.', 'take off')).toBe('<strong>Take off</strong> and take turns.')
    expect(renderExample('Take turns.', 'take off')).toBe('<strong>Take</strong> turns.')
  })

  it('matches raw text before React escapes special characters', () => {
    expect(renderExample('A & B', 'amp')).toBe('A &amp; B')
    expect(renderExample('A & B', 'A & B')).toBe('<strong>A &amp; B</strong>')
  })

  it('bolds the word inside a sentence', () => {
    expect(renderExample('I have a cat.', 'cat')).toBe('I have a <strong>cat</strong>.')
  })

  it('case-insensitive when the word stands alone', () => {
    expect(renderExample('A CAT and a cat.', 'cat')).toBe(
      'A <strong>CAT</strong> and a <strong>cat</strong>.',
    )
  })

  it('respects word boundaries (does not match plural "cats")', () => {
    expect(renderExample('Cats run fast.', 'cat')).toBe('Cats run fast.')
  })

  it('escapes HTML in the source', () => {
    expect(renderExample('A <b>cat</b>', 'cat')).toContain('&lt;b&gt;')
  })
})

describe('getFilteredWords', () => {
  it('returns all when no filters', () => {
    expect(getFilteredWords(VOCAB, '', new Set(), new Set(), new Set()).length).toBe(VOCAB.length)
  })

  it('keeps matching-stage words and all unstaged words', () => {
    const out = getFilteredWords(VOCAB, 'G2', new Set(), new Set(), new Set())
    expect(out.every((v) => !v.stage || v.stage === 'G2')).toBe(true)
    expect(out.map((v) => v.word)).toContain('grape')
  })

  it('drops words tagged with a different stage', () => {
    const tagged: WordEntry[] = [w({ word: 'one', stage: 'G1' }), w({ word: 'two', stage: 'G2' })]
    const out = getFilteredWords(tagged, 'G2', new Set(), new Set(), new Set())
    expect(out.map((v) => v.word)).toEqual(['two'])
  })

  it('filters by unit', () => {
    const out = getFilteredWords(VOCAB, '', new Set(['U2']), new Set(), new Set())
    expect(out.map((v) => v.word)).toEqual(['grape'])
  })

  it('filters by lesson (unit::lesson key)', () => {
    const out = getFilteredWords(VOCAB, '', new Set(), new Set(['U1::L2']), new Set())
    expect(out.map((v) => v.word).sort()).toEqual(['apple', 'banana'])
  })

  it('filters by word', () => {
    const out = getFilteredWords(VOCAB, '', new Set(), new Set(), new Set(['cat']))
    expect(out.map((v) => v.word)).toEqual(['cat'])
  })
})

describe('shuffle', () => {
  it('is deterministic for the same seed', () => {
    const a = shuffle([1, 2, 3, 4, 5, 6, 7, 8], 42)
    const b = shuffle([1, 2, 3, 4, 5, 6, 7, 8], 42)
    expect(a).toEqual(b)
  })

  it('orders vocabulary groups as Target, Context, then Extension', () => {
    const words: WordEntry[] = [
      w({ word: 'extend', vocabType: 'Extension' }),
      w({ word: 'target', vocabType: 'Target' }),
      w({ word: 'context', vocabType: 'Context' }),
    ]
    const questions = buildQuizQuestions(words, ['A', 'B'], 42)
    expect(questions.map((question) => question.word.vocabType)).toEqual([
      'Target', 'Target', 'Context', 'Context', 'Extension', 'Extension',
    ])
  })

  it('returns same elements (permutation)', () => {
    const input = [1, 2, 3, 4, 5]
    const out = shuffle(input, 1)
    expect(out.sort()).toEqual(input)
  })
})

describe('buildPrintSections', () => {
  const PRINT_VOCAB: WordEntry[] = [
    w({ word: 'target-a', vocabType: 'Target' }),
    w({ word: 'target-b', vocabType: 'Target' }),
    w({ word: 'target-c', vocabType: 'Target' }),
    w({ word: 'context-a', vocabType: 'Context' }),
    w({ word: 'context-b', vocabType: 'Context' }),
    w({ word: 'context-c', vocabType: 'Context' }),
    w({ word: 'extension-a', vocabType: 'Extension' }),
    w({ word: 'extension-b', vocabType: 'Extension' }),
    w({ word: 'extension-c', vocabType: 'Extension' }),
  ]

  it('keeps Target → Context → Extension priority after shuffling', () => {
    const questions = buildPrintSections(PRINT_VOCAB, ['C'], PRINT_VOCAB, 17)[0].questions
    expect(questions.map((question) => question.word.vocabType)).toEqual([
      'Target', 'Target', 'Target',
      'Context', 'Context', 'Context',
      'Extension', 'Extension', 'Extension',
    ])
  })

  it('uses the print seed to vary order within vocabulary groups', () => {
    const wordsFor = (seed: number) =>
      buildPrintSections(PRINT_VOCAB, ['C'], PRINT_VOCAB, seed)[0].questions
        .map((question) => question.word.word)

    const nextSeed = nextPrintSeed(PRINT_VOCAB, ['C'], PRINT_VOCAB, 17)
    expect(wordsFor(17)).not.toEqual(wordsFor(nextSeed))
    expect(wordsFor(17)).toEqual(wordsFor(17))
  })
})

describe('wordKey', () => {
  it('joins unit, lesson, and word', () => {
    expect(wordKey(w({ unit: 'U1', lesson: 'L2', word: 'apple' }))).toBe('U1::L2::apple')
  })
})
