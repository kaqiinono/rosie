import { expect, it } from 'vitest'
import { buildSpecialBank, specialQuestionHeld } from '../../../packages/chinese/src/special/bank'
import type { ChineseLessonRow } from '../../../packages/chinese/src/types/chineseCharData'
import { getLessonReadingWords, isDictationHeld, isTextHeld } from '../../../packages/chinese/src/utils/chinese-book-content'
import { buildPinyinWriteItems } from '../../../packages/chinese/src/utils/chinese-pinyin-write-helpers'
import { buildCharPrintSections, buildWordPrintSections } from '../../../packages/chinese/src/utils/chinese-pinyin-write-print-helpers'

const holds = ['dictation:u1-l3:肚子', 'dictation:u1-l3:肚皮']
const lesson: ChineseLessonRow = {
  lessonKey: 'g2a::u1-l3', unit: 1, lesson: 3, lessonTitle: '植物妈妈有办法', lessonKind: 'lesson',
  grade: 2, semester: '上', sortOrder: 3, recallPhrases: [], reviewHolds: holds,
}
const group = { ...lesson, recognize: [], recognizePinyin: [], write: ['肚'], writePinyin: ['dù'] }

it('移出听写只匹配同课整词，课文继续使用原词注音，需修订仍暂停原句', () => {
  expect(isDictationHeld(holds, lesson.lessonKey, '肚皮')).toBe(true)
  expect(isDictationHeld(holds, 'u1-l1', '肚皮')).toBe(false)
  expect(isDictationHeld(holds, 'u1-l3', '白肚皮')).toBe(false)
  expect(isTextHeld(holds, lesson.lessonKey, '肚皮')).toBe(false)
  expect(getLessonReadingWords(lesson.lessonKey, holds)).toContainEqual(expect.objectContaining({ word: '肚皮', pinyin: 'dù pí' }))
  expect(isTextHeld(['text:u1-l3:肚皮'], lesson.lessonKey, '白肚皮')).toBe(true)
})

it('普通练习和打印跳过归档词，单字提示不经备用组词补回', () => {
  const words = buildPinyinWriteItems([{ lesson, group }], [lesson], 'g2a').map(item => item.word)
  expect(words).toContain('出发')
  expect(words).not.toContain('肚子')
  expect(words).not.toContain('肚皮')
  const card = { ...lesson, unitLessonNo: 3, bookLessonNo: 3 }
  expect(buildWordPrintSections([{ ...card, word: '肚子', pinyin: 'dù zi' }], [lesson])).toEqual([])
  const [section] = buildCharPrintSections([{
    ...card, char: '肚', charKey: 'g2a::肚', pinyin: 'dù', isWrite: true, isRecognize: false,
  }], [lesson])
  expect(section.rows[0][0].clue).toBe('写字表')
})

it('专项题库和待答快照共用归档规则，保留单字书写', () => {
  const data = { lessonGroups: [group], chars: [{ char: '肚', pinyin: 'dù', pinyinAlt: [], phrases: ['肚皮', '肚子'] }] }
  const before = buildSpecialBank('g2a', [1], ['word', 'extension'], data)
  expect(before.filter(q => specialQuestionHeld(q, holds)).map(q => q.answer).sort()).toEqual(['肚子', '肚皮'])
  const after = buildSpecialBank('g2a', [1], ['word', 'extension', 'pinyin', 'character'], { ...data, holds })
  expect(after.some(q => q.answer === '肚子' || q.answer === '肚皮')).toBe(false)
  expect(after.filter(q => q.answer === '肚')).toEqual([expect.objectContaining({ kind: 'character', before: '', after: '' })])
})
