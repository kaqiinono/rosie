import { expect, it, vi } from 'vitest'
import { buildSpecialBank } from '@rosie/chinese/special-bank'

vi.mock(import('../../../packages/chinese/src/utils/chinese-book-content'), async (importOriginal) => ({
  ...await importOriginal(),
  getBookLessonPassages: () => [],
  getBookPinyinWriteWords: () => [
    { lessonKey: 'u1-l1', lessonTitle: '小蝌蚪找妈妈', unit: 1, word: '肚子', pinyin: 'dǔ zi' },
    { lessonKey: 'u1-l3', lessonTitle: '植物妈妈有办法', unit: 1, word: '肚子', pinyin: 'dǔ zi' },
    { lessonKey: 'u1-l3', lessonTitle: '植物妈妈有办法', unit: 1, word: '肚皮', pinyin: 'dù pí' },
  ],
}))

const catalog = {
  lessonGroups: [
    { lessonKey: 'g2a::u1-l1', unit: 1, lessonTitle: '小蝌蚪找妈妈', write: ['肚'], writePinyin: ['dù'] },
    { lessonKey: 'g2a::u1-l3', unit: 1, lessonTitle: '植物妈妈有办法', write: ['肚'], writePinyin: ['dù'] },
  ],
  chars: [{ char: '肚', pinyin: 'dù', pinyinAlt: [], phrases: ['肚子'] }],
}

it('chooses a word whose target syllable agrees with the lesson reading', () => {
  const questions = buildSpecialBank('g2a', [1], ['pinyin'], catalog, 'lesson', ['u1-l3'])
  expect(questions).toHaveLength(1)
  expect(questions[0]).toMatchObject({ answer: '肚', hint: 'dù', before: '', after: '皮' })
})

it('skips a conflicting word even when it also occurs in the unannotated phrases', () => {
  const questions = buildSpecialBank('g2a', [1], ['pinyin'], catalog, 'lesson', ['u1-l1'])
  expect(questions).toEqual([])
})
