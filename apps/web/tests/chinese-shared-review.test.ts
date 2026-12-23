import { describe, expect, it } from 'vitest'
import { sharedReviewIds, type SpecialQuestion } from '../../../packages/chinese/src/special/catalog'

const word: SpecialQuestion = {
  key: 'g2a:word:海洋', kind: 'word', unit: 1, title: '我是什么',
  before: '', after: '', answer: '海洋', hint: 'hǎi yáng',
}
const blank: SpecialQuestion = {
  key: 'g2a:pinyin:短', kind: 'pinyin', unit: 1, title: '小蝌蚪找妈妈',
  before: '两支铅笔的长', after: '不一样', answer: '短', hint: 'duǎn',
}

describe('二上手写和分项自测的相同题目', () => {
  it('整词按原词和读音匹配，保留儿化和拓展词，旧题给出必写格不算练完', () => {
    expect(sharedReviewIds(word)).toEqual(['word-海洋'])
    expect(sharedReviewIds({ ...word, key: 'g2a:word:肚皮', kind: 'extension', answer: '肚皮', hint: 'dù pí' }))
      .toEqual(['word-肚皮'])
    expect(sharedReviewIds({ ...word, key: 'g2a:word:哪儿', answer: '哪儿', hint: 'nǎr' })).toEqual(['word-哪儿'])
    expect(sharedReviewIds({ ...word, unlearned: [0] })).toEqual([])
    expect(sharedReviewIds({ ...word, hint: 'hǎi yàng' })).toEqual([])
    expect(sharedReviewIds({ ...word, key: 'g2b:word:海洋' })).toEqual([])
  })

  it('补字题保留原词和挖空位置，多音字只认对应读音', () => {
    expect(sharedReviewIds(blank)).toEqual(['word-char-短'])
    expect(sharedReviewIds({ ...blank, before: '', after: '尾巴' })).toEqual([])
    const count = { ...blank, key: 'g2a:pinyin:数', before: '', after: '星星', answer: '数', hint: 'shǔ' }
    expect(sharedReviewIds(count)).toEqual(['word-sound-数'])
    expect(sharedReviewIds({ ...count, hint: 'shù' })).toEqual([])
    expect(sharedReviewIds({ ...count, hint: undefined })).toEqual([])
  })

  it('每日练只认相同必写格，单字不能覆盖整词，纯认读不算手写', () => {
    const sea = { ...blank, key: 'g2a:pinyin:海', before: '', after: '湾', answer: '海', hint: 'hǎi' }
    expect(sharedReviewIds(sea)).toEqual(['word-daily-海湾'])
    expect(sharedReviewIds({ ...sea, after: '洋' })).toEqual([])
    const boundless = { ...word, key: 'g2a:word:无边无际', answer: '无边无际', hint: 'wú biān wú jì' }
    expect(sharedReviewIds({ ...boundless, unlearned: [3] })).toEqual(['word-daily-无边无际'])
    expect(sharedReviewIds({ ...boundless, unlearned: [2] })).toEqual([])
    expect(sharedReviewIds({ ...word, key: 'g2a:word:乌龟', answer: '乌龟', hint: 'wū guī', unlearned: [0, 1] }))
      .toEqual([])
  })

  it('同字、同词的不同任务不共享进度', () => {
    for (const kind of ['character', 'radical', 'stroke-order', 'poem', 'accumulation'] as const) {
      expect(sharedReviewIds({ ...blank, kind, key: 'g2a:' + kind + ':短' })).toEqual([])
    }
  })
})
