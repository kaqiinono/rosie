import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { mathAssignmentsForDate } from '@rosie/math-kit/utils/math-helpers'
import TodayMathList from '@/components/today/TodayMathList'

const problem: ReturnType<typeof mathAssignmentsForDate>[number] = {
  planId: 'plan/a&b',
  assignmentId: '2026-12-29::2-11::2-11-W3',
  key: '2-11::2-11-W3',
  lessonId: '2-11',
  section: 'workbook',
  index: 3,
  problemId: '2-11-W3',
  title: '练习3 · 双层正方形的一笔画笔数',
  done: false,
  completedAt: undefined,
}

describe('TodayMathList', () => {
  it('keeps assignment order and separate progress when plans share a problem', () => {
    render(<TodayMathList problems={[
      { ...problem, planId: 'finished', done: true },
      problem,
    ]} />)
    const list = within(screen.getByRole('list', { name: '今日数学题目' }))
    const links = list.getAllByRole('link', { name: /双层正方形的一笔画笔数/ })
    expect(links).toHaveLength(2)
    expect(links[0]).toHaveTextContent('已完成')
    expect(links[0]).toHaveAttribute('href', '/math/ny/2/11/workbook/3')
    expect(links[1]).toHaveTextContent('待练')
    expect(links[1]).toHaveTextContent(/二年级第11讲.*拓展/)
    expect(links[1]).toHaveAttribute('href',
      '/math/ny/plan/practice?plan=plan%2Fa%26b&assignment=2026-12-29%3A%3A2-11%3A%3A2-11-W3')
  })

  it('replaces the practice link on completion and clears the list when assignments disappear', () => {
    const { rerender } = render(<TodayMathList problems={[problem]} />)
    expect(screen.getByRole('link', { name: /练习此题/ })).toBeInTheDocument()
    rerender(<TodayMathList problems={[{ ...problem, done: true }]} />)
    expect(screen.getByRole('link', { name: /回看题目/ })).toHaveAttribute('href', '/math/ny/2/11/workbook/3')
    expect(screen.queryByText('待练')).not.toBeInTheDocument()
    rerender(<TodayMathList problems={[]} />)
    expect(screen.queryByRole('list')).not.toBeInTheDocument()
  })
})
