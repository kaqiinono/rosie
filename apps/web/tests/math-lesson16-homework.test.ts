import { describe, expect, it } from 'vitest'
import { PROBLEMS } from '@rosie/math-content/utils/g2/lesson16-data'
import { generateExtraPracticeSections } from '@/lib/math-extra-practice/generate'
import { extraAnswerSlotCount } from '@/lib/math-extra-practice/model'
import {
  gradeExtraPaper, parseExtraProgress, readExtraPaper, validExtraQuestionAnswers, type ExtraPaperRow,
} from '@/lib/math-extra-practice/server'

describe('二年级第16讲课后巩固', () => {
  it('按顺序保留教材20题和补充17题的竖式及其所问结果', () => {
    const expected = [
      [158562], [1827], [2610, 4560], [10348], [7, 8, 3], [2], [142857], [79365], [2345679], [2, 1, 9, 7, 8],
      [348], [741], [1794], [5566], [1034], [11087], [155468], [8, 1, 9, 0], [1237], [9216],
      [428571], [6454], [6674367], [2310], [1056], [1177335], [3054], [40005], [11820],
      [1, 0, 8, 9], [47568, 332976], [109728], [158530], [9975], [5, 8, 3], [6, 9, 1], [327],
    ]
    expect(PROBLEMS.homework).toHaveLength(expected.length)
    PROBLEMS.homework.forEach((problem, index) => {
      expect(problem.id).toBe('2-16-H' + (index + 1))
      expect(problem.verticalPuzzle?.op).toBe(index >= 10 && index < 20 ? '÷' : '×')
      const results = [problem.finalAns, ...(problem.additionalQuestions ?? []).map(q => q.finalAns)]
      expect(results).toEqual(expected[index])
    })
  })

  it('练习3的两组竖式可交换，重复、漏填或写错部分积均不算答对', () => {
    const problem = PROBLEMS.homework.find(p => p.id === '2-16-H3')!
    const check = (digits: number[]) => problem.checkAnswer!(
      Object.fromEntries(digits.map((digit, index) => ['b' + index, digit])),
    ).ok
    // 只取空框。58×45 的部分积是 290、232，48×95 的部分积是 240、432。
    const first = [5, 4, 5, 9, 0, 2, 2, 6, 1]
    const second = [4, 9, 5, 4, 0, 4, 4, 5, 6]
    expect(problem.verticalPuzzle?.requiredSolutionCount).toBe(2)
    expect(check([...first, ...second])).toBe(true)
    expect(check([...second, ...first])).toBe(true)
    expect(check([...first, ...first])).toBe(false)
    expect(check([...first, ...second.slice(0, -1)])).toBe(false)
    const wrong = [...first, ...second]
    wrong[3] = 8 // 只把 290 改为 280，两个最终乘积不变。
    expect(check(wrong)).toBe(false)
  })
})

describe('第16讲课外竖式', () => {
  it('双解新卷隐藏答案、暂存逐格进度，交卷按完整竖式判分', async () => {
    const sections = await generateExtraPracticeSections('variants', [{
      seq: 16, groups: { multiply: { variants: ['all-completions'], count: 1 } },
    }])
    const question = sections[0].questions[0]
    const row: ExtraPaperRow = {
      id: '11111111-1111-4111-8111-111111111111', title: '双解练习', question_count: 1,
      created_at: '2026-12-11T01:00:00Z', submitted_at: null, revision: 0, result: null, answers: {}, sections,
    }
    const draft = readExtraPaper(row).sections[0].questions[0]
    expect(draft.verticalPuzzle?.requiredSolutionCount).toBe(2)
    for (const key of ['answer', 'answerFigure', 'gradingAnswer']) expect(draft).not.toHaveProperty(key)
    expect(draft.verticalPuzzle).not.toHaveProperty('solutionFills')
    expect(draft.fields).toEqual([])

    const solution = question.verticalPuzzle!.solutionFills!
    const digits = Array.from({ length: extraAnswerSlotCount(draft) }, (_, i) => String(solution['b' + i]))
    const partial = digits.map((d, i) => i === 1 ? d : '')
    const save = parseExtraProgress({ id: row.id, revision: 0, action: 'save', answers: { [question.id]: partial } })!
    expect(validExtraQuestionAnswers(question, partial)).toBe(true)
    expect(validExtraQuestionAnswers(question, partial.slice(1))).toBe(false)
    expect(validExtraQuestionAnswers(question, ['12', ...partial.slice(1)])).toBe(false)
    expect(readExtraPaper({ ...row, revision: 1, answers: save.answers }).answers[question.id]).toEqual(partial)
    expect(gradeExtraPaper(sections, save.answers).checks[question.id]).toBe(false)

    const mid = digits.length / 2
    const swapped = [...digits.slice(mid), ...digits.slice(0, mid)]
    const submit = parseExtraProgress({ id: row.id, revision: 1, action: 'submit', answers: { [question.id]: swapped } })!
    const result = gradeExtraPaper(sections, submit.answers)
    expect(result).toEqual({ correct: 1, graded: 1, checks: { [question.id]: true } })
    const reviewed = readExtraPaper({ ...row, revision: 2, result, answers: submit.answers, submitted_at: row.created_at })
    expect(reviewed.sections[0].questions[0].answer).toBe(question.answer)
    expect(reviewed.sections[0].questions[0].answerFigure).toBeDefined()
  })

  it('只读题仅判所求数字，旧卷仍按原来的答案栏判分', async () => {
    const sections = await generateExtraPracticeSections('variants', [{
      seq: 16, groups: { 'multiply-symbols': { variants: ['factor-from-product'], count: 1 } },
    }])
    const question = sections[0].questions[0]
    expect(question.verticalPuzzle?.readonly).toBe(true)
    expect(extraAnswerSlotCount(question)).toBe(1)
    const legacy = {
      seq: 10, title: '旧卷', questions: [{ id: '10-1', type: '数量', text: '共有几只？', answer: '8只',
        fields: [{ kind: 'number' as const, label: '数量', expected: '8', unit: '只' }] }],
    }
    const papers = [...sections, legacy]
    const answers = { [question.id]: [question.fields[0].expected], '10-1': ['８只'] }
    expect(gradeExtraPaper(papers, answers).correct).toBe(2)
    expect(gradeExtraPaper(papers, { ...answers, [question.id]: ['0'] }).checks).toEqual({
      [question.id]: false, '10-1': true,
    })
  })
})
