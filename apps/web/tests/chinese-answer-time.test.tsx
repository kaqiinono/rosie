import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import CharQuizRunner from '../../../packages/chinese/src/components/chars/CharQuizRunner'
import CharWriter, { type CharWriterProps } from '../../../packages/chinese/src/components/chars/CharWriter'

const { writingQuiz } = vi.hoisted(() => ({ writingQuiz: vi.fn() }))
vi.mock('next/navigation', () => ({ usePathname: () => '/chinese/g1b/chars' }))
vi.mock('../../../packages/chinese/src/favorites/FavoriteButton', () => ({ FavoriteButton: () => null }))
vi.mock('../../../packages/chinese/src/components/chars/useWritingQuiz', () => ({ useWritingQuiz: writingQuiz }))
vi.mock('../../../packages/chinese/src/components/chars/WritingLayers', () => ({
  WritingGrid: () => null, WritingLayers: () => null, startOffset: () => undefined,
}))
vi.mock('../../../packages/chinese/src/utils/strokePlacement', () => ({ strokePlacement: () => undefined }))

const before = '2026-12-12T15:59:59.000Z'
const after = '2026-12-12T16:00:01.000Z'
const writer = {
  char: '一', mode: 'quiz', size: 180, showOutline: false,
  characterData: { strokes: ['M0 0L1 0'], medians: [[[0, 0], [1, 0]]] },
} as CharWriterProps

describe('Chinese answer times', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(before))
    writingQuiz.mockReturnValue({ target: null, restart: vi.fn() })
  })
  afterEach(() => { vi.useRealTimers() })

  it('dates each choice when picked even if the batch finishes after midnight', () => {
    const onComplete = vi.fn()
    render(<CharQuizRunner items={[
      { char: '红', charKey: '红', pinyin: 'hóng' },
      { char: '花', charKey: '花', pinyin: 'huā' },
    ]} onComplete={onComplete} />)
    fireEvent.click(screen.getByRole('button', { name: 'hóng' }))
    vi.setSystemTime(new Date(after))
    fireEvent.click(screen.getByRole('button', { name: '下一题' }))
    fireEvent.click(screen.getByRole('button', { name: 'huā' }))
    fireEvent.click(screen.getByRole('button', { name: '查看结果' }))
    expect(onComplete).toHaveBeenCalledWith([
      { charKey: '红', correct: true, answeredAt: before },
      { charKey: '花', correct: true, answeredAt: after },
    ])
  })

  it('retains the final accepted stroke time through delayed confirmation', () => {
    const onQuizComplete = vi.fn()
    render(<CharWriter {...writer} onQuizComplete={onQuizComplete} />)
    act(() => { writingQuiz.mock.calls.at(-1)![0].onCorrect(0, [{ x: 0, y: 0 }]) })
    vi.setSystemTime(new Date(after))
    fireEvent.click(screen.getByRole('button', { name: '写好了' }))
    expect(onQuizComplete.mock.calls[0][0].answeredAt).toBe(before)
  })

  it('does not date a restored completed draft on confirmation', () => {
    const onQuizComplete = vi.fn()
    render(<CharWriter {...writer} onQuizComplete={onQuizComplete}
      initialProgress={{ strokes: [[{ x: 0, y: 0 }]], mistakes: 0, complete: true }} />)
    fireEvent.click(screen.getByRole('button', { name: '写好了' }))
    expect(onQuizComplete.mock.calls[0][0].answeredAt).toBeUndefined()
  })
})
