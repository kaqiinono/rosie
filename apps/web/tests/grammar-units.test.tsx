import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  ExerciseView,
  summarizeExerciseResults,
} from '../../../packages/english/src/grammar/components/ExerciseView'
import { GrammarTableView } from '../../../packages/english/src/grammar/components/LessonView'
import {
  parseGrammarUnitRow,
  type GrammarExerciseGroup,
  type GrammarExerciseItem,
} from '../../../packages/english/src/grammar/types'

const question: GrammarExerciseItem = {
  number: 1, type: 'short_answer', prompt: 'a small box (blue / round)', answer: 'a small round blue box',
}

function group(...items: GrammarExerciseItem[]): GrammarExerciseGroup {
  return { section: '1.1', instruction: '写出完整答案', items }
}

function show(item: GrammarExerciseItem) {
  const result = vi.fn()
  render(
    <ExerciseView
      groups={[group(item)]} isAdmin={false} pageImages={[]}
      onGroupResult={result} onPreviewFigure={() => {}}
    />,
  )
  return result
}

describe('剑桥语法练习', () => {
  it('保留开放题组的位置，仅汇总已判分的题目', () => {
    const open = { ...question, number: 2, answer: '' }
    const groups = [group(question), group(open), group(question, open)]
    const results = new Map([[0, { correct: 1, total: 1 }]])
    expect(summarizeExerciseResults(groups, results)).toBeNull()
    results.set(2, { correct: 0, total: 1 })
    expect(summarizeExerciseResults(groups, results)).toEqual({ correct: 1, total: 2 })
    results.set(2, { correct: 1, total: 1 })
    expect(summarizeExerciseResults(groups, results)).toEqual({ correct: 2, total: 2 })
    expect(summarizeExerciseResults([group(open)], results)).toBeNull()
  })

  it('提示词不够拼出完整答案时允许输入整句', () => {
    const result = show(question)
    fireEvent.change(screen.getByRole('textbox'), { target: { value: question.answer } })
    fireEvent.click(screen.getByRole('button', { name: '检查答案' }))
    expect(result).toHaveBeenCalledWith(0, 1, 1)
  })

  it('排序题选完最后一个词组时自动判分', () => {
    const result = show({ ...question, prompt: '(a box / I / have)', answer: 'I have a box.' })
    for (const name of ['I', 'have']) {
      fireEvent.click(screen.getByRole('button', { name }))
    }
    expect(result).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'a box' }))
    expect(result).toHaveBeenCalledTimes(1)
    expect(result).toHaveBeenCalledWith(0, 1, 1)
  })

  it('严格匹配的答案缺少必需标点时允许整句输入', () => {
    show({ ...question, prompt: '(how / are / you)', answer: 'How are you?', acceptedAnswerSets: [['How are you?']] })
    expect(screen.getByRole('textbox')).toBeInTheDocument()
  })
})

it('中高级表格中的空格不会沿用上一行的勾选标记', () => {
  const table = {
    type: 'grammar_table', headers: ['动词', 'after', 'for'],
    rows: [['ask', '✓', '✓'], ['care', '', '✓']],
  }
  const row = {
    book: 'advanced', unit_number: 92, title: 'Prepositions', title_zh: null,
    category: null, category_zh: null, difficulty: null, book_pages: [], page_images: [],
    lesson: { sections: [{ label: 'A', blocks: [table] }] }, exercises: [],
  }
  const block = parseGrammarUnitRow(row).lesson.sections[0].blocks[0]
  if (block.type !== 'grammar_table') throw Error('缺少语法表格')
  render(<GrammarTableView block={block} />)
  const cells = screen.getByText('care').closest('tr')!.cells
  expect(cells).toHaveLength(3)
  expect(cells[1]).toBeEmptyDOMElement()
  expect(cells[2]).toHaveTextContent('✓')
})
