import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useQuizRunner } from '@rosie/english/components/words/useQuizRunner'

vi.mock('@rosie/ui', () => ({
  usePracticePulse: () => ({ pulse: null, respond: vi.fn(), reset: vi.fn() }),
}))

function setup(type: 'C' | 'D', resumeSpelling?: string) {
  const question = { type, word: { unit: 'U1', lesson: 'L1', word: 'book', explanation: 'a written work' } }
  const onAdvance = vi.fn()
  const onCommit = vi.fn()
  const { result, unmount } = renderHook(() => useQuizRunner({ question, onAdvance, onCommit, resumeSpelling }))
  const submit = (answer: string) => act(() => {
    if (type === 'C') result.current.handleSpellSubmit(answer)
    else result.current.handleMCAnswer(answer, 'book')
  })
  return { result, submit, onAdvance, onCommit, unmount }
}

describe.each(['C', 'D'] as const)('English %s submission', type => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it.each([false, true])('advances exactly once on success (retry = %s)', retry => {
    const { submit, onAdvance, onCommit, result } = setup(type)
    if (retry) {
      submit('boak')
      act(() => { vi.advanceTimersByTime(1000) })
      expect(onAdvance).not.toHaveBeenCalled()
      expect(result.current.attempt).toBe('retry')
    }
    submit('book')
    expect(result.current.showAnswerCard).toBe(false)
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ usedRetry: retry, finalCorrect: true }))
    act(() => { vi.advanceTimersByTime(499) })
    expect(onAdvance).not.toHaveBeenCalled()
    act(() => { vi.advanceTimersByTime(1000) })
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('waits for the answer card after a final miss', () => {
    const { submit, onAdvance, result } = setup(type)
    submit('boak')
    submit('beek')
    act(() => { vi.advanceTimersByTime(2000) })
    expect(result.current.showAnswerCard).toBe(true)
    expect(onAdvance).not.toHaveBeenCalled()
    act(() => result.current.requestAdvance())
    expect(onAdvance).toHaveBeenCalledTimes(1)
  })

  it('resumes completed answers without committing twice and cancels timers on exit', () => {
    const previous = setup(type)
    previous.submit('book')
    previous.unmount()
    const restored = setup(type, 'book')
    act(() => { vi.advanceTimersByTime(1000) })
    expect(previous.onAdvance).not.toHaveBeenCalled()
    expect(restored.onAdvance).toHaveBeenCalledTimes(1)
    expect(restored.onCommit).not.toHaveBeenCalled()
  })
})
