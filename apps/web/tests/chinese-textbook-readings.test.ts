import { describe, expect, it } from 'vitest'
import { getBookPinyinWriteWords } from '../../../packages/chinese/src/utils/chinese-book-content'
import { passageReadingAt, readingPhrases } from '../../../packages/chinese/src/utils/chinese-character-reading'
import { buildPinyinOptions } from '../../../packages/chinese/src/utils/chinese-helpers'
import { buildWordPrintSections } from '../../../packages/chinese/src/utils/chinese-pinyin-write-print-helpers'
import { alignWordPinyin } from '../../../packages/chinese/src/utils/chinese-word-pinyin'
import { LESSON_CHARS } from '../../../packages/chinese/src/utils/g1b/lesson-chars'
import { LESSON_CHARS as G2A_LESSONS } from '../../../packages/chinese/src/utils/g2a/lesson-chars'
import { ACCUMULATION } from '../../../packages/chinese/src/utils/g2b/accumulation'
import { buildSpecialBank, specialProgress } from '../../../packages/chinese/src/special/bank'

describe('三册语文的词境与题面', () => {
  it('按每次出现的位置取音，语境不足时不给多音字指定单一读法', () => {
    const read = (text: string, index: number, hint: string) =>
      passageReadingAt(text, index, [], [hint]).pinyin
    expect(read('只有一只喜鹊', 0, 'zhǐ')).toBe('zhǐ')
    expect(read('只有一只喜鹊', 3, 'zhǐ')).toBe('zhī')
    expect(read('肚子', 0, 'dǔ')).toBe('dù')
    expect(read('牛肚', 1, 'dù')).toBe('dǔ')
    expect(read('无数珍珠', 1, 'shǔ')).toBe('shù')
    expect(read('数星星', 0, 'shù')).toBe('shǔ')
    expect(read('做的', 1, 'dí')).toBe('de')
    expect(read('的确', 0, 'de')).toBe('dí')
    expect(read('背', 0, 'bèi')).toBe('')
    expect(read('风吹草低见牛羊', 4, 'jiàn')).toBe('xiàn')
  })

  it('让同一课的会认、会写保留不同读音，己和已分属正确课次', () => {
    const music = LESSON_CHARS.find(g => g.lessonKey === 'u3-l6')!
    expect(music.recognizePinyin[music.recognize.indexOf('乐')]).toBe('yuè')
    expect(music.writePinyin[music.write.indexOf('乐')]).toBe('lè')
    const writing = LESSON_CHARS.find(g => g.lessonKey === 'u3-l4')!.write
    expect(writing).toContain('己')
    expect(writing).not.toContain('已')
    expect(LESSON_CHARS.find(g => g.lessonKey === 'u7-l15')!.recognize).toContain('已')
  })

  it('按目标字所在的词取例子，不能用未定音的组词凑题', () => {
    expect(readingPhrases('假', 'jiǎ', ['放假', '暑假'])).not.toContain('放假')
    expect(readingPhrases('假', 'jià', ['放假'])).toContain('放假')
    expect(readingPhrases('背', 'bēi', ['背着'])).not.toContain('背着')
    const options = buildPinyinOptions({ char: '乐', pinyin: 'yuè' }, ['lè', 'yuè', 'yuè'], 5)
    expect(new Set(options).size).toBe(4)
    expect(options).toContain('yuè')
    expect(options).not.toContain('lè')
  })

  it('二上拓展听写按新版课次归组，同一词只安排一次', () => {
    const words = getBookPinyinWriteWords('g2a')
    const extra = words.filter(w => !w.source)
    expect(words.filter(w => w.source === 'textbook' && w.lessonKey === 'u5-l12').map(w => w.word))
      .toEqual(['当作', '前面', '面对面', '出去', '过冬', '知道', '明天', '出来'])
    const teacher = new Set(words.filter(w => w.source === 'teacher').map(w => w.word))
    expect(extra).toHaveLength(140)
    expect(new Set(extra.map(w => w.word)).size).toBe(extra.length)
    expect(extra.some(w => teacher.has(w.word))).toBe(false)
    expect(extra).toContainEqual(expect.objectContaining({ lessonKey: 'u4-l9', word: '就是', pinyin: 'jiù shì' }))
    expect(extra).toContainEqual(expect.objectContaining({ lessonKey: 'u8-l22', word: '纸船', pinyin: 'zhǐ chuán' }))
    expect(words.some(w => ['就学', '就座', '切菜', '一颗', '杆秤'].includes(w.word))).toBe(false)
  })

  it('一下按已学字归课，两册的道理都读轻声', () => {
    const words = getBookPinyinWriteWords('g1b')
    expect(words).toHaveLength(202)
    expect(words.filter(w => w.word === '一支笔').map(w => w.lessonKey)).toEqual(['u7-l14'])
    expect(getBookPinyinWriteWords('g2b')).toHaveLength(240)
    for (const book of ['g2a', 'g2b'] as const) {
      expect(getBookPinyinWriteWords(book)).toContainEqual(expect.objectContaining({ word: '道理', pinyin: 'dào li' }))
    }
  })

  it('同一份词库供老师词卡、专项题与打印使用，待核条目暂缓出题', () => {
    const words = getBookPinyinWriteWords('g2a')
    expect(words.filter(w => w.word === '肚子')).toEqual([
      expect.objectContaining({ lessonKey: 'u1-l3', source: 'teacher', pinyin: 'dù zi' }),
    ])
    expect(words.some(w => w.pendingReview)).toBe(false)
    expect(getBookPinyinWriteWords('g1b').some(w => w.word === '：')).toBe(false)
    const questions = buildSpecialBank('g2a', [1], ['word', 'extension'], { lessonGroups: G2A_LESSONS, chars: [] })
    expect(questions.find(q => q.answer === '肚子')).toMatchObject({ kind: 'word', lessonKey: 'u1-l3', hint: 'dù zi' })
    expect(questions.find(q => q.answer === '肚皮')).toMatchObject({
      kind: 'extension', key: 'g2a:word:肚皮', lessonKey: 'u1-l3', hint: 'dù pí',
    })
    expect(questions.some(q => q.answer === '小肚')).toBe(false)
    const word = words.find(w => w.word === '哪儿')!
    const [section] = buildWordPrintSections([{ ...word, unitLessonNo: 1, bookLessonNo: 1 }], [])
    expect(section.rows[0][0].cells).toEqual([{ pinyin: 'nǎr' }, { pinyin: '' }])
    expect(alignWordPinyin('一会儿', 'yí huìr')).toEqual(['yí', 'huìr', ''])
    expect(alignWordPinyin('儿童', 'ér tóng')).toEqual(['ér', 'tóng'])
    expect(alignWordPinyin('肚子', 'dù')).toBeNull()
  })

  it('二上第一单元两类词可单练，合练时按旧题号分别累计进度', () => {
    const catalog = { lessonGroups: G2A_LESSONS, chars: [] }
    const required = buildSpecialBank('g2a', [1], ['word'], catalog)
    const extra = buildSpecialBank('g2a', [1], ['extension'], catalog)
    const combined = buildSpecialBank('g2a', [1], ['word', 'extension'], catalog, 'kind')
    expect(required).toHaveLength(34)
    expect(extra).toHaveLength(26)
    expect(combined).toEqual([...required, ...extra])
    expect(new Set(combined.map(q => q.key)).size).toBe(60)
    const completed = ['g2a:word:肚子', 'g2a:word:肚皮'].map(key => combined.findIndex(q => q.key === key))
    expect(specialProgress(combined, completed)).toEqual({
      completed: 2, total: 60,
      byKind: { word: { completed: 1, total: 34 }, extension: { completed: 1, total: 26 } },
    })
  })

  it('教材补录词和老师单列的词都归会写词，拓展词仍受课次和审核限制', () => {
    const catalog = { lessonGroups: G2A_LESSONS, chars: [] }
    const required = buildSpecialBank('g2a', [5, 6], ['word'], catalog).map(q => q.answer)
    expect(required).toEqual(expect.arrayContaining(['当作', '面对面', '没有']))
    const extra = buildSpecialBank('g2a', [1], ['extension'], { ...catalog, holds: ['text:u1-l3:肚皮'] }, 'lesson', ['u1-l3'])
    expect(extra).toHaveLength(5)
    expect(extra.every(q => q.lessonKey === 'u1-l3' && q.kind === 'extension' && q.answer !== '肚皮')).toBe(true)
  })

  it('二下园地四按教材顺序使用《管子》原句', () => {
    expect(ACCUMULATION.find(block => block.unit === 4)?.items.map(item => item.text)).toEqual([
      '失信不立。', '诚信者，天下之结也。', '小信成则大信立。',
    ])
  })
})
