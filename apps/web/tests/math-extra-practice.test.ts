import { describe, expect, it } from 'vitest'
import { buildExtraAnswerFields, gradeExtraAnswers } from '@rosie/math-content/utils/g2/worksheets/extra-grading'
import { generateExtraPracticeSections } from '@/lib/math-extra-practice/generate'
import { gradeExtraPaper, readExtraPaper, type ExtraPaperRow } from '@/lib/math-extra-practice/server'

describe('课外题组卷', () => {
  it('按讲次生成所选变式，而且不读取题库原题', async () => {
    const sections = await generateExtraPracticeSections('variants', [
      { seq: 10, groups: { relations: { variants: ['headsum-legsum', 'headsum-legdiff'], count: 1 } } },
      { seq: 13 },
    ])
    expect(sections.map(section => section.seq)).toEqual([10, 13])
    expect(sections[0].questions).toHaveLength(2)
    expect(sections.flatMap(section => section.questions).length).toBeGreaterThan(1)
    expect(sections.flatMap(section => section.questions).every(question => question.source === '生成新题' && !question.originalId)).toBe(true)
  })

  it('包含选中的全部专项小问，并保留共享题干', async () => {
    const [section] = await generateExtraPracticeSections('supplement-practice', [{ seq: 10 }])
    expect(section.questions).toHaveLength(32)
    expect(section.questions.some(question => question.sharedStem)).toBe(true)
  })

  it('按专项题实际所求的结果判分，省略参考解析中的中间量', async () => {
    const [section] = await generateExtraPracticeSections('balance-calculation', [{ seq: 12 }])
    const question = section.questions.find(item => item.variant === '求总量')!
    expect(question.fields).toHaveLength(1)
  })
})

describe('课外题判分', () => {
  it('按答案栏识别单位和全角数字，不给交换鸡兔数量的答案计分', () => {
    const fields = buildExtraAnswerFields({ text: '鸡兔各有多少只？', answer: '鸡 7 只，兔 14 只' })
    expect(fields.map(field => field.label)).toEqual(['鸡（只）', '兔（只）'])
    expect(gradeExtraAnswers(fields, ['７只', '14'])).toBe(true)
    expect(gradeExtraAnswers(fields, ['14', '7'])).toBe(false)
  })

  it('能判选图题，将要求说明理由的题留给自评', () => {
    const fields = buildExtraAnswerFields({ text: '下面哪几幅图符合要求？', answer: '2、4号' })
    expect(gradeExtraAnswers(fields, ['４、２'])).toBe(true)
    expect(buildExtraAnswerFields({ text: '请画一个三角形并说明理由。', answer: '3厘米' })).toEqual([])
  })

  it('交卷前隐藏参考答案，自评题不计入自动得分', () => {
    const numeric = { id: '10-1', type: '数量', text: '一共有多少只？', answer: '8只' }
    const row: ExtraPaperRow = {
      id: '11111111-1111-4111-8111-111111111111', title: '课外题',
      created_at: '2026-12-02T03:00:00Z', submitted_at: null, revision: 0, question_count: 2,
      result: null, answers: { '10-1': ['8'] },
      sections: [{ seq: 10, title: '鸡兔同笼', questions: [
        { ...numeric, fields: buildExtraAnswerFields(numeric) },
        { id: '10-2', type: '画图', text: '请画图。', answer: '参考画法', fields: [] },
      ] }],
    }
    const draftQuestion = readExtraPaper(row).sections[0].questions[0]
    expect(draftQuestion.answer).toBeUndefined()
    expect(draftQuestion.fields[0]).not.toHaveProperty('expected')
    const result = gradeExtraPaper(row.sections, row.answers)
    expect(result).toEqual({ correct: 1, graded: 1, checks: { '10-1': true } })
    expect(readExtraPaper({ ...row, result, submitted_at: row.created_at }).sections[0].questions[0].answer).toBe('8只')
  })
})
