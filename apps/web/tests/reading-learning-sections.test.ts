import { describe, expect, it } from 'vitest'
import { SAMPLE_WORDS_5A } from '../../../packages/english/src/utils/english-data-5a'
import { toggleListeningRange } from '../../../packages/english/src/utils/listening-range'
import {
  buildEntryMatchRegex,
  buildWordMatchRegex,
  findPassage,
  findPassageByKey,
  resolveMatchedWord,
  resolveReadingWordRef,
} from '../../../packages/english/src/utils/reading-data'

describe('Listening clip selection', () => {
  it('fills a continuous range when the endpoints are picked in either order', () => {
    expect(toggleListeningRange(toggleListeningRange([], 2), 6)).toEqual([2, 3, 4, 5, 6])
    expect(toggleListeningRange(toggleListeningRange([], 6), 2)).toEqual([2, 3, 4, 5, 6])
  })

  it('truncates a range before the unchecked interior clip', () => {
    expect(toggleListeningRange([2, 3, 4, 5, 6], 4)).toEqual([2, 3])
  })

  it('shrinks either boundary and clears a single unchecked clip', () => {
    expect(toggleListeningRange([2, 3, 4], 2)).toEqual([3, 4])
    expect(toggleListeningRange([2, 3, 4], 4)).toEqual([2, 3])
    expect(toggleListeningRange([2], 2)).toEqual([])
  })
})

describe('Stage 5A Unit 1 Lesson 1 reading course', () => {
  const passage = findPassageByKey('5a-u1l1')

  it('registers a stage-aware six-part passage', () => {
    expect(passage).toBeDefined()
    expect(findPassage('5A', 'Unit 1', 'Lesson 1')?.key).toBe('5a-u1l1')
    expect(passage?.paragraphs).toHaveLength(6)
    expect(passage?.paragraphTitles).toEqual([
      'Friday, 10 July',
      'Sunday, 12 July',
      'Monday, 13 July',
      'Tuesday, 14 July',
      'Friday, 17 July',
      'Sunday, 19 July',
    ])
    expect(passage?.paragraphs[0]).not.toContain('Friday, 10 July')
    expect(passage?.paragraphs[5]).toContain('Goodbye, Peru!')
  })

  it('keeps glossary entries separate from existing lesson words', () => {
    const existing = new Set(
      SAMPLE_WORDS_5A
        .filter((word) => word.unit === 'Unit 1' && word.lesson === 'Lesson 1')
        .map((word) => word.word.toLowerCase()),
    )
    for (const entry of passage?.glossary ?? []) {
      expect(existing.has(entry.word.toLowerCase())).toBe(false)
    }
  })

  it('resolves every exercise word reference from the existing 5A lesson vocabulary', () => {
    const refs = (passage?.learningSections ?? []).flatMap((section) =>
      section.type === 'exercises' ? (section.wordRefs ?? []) : [],
    )
    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) {
      expect(resolveReadingWordRef(ref, SAMPLE_WORDS_5A)?.word).toBe(ref.word)
    }
  })

  it('keeps matching answers inside the supplied options', () => {
    const groups = (passage?.learningSections ?? []).flatMap((section) =>
      section.type === 'writing' ? [] : section.groups,
    )
    for (const item of groups.flatMap((group) => group.items).filter((item) => item.type === 'matching')) {
      expect(item.options).toContain(item.answer)
    }
  })

  it('matches labelled vocabulary forms such as honouring → honour (AmE honor)', () => {
    const entry = SAMPLE_WORDS_5A.find((word) => word.word === 'honour (AmE honor)')
    expect(entry).toBeDefined()
    const regex = buildWordMatchRegex([entry!.word])
    expect("honouring Peru's national hero".match(regex!)).toContain('honouring')
    expect(resolveMatchedWord('honouring', [entry!])).toBe(entry)
  })

  it('generates considered, without falsely doubling the final consonant', () => {
    const entry = SAMPLE_WORDS_5A.find((word) => word.word === 'consider')
    expect(entry).toBeDefined()
    if (!entry) return

    const regex = buildEntryMatchRegex([entry])
    expect("It's considered one of the seven wonders.".match(regex!)).toContain('considered')
    expect('considerred').not.toMatch(regex!)
  })

  it('contains the planned exercise and writing sections', () => {
    const sections = passage?.learningSections ?? []
    expect(sections.map((section) => section.id)).toEqual([
      'reading-comprehension',
      'present-simple-vs-continuous',
      'place-vocabulary',
      'famous-place-writing',
    ])
    const grammar = sections.find((section) => section.type === 'grammar')
    expect(grammar?.grammarRefs.find((ref) => ref.role === 'primary')?.unitNumber).toBe(8)
    const writing = sections.find((section) => section.type === 'writing')
    expect(writing?.modelAnswer).toHaveLength(5)
  })
})

describe('Stage 5A Unit 1 Lesson 2 reading course', () => {
  const passage = findPassageByKey('5a-u1l2')
  const sections = passage?.learningSections ?? []

  it('registers the article and keeps the callout heading outside its paragraph', () => {
    expect(passage).toBeDefined()
    expect(findPassage('5A', 'Unit 1', 'Lesson 2')?.key).toBe('5a-u1l2')
    expect(passage?.paragraphs).toHaveLength(4)
    expect(passage?.paragraphTitles).toEqual(['', '', '', 'Guess what!'])
    expect(passage?.paragraphs[3]).not.toContain('Guess what!')
    expect(passage?.paragraphs[3]).toContain('Supai Village')
  })

  it('keeps every glossary entry outside the entire 5A vocabulary library', () => {
    const existing = new Set(SAMPLE_WORDS_5A.map((word) => word.word.toLowerCase()))
    for (const entry of passage?.glossary ?? []) {
      expect(existing.has(entry.word.toLowerCase())).toBe(false)
    }
  })

  it('resolves every lesson word reference with its full tuple', () => {
    const refs = sections.flatMap((section) =>
      section.type === 'exercises' ? (section.wordRefs ?? []) : [],
    )
    expect(refs.length).toBeGreaterThan(0)
    for (const ref of refs) {
      expect(ref).toMatchObject({ stage: '5A', unit: 'Unit 1', lesson: 'Lesson 2' })
      expect(resolveReadingWordRef(ref, SAMPLE_WORDS_5A)?.word).toBe(ref.word)
    }
  })

  it('keeps every selectable answer inside its supplied options', () => {
    const groups = sections.flatMap((section) =>
      section.type === 'writing' ? [] : section.groups,
    )
    for (const item of groups.flatMap((group) => group.items).filter((item) => item.options)) {
      expect(item.options).toContain(item.answer)
    }
  })

  it('provides textbook-backed summary, grammar and vocabulary tabs without invented writing', () => {
    expect(sections.map((section) => section.id)).toEqual([
      'reading-comprehension',
      'stative-verbs',
      'place-vocabulary',
    ])
    const grammar = sections.find((section) => section.type === 'grammar')
    expect(grammar?.grammarRefs.find((ref) => ref.role === 'primary')?.unitNumber).toBe(8)
    expect(grammar?.summary.cards.flatMap((card) => card.points).map((point) => point.text)).toContain(
      'What do you think of the view?',
    )
    expect(sections.some((section) => section.type === 'writing')).toBe(false)
  })
})

describe('Stage 5A Unit 1 Lesson 3 reading course', () => {
  const passage = findPassageByKey('5a-u1l3')
  const sections = passage?.learningSections ?? []

  it('registers the three speaker passages with headings separated from the text', () => {
    expect(passage).toBeDefined()
    expect(findPassage('5A', 'Unit 1', 'Lesson 3')?.key).toBe('5a-u1l3')
    expect(passage?.paragraphs).toHaveLength(3)
    expect(passage?.paragraphTitles).toEqual([
      'Ahmad, 17, India',
      'Tina, 16, New Zealand',
      'Petros, 13, Greece',
    ])
    expect(passage?.paragraphs.join(' ')).not.toContain('Ahmad, 17, India')
  })

  it('keeps every glossary entry outside the complete 5A vocabulary library', () => {
    const existing = new Set(SAMPLE_WORDS_5A.map((word) => word.word.toLowerCase()))
    for (const entry of passage?.glossary ?? []) {
      expect(existing.has(entry.word.toLowerCase())).toBe(false)
    }
  })

  it('resolves every Lesson 3 vocabulary reference with its full tuple', () => {
    const refs = sections.flatMap((section) =>
      section.type === 'exercises' ? (section.wordRefs ?? []) : [],
    )
    expect(refs).toHaveLength(5)
    for (const ref of refs) {
      expect(ref).toMatchObject({ stage: '5A', unit: 'Unit 1', lesson: 'Lesson 3' })
      expect(resolveReadingWordRef(ref, SAMPLE_WORDS_5A)?.word).toBe(ref.word)
    }
  })

  it('keeps every selectable answer inside its supplied options', () => {
    const groups = sections.flatMap((section) =>
      section.type === 'writing' ? [] : section.groups,
    )
    for (const item of groups.flatMap((group) => group.items).filter((item) => item.options)) {
      expect(item.options).toContain(item.answer)
    }
  })

  it('preserves the textbook section order and relative-clause references', () => {
    expect(sections.map((section) => section.id)).toEqual([
      'reading-comprehension',
      'relative-clauses',
      'there-it-they',
      'place-description-writing',
    ])
    const grammar = sections.find((section) => section.type === 'grammar')
    expect(grammar?.grammarRefs.map(({ book, unitNumber, role }) => [book, unitNumber, role])).toEqual([
      ['essential', 101, 'primary'],
      ['essential', 102, 'primary'],
      ['intermediate', 92, 'extension'],
      ['intermediate', 93, 'extension'],
      ['intermediate', 94, 'extension'],
      ['intermediate', 95, 'extension'],
      ['intermediate', 96, 'extension'],
    ])
    expect(grammar?.summary.reminders).toContain('非限定性关系从句不能用 that。')
    const writing = sections.find((section) => section.type === 'writing')
    expect(writing?.modelAnswer).toHaveLength(5)
  })
})

describe('Stage 5A Unit 2 reading courses', () => {
  const courseCases = [
    {
      key: '5a-u2l1',
      lesson: 'Lesson 1',
      paragraphs: 4,
      sectionIds: ['power-in-the-path-reading', 'past-tenses-and-used-to'],
      primaryGrammar: [14, 36],
      extension: ['intermediate', 18],
    },
    {
      key: '5a-u2l2',
      lesson: 'Lesson 2',
      paragraphs: 4,
      sectionIds: ['outer-space-reading', 'present-perfect-simple'],
      primaryGrammar: [15, 16, 17],
      extension: ['essential', 20],
    },
    {
      key: '5a-u2l3',
      lesson: 'Lesson 3',
      paragraphs: 5,
      sectionIds: ['technology-impact', 'so-and-such', 'new-gadget-email'],
      primaryGrammar: [],
      extension: ['intermediate', 102],
    },
  ] as const

  it.each(courseCases)('registers $key with its textbook section order', ({
    key,
    lesson,
    paragraphs,
    sectionIds,
    primaryGrammar,
    extension,
  }) => {
    const passage = findPassageByKey(key)
    const sections = passage?.learningSections ?? []
    expect(findPassage('5A', 'Unit 2', lesson)?.key).toBe(key)
    expect(passage?.paragraphs).toHaveLength(paragraphs)
    expect(sections.map((section) => section.id)).toEqual(sectionIds)
    const grammar = sections.find((section) => section.type === 'grammar')
    expect(grammar?.grammarRefs.filter((ref) => ref.role === 'primary').map((ref) => ref.unitNumber))
      .toEqual(primaryGrammar)
    expect(grammar?.grammarRefs).toContainEqual(
      expect.objectContaining({ book: extension[0], unitNumber: extension[1], role: 'extension' }),
    )
  })

  it('keeps Unit 2 glossary entries outside the complete 5A word library', () => {
    const existing = new Set(SAMPLE_WORDS_5A.map((word) => word.word.toLowerCase()))
    for (const key of courseCases.map((course) => course.key)) {
      for (const entry of findPassageByKey(key)?.glossary ?? []) {
        expect(existing.has(entry.word.toLowerCase())).toBe(false)
      }
    }
  })

  it('resolves every Unit 2 reading word reference and validates selectable answers', () => {
    for (const { key, lesson } of courseCases) {
      const sections = findPassageByKey(key)?.learningSections ?? []
      const refs = sections.flatMap((section) =>
        section.type === 'exercises' ? (section.wordRefs ?? []) : [],
      )
      expect(refs.length).toBeGreaterThan(0)
      for (const ref of refs) {
        expect(ref).toMatchObject({ stage: '5A', unit: 'Unit 2', lesson })
        expect(resolveReadingWordRef(ref, SAMPLE_WORDS_5A)?.word).toBe(ref.word)
      }
      const groups = sections.flatMap((section) => section.type === 'writing' ? [] : section.groups)
      for (const item of groups.flatMap((group) => group.items).filter((item) => item.options)) {
        expect(item.options).toContain(item.answer)
      }
    }
  })

  it('keeps listening and Guess what! callout material out of the new passages', () => {
    const content = courseCases
      .map((course) => findPassageByKey(course.key)?.paragraphs.join(' '))
      .join(' ')
    expect(content).not.toContain('Listen to')
    expect(content).not.toContain('Guess what!')
  })
})
