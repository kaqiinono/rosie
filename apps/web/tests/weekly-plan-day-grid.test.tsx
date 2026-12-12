import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import WeeklyPlanDayGrid from '../../../packages/english/src/components/words/WeeklyPlanDayGrid'
import WeeklyPlanActions from '../../../packages/english/src/components/words/WeeklyPlanActions'

const grid = {
  plan: {
    days: [['a', 'a'], ['b'], ['a', 'c'], ['b'], ['d', 'c'], [], ['e']].map((newWordKeys, i) => ({
      date: `2026-12-${10 + i}`, newWordKeys,
    })),
    progress: { '2026-12-11': { quizDone: true } },
  },
  today: '2026-12-12',
  cnDays: ['周四', '周五', '周六', '周日', '周一', '周二', '周三'],
  planClassification: new Map([['b', 'preview'], ['d', 'preview'], ['a', 'consolidate']] as const),
}

describe('weekly plan day selection', () => {
  it('counts each key once across days, including keys on completed days and unknown keys', () => {
    render(<WeeklyPlanDayGrid {...grid} selectedDate={null} onSelect={vi.fn()} />)
    const cards = screen.getAllByRole('button')
    expect(cards).toHaveLength(7)
    expect(cards[0]).toHaveTextContent('必记 1 · 预习 0')
    expect(cards[1]).toHaveTextContent('✓ 完成')
    expect(cards[2]).toHaveTextContent('今天')
    expect(cards[3]).toHaveTextContent('必记 2 · 预习 1')
    expect(cards[5]).toHaveTextContent('必记 2 · 预习 2')
    expect(cards[6]).toHaveTextContent('必记 3 · 预习 2')
  })

  it('gives completion precedence over today and passes a second selection back as null', () => {
    const onSelect = vi.fn()
    const view = render(<WeeklyPlanDayGrid {...grid} today="2026-12-11" selectedDate={null} onSelect={onSelect} />)
    const completed = screen.getByRole('button', { name: /周五.*12\/11.*完成/ })
    fireEvent.click(completed)
    expect(onSelect).toHaveBeenLastCalledWith('2026-12-11')
    view.rerender(<WeeklyPlanDayGrid {...grid} today="2026-12-11" selectedDate="2026-12-11" onSelect={onSelect} />)
    expect(completed).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(completed)
    expect(onSelect).toHaveBeenLastCalledWith(null)
  })
})

describe('weekly practice actions', () => {
  it('preserves legacy subtask scores including zero and hides split actions for daily assignments', () => {
    const onStart = vi.fn()
    const props = { configured: false, consolidateCount: 2, previewCount: 1, onStart }
    const view = render(<WeeklyPlanActions {...props} daily={false}
      progress={{ quizDone: false, consolidateDone: true, consolidateScore: 0 }} />)
    fireEvent.click(screen.getByRole('button', { name: /必记 0%/ }))
    fireEvent.click(screen.getByRole('button', { name: /预习/ }))
    view.rerender(<WeeklyPlanActions {...props} daily />)
    fireEvent.click(screen.getByRole('button'))
    expect(onStart.mock.calls).toEqual([['consolidate'], ['preview'], ['all']])
  })

  it('starts configured required practice first and still offers preview-only days', () => {
    const onStart = vi.fn()
    const props = { configured: true, daily: false, previewCount: 1, onStart }
    const view = render(<WeeklyPlanActions {...props} consolidateCount={2} progress={{ quizDone: true }} />)
    fireEvent.click(screen.getByRole('button', { name: '重练必做' }))
    fireEvent.click(screen.getByRole('button', { name: '练习预习词' }))
    view.rerender(<WeeklyPlanActions {...props} consolidateCount={0} />)
    fireEvent.click(screen.getByRole('button'))
    expect(onStart.mock.calls).toEqual([['consolidate'], ['preview'], ['all']])
  })
})
