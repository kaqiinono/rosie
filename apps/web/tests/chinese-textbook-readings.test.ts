import { describe, expect, it } from 'vitest'
import { getBookPinyinWriteWords } from '../../../packages/chinese/src/utils/chinese-book-content'
import { passageReadingAt, readingPhrases } from '../../../packages/chinese/src/utils/chinese-character-reading'
import { buildPinyinOptions } from '../../../packages/chinese/src/utils/chinese-helpers'
import { buildWordPrintSections } from '../../../packages/chinese/src/utils/chinese-pinyin-write-print-helpers'
import { alignWordPinyin } from '../../../packages/chinese/src/utils/chinese-word-pinyin'
import { LESSON_CHARS } from '../../../packages/chinese/src/utils/g1b/lesson-chars'
import { ACCUMULATION } from '../../../packages/chinese/src/utils/g2b/accumulation'
import { buildSpecialBank } from '../../../packages/chinese/src/special/bank'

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
    const extra = words.filter(w => w.source !== 'teacher')
    const teacher = new Set(words.filter(w => w.source === 'teacher').map(w => w.word))
    expect(extra).toHaveLength(140)
    expect(new Set(extra.map(w => w.word)).size).toBe(extra.length)
    expect(extra.some(w => teacher.has(w.word))).toBe(false)
    expect(extra).toContainEqual(expect.objectContaining({ lessonKey: 'u4-l9', word: '就是', pinyin: 'jiù shì' }))
    expect(extra).toContainEqual(expect.objectContaining({ lessonKey: 'u8-l22', word: '纸船', pinyin: 'zhǐ chuán' }))
    expect(words.some(w => ['就学', '就座', '切菜', '一颗', '杆秤'].includes(w.word))).toBe(false)
  })

  it('同一份词库供老师词卡、专项题与打印使用，待核条目暂缓出题', () => {
    const words = getBookPinyinWriteWords('g2a')
    expect(words.filter(w => w.word === '肚子')).toEqual([
      expect.objectContaining({ lessonKey: 'u1-l3', source: 'teacher', pinyin: 'dù zi' }),
    ])
    expect(words.some(w => w.pendingReview)).toBe(false)
    expect(getBookPinyinWriteWords('g1b').some(w => w.word === '：')).toBe(false)
    const questions = buildSpecialBank('g2a', [1], ['word'], {
      lessonGroups: [
        { lessonKey: 'g2a::u1-l1', lessonTitle: '小蝌蚪找妈妈', unit: 1, write: [], writePinyin: [] },
        { lessonKey: 'g2a::u1-l3', lessonTitle: '植物妈妈有办法', unit: 1, write: [], writePinyin: [] },
      ],
      chars: [],
    })
    expect(questions.find(q => q.answer === '肚子')).toMatchObject({ lessonKey: 'u1-l3', hint: 'dù zi' })
    expect(questions.find(q => q.answer === '肚皮')).toMatchObject({ lessonKey: 'u1-l3', hint: 'dù pí' })
    expect(questions.some(q => q.answer === '小肚')).toBe(false)
    const word = words.find(w => w.word === '哪儿')!
    const [section] = buildWordPrintSections([{ ...word, unitLessonNo: 1, bookLessonNo: 1 }], [])
    expect(section.rows[0][0].cells).toEqual([{ pinyin: 'nǎr' }, { pinyin: '' }])
    expect(alignWordPinyin('一会儿', 'yí huìr')).toEqual(['yí', 'huìr', ''])
    expect(alignWordPinyin('儿童', 'ér tóng')).toEqual(['ér', 'tóng'])
    expect(alignWordPinyin('肚子', 'dù')).toBeNull()
  })

  it('二下园地四按教材顺序使用《管子》原句', () => {
    expect(ACCUMULATION.find(block => block.unit === 4)?.items.map(item => item.text)).toEqual([
      '失信不立。', '诚信者，天下之结也。', '小信成则大信立。',
    ])
  })
})
