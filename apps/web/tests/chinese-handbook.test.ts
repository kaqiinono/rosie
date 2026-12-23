import { describe, expect, it } from 'vitest'
import { buildReview } from '../../../packages/chinese/src/final-review/bank'
import { writingOrigin, writingScope } from '../../../packages/chinese/src/final-review/dailyScope'
import { chooseRound, findItems, isScopeQuery, resultOf, sectionKeys, sectionOf, sourceId } from '../../../packages/chinese/src/final-review/sections'
import { formalRetry } from '../../../packages/chinese/src/final-review/useFormalHistory'
import { LESSON_CHARS } from '../../../packages/chinese/src/utils/g2a/lesson-chars'

const { items, words } = buildReview(LESSON_CHARS, [], [], [['乌龟', '海湾']])

describe('全册总结与专项训练', () => {
  it('分次批改新增的必写错格不沿用旧自评，同字不同位置分别记录', () => {
    const retry = (indices: number[]) => formalRetry({
      id: 'same-attempt', indices,
      question: { key: 'g2a:word:无边无际', kind: 'word', unit: 5, title: '看拼音写词语',
        answer: '无边无际', before: '', after: '', hint: 'wú biān wú jì' },
    })!
    const first = retry([0])
    const later = retry([0, 2])
    expect(resultOf(later.id, { [first.id]: 'self' })).toBeUndefined()
    expect(later.prompt).toContain('□边□际')
    expect(later.answer).toBe('无无')
    expect(retry([2]).id).not.toBe(first.id)
    expect(retry([2, 0, 3]).id).toBe(later.id)
    expect(retry([3])).toBeUndefined()
  })

  it('整词来源和每个字是否必写分别判断，含园地及重复字位', () => {
    expect(writingOrigin('一')).toBe('一上写字表')
    expect(writingOrigin('皮')).toBe('一下写字表')
    expect(writingOrigin('转')).toBe('二上第1单元 · 语文园地')
    expect(writingOrigin('数')).toBe('二上第3单元 · 第6课')
    expect(writingOrigin('枝')).toBe('二上第4单元 · 第10课')
    expect(writingScope('海洋').textbook).toBe(true)
    expect(writingScope('肚皮')).toMatchObject({ textbook: false, letters: [{ required: true }, { required: true }] })
    expect(writingScope('海湾').letters).toEqual([
      { char: '海', required: true, source: '二上第1单元 · 第2课' },
      { char: '湾', required: false, source: '二上识字表 · 只要求认读' },
    ])
    expect(writingScope('无边无际').letters.map(letter => letter.required)).toEqual([true, true, true, false])
  })

  it('可以直接查不在练习中的字词，题型名称仍按题型查找', () => {
    const bank = [...items, ...words.optional]
    expect(isScopeQuery('海湾', bank)).toBe(true)
    expect(isScopeQuery('数枝', bank)).toBe(true)
    expect(isScopeQuery('关联词', bank)).toBe(false)
    const matches = findItems(bank, '关联词', [1,2,3,4,5,6,7,8])
    expect(matches.some(item => item.group === '关联词')).toBe(true)
  })

  it('综合练习轮换十类，超过 50 题仍覆盖全部所选内容', () => {
    const scope = items.filter(item => item.priority !== 'extra')
    const list = chooseRound(scope, {}, true)
    const expected = new Set(scope.map(item => sourceId(item.id)))
    expect(expected.size).toBeGreaterThan(50)
    expect(list).toHaveLength(expected.size)
    expect(new Set(list.map(item => sourceId(item.id)))).toEqual(expected)
    const first = list.filter((item, i) => item.topic !== 'reading' || list[i - 1]?.group !== item.group)
      .slice(0, sectionKeys.length)
    expect(new Set(first.map(item => sectionOf(item.topic)))).toEqual(new Set(sectionKeys))
  })

  it('原题和交互题共用进度并去重，先订正再练新题，已掌握的排最后', () => {
    const original = items.find(item => item.id === 'lang-polyphone-u1-l3-wei')!
    const interactive = { ...original, id: 'ex-' + original.id }
    const known = words.items.find(item => item.id === 'word-海洋')!
    const fresh = words.items.find(item => item !== known)!
    const list = chooseRound([known, fresh, original, interactive], { [original.id]: 'weak', [known.id]: 'correct' })
    expect(list.map(item => sourceId(item.id))).toEqual([original.id, fresh.id, known.id])
    expect(chooseRound([fresh, original], { [interactive.id]: 'weak' })[0]).toBe(original)
  })

  it('多篇阅读优先练有错题的篇目，综合轮换也保持篇内连贯和原题序', () => {
    const prints = items.filter(item => item.id.startsWith('read-story-prints-'))
    const seeds = items.filter(item => item.id.startsWith('read-story-seeds-'))
    const results = { 'ex-read-story-seeds-order': 'weak' } as const
    expect(chooseRound([...prints, ...seeds], results)).toEqual([...seeds, ...prints])
    const word = words.items[0]
    expect(chooseRound([...prints, word, ...seeds], results, true)).toEqual([...seeds, word, ...prints])
  })

  it.each(['expression', 'recite'])('%s 单项练习保留全部所选题', topic => {
    const scope = items.filter(item => item.topic === topic)
    expect(scope.length).toBeGreaterThan(1)
    expect(chooseRound(scope, {}).map(item => item.id).sort()).toEqual(scope.map(item => item.id).sort())
  })
})
