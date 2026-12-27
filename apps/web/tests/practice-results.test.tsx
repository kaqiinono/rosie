import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { bookScore, pages, progress } from '@rosie/workbook'
import { RetryActions } from '../../../packages/chinese/src/RetryActions'
import { retryKey, selectWorkbookQuestions, workbookKey } from '../../../packages/chinese/src/special/retryQuestions'
import { resolveCharacterChoice } from '../../../packages/chinese/src/special/characterChoices'
import type { SpecialQuestion } from '../../../packages/chinese/src/special/bank'
import { PracticeScore } from '../../../packages/ui/src/PracticeScore'
import { practiceCounts, recordReview, writingResult } from '../../../packages/chinese/src/practiceResults'

afterEach(() => {
  cleanup()
  localStorage.removeItem('review-a')
  localStorage.removeItem('review-b')
})

it('多格手写按整题汇总，待批、选写和辅助练写不计错', () => {
  const results = [
    writingResult([{ outcome: 'correct' }, { outcome: 'skipped' }]),
    writingResult([{ outcome: 'correct' }, { outcome: 'incorrect' }, { outcome: 'incorrect' }]),
    writingResult([{ outcome: 'correct' }, { outcome: 'pending' }]),
    writingResult([{ outcome: 'assisted' }, { outcome: 'practice' }]),
    writingResult([{ outcome: 'skipped' }]),
  ]
  expect(practiceCounts([...results, 'weak', 'self'])).toEqual({
    correct: 1, graded: 2, pending: 1, unscored: 2, weak: 1, self: 1,
  })
})

it('续练保留本轮判定，同题重试不重复计数，换题单或重开不串分', () => {
  const log = recordReview('review-a', 5, 'one', 'correct')
  recordReview('review-a', 5, 'two', 'wrong')
  const saved = recordReview('review-a', 5, 'two', 'wrong')
  expect(saved.marks).toEqual({ one: 'correct', two: 'wrong' })
  expect(recordReview('review-b', 5, 'three', 'pending', log).marks).toEqual({ three: 'pending' })
  expect(recordReview('review-a', 6, 'two', 'self', saved).marks).toEqual({ two: 'self' })
})

it('按已判题显示正确率，全部待批时不显示错误数或百分比', () => {
  const view = render(<PracticeScore correct={3} graded={4} pending={1} />)
  expect(view.container.textContent).toContain('答对 3 题')
  expect(view.container.textContent).toContain('答错 1 题')
  expect(view.container.textContent).toContain('正确率 75%')
  view.rerender(<PracticeScore correct={0} graded={0} pending={2} />)
  expect(view.container.textContent).toContain('待批 2 题')
  expect(view.container.textContent).not.toMatch(/答错|%/)
})

it('整套成绩覆盖当前页旧记录，漏页时不显示整套统计', () => {
  const [a, b, c] = pages
  const stored = progress(['答对了', '再想想', '待复核'], { 0: true, 1: true, 2: true }, [])
  const records = [a, b].map(page => ({ page_key: page.key, updated_at: '', summary: stored }))
  const latest = progress(['答对了', '选写'], { 0: true }, [0])
  expect(bookScore([a, b], records, b, latest)).toEqual({ correct: 2, graded: 3, pending: 1 })
  expect(bookScore([a, b, c], records, b, latest)).toBeUndefined()
})

it('完成页可分别重练本次和全册错题，本次全对也可以练历史错题', () => {
  const opened: string[][] = []
  const retry = (keys: string[]) => { opened.push(keys) }
  const view = render(<RetryActions current={['a']} all={['a', 'b']} onRetry={retry} />)
  fireEvent.click(view.getByText('重练本次错题 1'))
  fireEvent.click(view.getByText('重练专项全部错题 2'))
  view.rerender(<RetryActions current={[]} all={['b']} onRetry={retry} />)
  fireEvent.click(view.getByText('重练本次错题 0'))
  fireEvent.click(view.getByText('重练专项全部错题 1'))
  expect(opened).toEqual([['a'], ['a', 'b'], ['b']])
})

it('同字不同错笔各练一次，重复、失效或不存在的题不加入加练', () => {
  const key = 'g2a:stroke-order:大'
  const original: SpecialQuestion = {
    key, unit: 1, kind: 'stroke-order', answer: '大', title: '笔顺', before: '', after: '',
    choicePool: { answers: ['横', '撇', '捺'], distractors: ['横', '撇', '捺', '点', '竖'] },
  }
  const questions = selectWorkbookQuestions([original], [
    key + '#3', key + '#1', key + '#3', key + '#4', 'g2a:stroke-order:天#1',
  ])
  const resolved = questions.map(q => resolveCharacterChoice(q, '00010002000300040005'))
  expect(resolved.map(q => q.choice?.strokeNumber)).toEqual([1, 3])
  expect(resolved.map(q => q.choice?.correct)).toEqual(['横', '捺'])
  expect(resolved.map(retryKey)).toEqual([key + '#1', key + '#3'])
  expect(resolved.map(q => workbookKey(q.key))).toEqual([key, key])
  expect(original.key).toBe(key)
  expect(original.choicePool?.fixedStroke).toBeUndefined()
})

it('按题键选题，同一道多格题只出现一次，未选题不进入加练', () => {
  const question: SpecialQuestion = {
    key: 'g2a:word:天空', unit: 1, kind: 'word', answer: '天空', title: '词语', before: '', after: '',
  }
  const bank = [question, { ...question, unit: 2, answer: '白云', key: 'g2a:word:白云' }]
  expect(selectWorkbookQuestions(bank, [question.key, question.key])).toEqual([question])
  expect(selectWorkbookQuestions(bank, [])).toEqual([])
})
