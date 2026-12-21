import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import PracticeBoard from '../../../packages/chinese/src/special/PracticeBoard'
import type { SpecialQuestion } from '../../../packages/chinese/src/special/bank'
import type { SpecialCell } from '../../../packages/chinese/src/special/types'

vi.mock('../../../packages/chinese/src/special/client', () => ({
  syncWritingDraft: () => Promise.reject(new Error('offline')),
}))
vi.mock('../../../packages/chinese/src/special/inkReader', () => ({ readInk: () => ({ result: null }) }))
vi.mock('../../../packages/chinese/src/special/AnswerReview', () => ({ default: () => <p>已对照</p> }))
vi.mock('../../../packages/chinese/src/special/Dictation', () => ({ default: () => null }))
vi.mock('../../../packages/chinese/src/components/chars/CharWriter', () => ({
  default: () => null, WritingModePicker: () => null,
}))
vi.mock('@rosie/ui/themes', () => ({
  Button: ({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled: boolean }) =>
    <button disabled={disabled} onClick={onClick}>{children}</button>,
}))
vi.mock('@rosie/ui', () => ({
  Check: () => null, StickerCard: () => null, LearningIcon: () => null,
  InlineHandwritingPad: ({ strokes, onChange, trailingAction }: {
    strokes: SpecialCell['strokes']; onChange: (ink: SpecialCell['strokes']) => void; trailingAction: ReactNode
  }) => <>
    <button onClick={() => onChange([...strokes, [{ x: 8, y: 9 }]])}>笔画 {strokes.length}</button>
    {trailingAction}
  </>,
}))

afterEach(() => { cleanup(); localStorage.clear() })

it('reopens the same reservation after unmount, survives a failed submit and clears only on confirmation', async () => {
  const q: SpecialQuestion = { key: 'q', answer: '日', kind: 'character', before: '', after: '', title: '会写字', unit: 1 }
  const props = { question: q, target: { owner: 'child', id: 'a' },
    onSubmit: vi.fn().mockRejectedValueOnce(new Error('请重试')) }
  const first = render(<PracticeBoard {...props} />)
  fireEvent.click(screen.getByText('笔画 0'))
  first.unmount()
  const second = render(<PracticeBoard {...props} />)
  fireEvent.click(screen.getByText('笔画 1'))
  fireEvent.click(screen.getByText('写好了'))
  expect(await screen.findByText('请重试')).toBeTruthy()
  expect(screen.getByText('笔画 2')).toBeTruthy()
  expect(localStorage.length).toBe(1)
  second.rerender(<PracticeBoard {...props} graded={{ cells: [] }} />)
  expect(localStorage.length).toBe(0)
  second.rerender(<PracticeBoard {...props} target={{ ...props.target, id: 'b' }} />)
  expect(screen.getByText('笔画 0')).toBeTruthy()
})
