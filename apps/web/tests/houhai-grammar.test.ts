import { describe, expect, it } from 'vitest'
import {
  collectHouhaiGrammar,
  groupHouhaiGrammar,
  houhaiLessons,
  searchHouhaiGrammar,
} from '../../../packages/english/src/grammar/houhai-grammar'
import { findPassageByKey } from '../../../packages/english/src/utils/reading-data'

describe('Houhai grammar review', () => {
  it('keeps all original grammar sections in one entry per lesson, in numeric order', () => {
    const source = findPassageByKey('5a-u1l1')!
    const grammar = source.learningSections!.find((section) => section.type === 'grammar')!
    const otherSections = source.learningSections!.filter((section) => section.type !== 'grammar')
    const extra = { ...grammar, id: 'another-grammar-section' }
    const second = {
      ...source, key: '5a-u2l1', unit: 'Unit 2',
      learningSections: [grammar, ...otherSections, extra],
    }
    const lessons = collectHouhaiGrammar([
      { ...source, key: '5a-u10l1', unit: 'Unit 10' },
      { ...source, learningSections: otherSections },
      { ...source, key: 'other-u1l1', stage: 'other' },
      second,
    ])
    expect(lessons.map(({ code }) => code)).toEqual(['5A U2L1', '5A U10L1'])
    expect(lessons[0].passage).toBe(second)
    expect(lessons[0].sections).toHaveLength(2)
    expect(lessons[0].sections[0]).toBe(grammar)
    expect(lessons[0].sections[1]).toBe(extra)
  })

  it('groups related lessons from different units under the same topic', () => {
    const topics = new Map(groupHouhaiGrammar(houhaiLessons, true))
    expect(topics.get('完成时')?.map(({ code }) => code))
      .toEqual(expect.arrayContaining(['5A U2L2', '5A U3L1', '5A U4L1']))
  })

  it.each(['状态动词', 'STATIVE verbs'])('finds the topic by title in normal mode (%s)', (query) => {
    expect(searchHouhaiGrammar(query, 'normal').map(({ code }) => code)).toContain('5A U1L2')
  })

  it('combines lesson codes with examples only in advanced mode and excludes exercise answers', () => {
    const query = '5A U1L1 Laura'
    expect(searchHouhaiGrammar(query, 'normal').map(({ code }) => code)).not.toContain('5A U1L1')
    const hit = searchHouhaiGrammar(query, 'advanced').find(({ code }) => code === '5A U1L1')
    expect(hit?.snippet?.text).toContain('Laura')
    expect(searchHouhaiGrammar('5A U1L1 twelve thirty', 'advanced').map(({ code }) => code))
      .not.toContain('5A U1L1')
  })

  it.each([
    ['5A U1L3', 'essential', 101],
    ['5A U1L3', 'intermediate', 95],
    ['5A U2L1', 'essential', 14],
    ['5A U2L2', 'essential', 15],
    ['5A U2L3', 'intermediate', 102],
  ] as const)('links %s to %s unit %i', (code, book, unitNumber) => {
    const lesson = houhaiLessons.find((item) => item.code === code)
    expect(lesson?.sections.flatMap((section) => section.grammarRefs))
      .toContainEqual(expect.objectContaining({ book, unitNumber }))
  })
})
