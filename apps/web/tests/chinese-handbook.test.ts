import { describe, expect, it } from 'vitest'
import { buildReview } from '../../../packages/chinese/src/final-review/bank'
import { writingOrigin, writingScope } from '../../../packages/chinese/src/final-review/dailyScope'
import { chooseRound, findItems, isScopeQuery, resultOf, sectionKeys, sectionOf } from '../../../packages/chinese/src/final-review/sections'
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

  it('综合练习覆盖十类，题目不重复，分组练习优先订正', () => {
    const list = chooseRound(items.filter(item => item.priority !== 'extra'), {}, 10, true)
    expect(list).toHaveLength(10)
    expect(new Set(list.map(item => sectionOf(item.topic)))).toEqual(new Set(sectionKeys))
    expect(chooseRound(words.items, { 'word-海洋': 'weak' }, 1)[0].id).toBe('word-海洋')
    const reading = items.filter(item => item.topic === 'reading')
    const passage = chooseRound(reading, {}, 1)
    expect(passage).toEqual(reading.filter(item => item.group === passage[0].group))
  })
})
