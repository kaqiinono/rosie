import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import PracticeBoard from '../../../packages/chinese/src/special/PracticeBoard'
import RecitationPractice from '../../../packages/chinese/src/special/RecitationPractice'
import { practiceOutcome, type SpecialCell } from '../../../packages/chinese/src/special/types'
import { startPractice, submitPractice } from '../../../packages/chinese/src/special/client'
import { readInk } from '../../../packages/chinese/src/special/inkReader'

vi.mock('@rosie/core', async importOriginal => ({
  ...await importOriginal<typeof import('@rosie/core')>(),
  useAuth: () => ({ user: { id: 'student' } }), notifyPlanCompletion: vi.fn(),
}))
vi.mock('../../../packages/chinese/src/special/client', () => ({
  startPractice: vi.fn(), submitPractice: vi.fn(), loadSpecialPlanProgress: vi.fn(),
  previewPractice: vi.fn().mockResolvedValue({ question: null, stamp: 'end' }),
}))
vi.mock('../../../packages/chinese/src/favorites/FavoriteButton', () => ({ FavoriteButton: () => null }))
vi.mock('../../../packages/chinese/src/special/inkReader', async importOriginal => ({
  ...await importOriginal<typeof import('../../../packages/chinese/src/special/inkReader')>(),
  prepareInkReader: vi.fn(),
  readInk: vi.fn(() => {
    const result = { trace: '丨', ocr: null, score: 0, ambiguous: true }
    return { result, done: Promise.resolve(result), candidates: ['丨'] }
  }),
}))
vi.mock('../../../packages/chinese/src/special/recognizeInk', () => ({
  matchesInkStrokeCount: vi.fn(async (char: string, count: number) => char === '一' && count === 1),
}))
vi.mock('../../../packages/chinese/src/components/chars/WritingLayers', () => ({
  WritingGrid: () => null, WritingLayers: () => null,
}))

const question = { key: 'character:一', kind: 'character', unit: 1, title: '练写', answer: '一', before: '', after: '' } as const

// jsdom has no scrolling, layout or pointer capture.
HTMLElement.prototype.scrollIntoView ??= vi.fn()

function writeStroke(pad: HTMLElement, horizontal = false) {
  pad.getBoundingClientRect = () => new DOMRect(0, 0, 100, 100)
  pad.setPointerCapture = vi.fn()
  pad.hasPointerCapture = () => false
  const pointer = { pointerId: 1, button: 0, isPrimary: true, clientX: 20 }
  fireEvent.pointerDown(pad, { ...pointer, clientY: 10 })
  fireEvent.pointerUp(pad, { ...pointer, clientX: horizontal ? 80 : 20, clientY: horizontal ? 10 : 90 })
}

describe('专项书写提交', () => {
  it('停笔后提交本机认准的字，复用本次笔迹的识别结果', async () => {
    const result = { trace: '一', ocr: '一', score: 0.99, ambiguous: false }
    vi.mocked(readInk).mockReturnValueOnce({ result, done: Promise.resolve(result), candidates: ['一'] })
    const saved = vi.fn()
    render(<PracticeBoard question={question} onSubmit={async prepare => { saved(await prepare()) }} />)
    writeStroke(screen.getByLabelText(/直接手写区域/), true)
    expect(saved).not.toHaveBeenCalled()
    await waitFor(() => expect(saved).toHaveBeenCalledOnce(), { timeout: 2500 })
    expect(saved.mock.calls[0][0][0].evidence.local).toEqual(result)
  })

  it('独立写保留原笔迹和本机识别证据，跟写只记辅助练习', async () => {
    const saved = vi.fn()
    render(<PracticeBoard question={question} onSubmit={async prepare => { saved(await prepare()) }} />)
    const submit = screen.getByRole('button', { name: '写好了' })
    expect(submit).toBeDisabled()
    writeStroke(screen.getByLabelText(/直接手写区域/))
    expect(submit).toBeDisabled()
    fireEvent.click(await screen.findByRole('button', { name: '丨' }, { timeout: 2500 }))
    expect(submit).toBeEnabled()
    fireEvent.click(submit)
    await waitFor(() => expect(saved).toHaveBeenCalledOnce())
    const [cell]: SpecialCell[] = saved.mock.calls[0][0]
    expect(cell.strokes).toEqual([[{ x: 200, y: 100 }, { x: 200, y: 900 }]])
    expect(cell.recognized).toBeNull()
    expect(readInk).toHaveBeenCalledWith(cell.strokes)
    expect(cell.evidence?.local).toEqual({ trace: '丨', ocr: null, score: 0, ambiguous: true, confirmed: '丨', candidates: ['丨'] })
    expect(practiceOutcome(question, 0, cell.writingAids, cell.guided)).toBeUndefined()
    expect(practiceOutcome(question, 0, [], true)).toBe('assisted')
    expect(practiceOutcome(question, 0, ['trace'], true)).toBe('assisted')
  })

  it('日积月累从保存结果中读取本题成绩和完成进度', async () => {
    const attempt = {
      id: 'first', book: 'g2a', created_at: '2026-12-16', cells: null,
      question: { ...question, key: 'accumulation:1', kind: 'accumulation' as const },
    }
    vi.mocked(startPractice).mockResolvedValueOnce({ attempt })
    vi.mocked(submitPractice).mockResolvedValueOnce({
      attempt: { ...attempt, progress: { completed: 1, total: 1 },
        cells: [{ strokes: [[{ x: 200, y: 100 }]], recognized: '一', outcome: 'correct' }] },
      next: { attempt: null, exhausted: true },
    })
    const complete = vi.fn()
    render(<RecitationPractice book="g2a" unit={1} target={{ accumulationId: 'sample' }} onComplete={complete} />)
    const result = { trace: '一', ocr: '一', score: 0.99, ambiguous: false }
    vi.mocked(readInk).mockReturnValueOnce({ result, done: Promise.resolve(result), candidates: ['一'] })
    writeStroke(await screen.findByLabelText(/直接手写区域/), true)
    fireEvent.click(await screen.findByRole('button', { name: '写好了' }, { timeout: 2500 }))
    fireEvent.click(await screen.findByRole('button', { name: '完成' }))
    expect(complete).toHaveBeenCalledWith(100)
  })
})
