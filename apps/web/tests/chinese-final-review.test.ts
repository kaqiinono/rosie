import { describe, expect, it } from 'vitest'
import { books, progress } from '@rosie/workbook'
import { buildSheet } from '../src/components/workbook/material'
import { assess, cells } from '../src/components/workbook-preview/practice'
import { buildReview } from '../../../packages/chinese/src/final-review/bank'
import { dailyWordScope } from '../../../packages/chinese/src/final-review/dailyScope'
import { topics } from '../../../packages/chinese/src/final-review/types'
import { LESSON_CHARS } from '../../../packages/chinese/src/utils/g2a/lesson-chars'
import { LESSON_CHARS as previous } from '../../../packages/chinese/src/utils/g1b/lesson-chars'
import { optionalWritingReading } from '../../../packages/chinese/src/utils/optional-writing-reading'
import { buildSpecialBank, type SpecialQuestion } from '../../../packages/chinese/src/special/bank'
import { emptyWriting, parseWritingDraft } from '../../../packages/chinese/src/special/writingDraft'
import { practiceOutcome } from '../../../packages/chinese/src/special/types'

const ALL_UNITS = [1, 2, 3, 4, 5, 6, 7, 8]
const sheets = books.find(book => book.id === 'g2a-cn')!.pages.map(page => buildSheet(page, page.image))
const dailyWords = sheets.map(sheet => sheet.questions.flatMap(q => q.daily ? [q.daily.word] : []))

describe('二上期末清单和范围', () => {
  it('按课保留不同字音、去重词表和完整的写字表，练习编号不冲突', () => {
    const { items, byId, words } = buildReview(LESSON_CHARS, [], [], dailyWords)
    expect(new Set(items.map(item => item.topic))).toEqual(new Set(Object.keys(topics)))
    expect(byId.size).toBe(items.length)
    expect(items.filter(item => item.topic === 'recognize')).toHaveLength(482)
    expect(items.filter(item => item.topic === 'writing')).toHaveLength(250)
    expect(words.items.filter(item => item.group === '课本词语表')).toHaveLength(236)
    expect(words.items.filter(item => item.group === '补字练习')).toHaveLength(75)
    expect(words.coverage).toHaveLength(250)
    expect(words.coverage.filter(c => !c.words.length && !c.example)).toEqual([])
    expect(words.rows.filter(row => row.evidence.length > 1 && !row.outside)).toHaveLength(12)
    expect(words.optional).toHaveLength(102)
    expect(words.optional.filter(item => item.ink)).toHaveLength(90)
    expect(words.optional.find(i => i.title === '无边无际')?.answer).toBe('无边无')
    expect(optionalWritingReading('谢', '谢谢', 0)).toBe('xiè')
    expect(optionalWritingReading('谢', '谢谢', 1)).toBe('xie')
    expect(words.optional.find(i => i.title === '海湾')).toMatchObject({
      outside: '湾', answer: '海', ink: true, dailySyllables: ['hǎi', 'wān'],
    })
    expect(words.optional.find(i => i.title === '乌龟')).toMatchObject({ answer: '', ink: false })
    for (const item of words.optional) {
      expect(byId.has(item.id)).toBe(false)
      expect(dailyWordScope(item.answer, 0).outside).toBe('')
      expect(item.prompt).not.toContain('□')
    }
    for (const item of items) {
      if (item.choices) {
        expect(item.choices, item.id).toContain(item.answer)
        expect(new Set(item.choices).size, item.id).toBe(item.choices.length)
      }
    }
  })

  it('提前不等于超纲，第一天和后续页采用同一范围', () => {
    expect(dailyWordScope('肚皮', 1)).toEqual({ outside: '', early: '肚' })
    expect(dailyWordScope('肚皮', 0)).toEqual({ outside: '', early: '' })
    expect(dailyWordScope('乌龟', 0).outside).toBe('乌龟')
    expect(dailyWordScope('海湾', 0).outside).toBe('湾')
    expect(dailyWords.flat()).toHaveLength(261)
    const outside = dailyWords.flat().filter(word => dailyWordScope(word, 0).outside)
    expect(new Set(outside).size).toBe(102)
    for (const word of outside) for (const char of dailyWordScope(word, 0).outside) {
      expect(optionalWritingReading(char, word), word + '·' + char).toBeTruthy()
    }
  })

  it('暂停审核的字词不会被同册的复习题重新引入', () => {
    const { words, items } = buildReview(LESSON_CHARS, [], ['dictation:u1-l2:海洋', 'write:u1-l1:短'], dailyWords)
    expect(words.items.find(item => item.id === 'word-海洋')).toBeUndefined()
    expect(items.find(item => item.id === 'word-char-短')).toBeUndefined()
    expect(items.find(item => item.topic === 'writing' && item.title === '短')).toBeUndefined()
  })
})

describe('选写字和必写字各自处理', () => {
  it('部分超纲只核对必写字，已有选写格的笔迹和错误文字不影响评分', () => {
    const sheet = sheets[12]
    const i = dailyWords[12].indexOf('海湾')
    const [sea, bay] = cells(sheet.questions[i], i)
    expect(bay.given).toBe('湾')
    const ignored = { [bay.key]: { text: '弯', strokes: [], reading: true } }
    expect(assess(sheet, i, ignored)).toBe('未做')
    expect(assess(sheet, i, { ...ignored, [sea.key]: { text: '海', strokes: [] } })).toBe('答对了')
    expect(assess(sheet, i, { ...ignored, [sea.key]: { text: '每', strokes: [] } })).toBe('再想想')
  })

  it('整词可跳过，既不抬高正确率也不残留在错题里', () => {
    expect(assess(sheets[0], dailyWords[0].indexOf('乌龟'), {})).toBe('选写')
    expect(progress(['选写', '答对了', '再想想'], { 1: true, 2: true }, [0])).toEqual({
      count: 3, complete: 3, correct: 1, assessed: 2, done: true, wrong: [2], pending: [],
    })
  })

  it('诗文的范字按本句注音，选写格默认跳过，不允许把必写格标为跳过', () => {
    const bank = buildSpecialBank('g2a', ALL_UNITS, ['poem', 'accumulation'], {
      lessonGroups: LESSON_CHARS, chars: [], previouslyTaught: previous.flatMap(g => g.write),
    })
    expect(optionalWritingReading('见', '风吹草低见牛羊')).toBe('xiàn')
    expect(optionalWritingReading('塞', '白马西风塞上')).toBe('sài')
    for (const q of bank) {
      const initial = emptyWriting(q)
      for (const i of q.unlearned ?? []) {
        expect(optionalWritingReading(q.answer[i], q.answer), q.answer).toBeTruthy()
        expect(initial.cells[i].skipped, q.key).toBe(true)
        expect(practiceOutcome(q, i)).toBe('practice')
        expect(emptyWriting(q, false).cells[i].skipped).toBeFalsy()
      }
    }
    const word: SpecialQuestion = {
      key: 'g2a:word:海湾', unit: 4, title: '看拼音', kind: 'word', answer: '海湾',
      before: '', after: '', unlearned: [1],
    }
    const state = emptyWriting(word)
    expect(state.cells[0].skipped).toBeFalsy()
    expect(state.cells[1].skipped).toBe(true)
    expect(practiceOutcome(word, 0)).toBeUndefined()
    expect(practiceOutcome(word, 1)).toBe('practice')
    const draft = { ...state, version: '4652b851-46d1-4375-a9fb-0a02aba128e4' }
    expect(parseWritingDraft(word, draft)?.cells[1].skipped).toBe(true)
    state.cells[0].skipped = true
    expect(parseWritingDraft(word, draft)).toBeNull()
  })
})
