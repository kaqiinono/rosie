import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useQuizRunner, vocabularyEvidence } from '@rosie/english/components/words/useQuizRunner'
import { settleAdaptivePracticeRound } from '@rosie/english/utils/adaptivePlanPracticeLog'

const rpc = vi.hoisted(() => vi.fn())
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(), supabase: { rpc },
}))

afterEach(() => { vi.useRealTimers() })

it.each(['A', 'B', 'C', 'D', 'E', 'F'] as const)('advances a correct %s only at the expected time', type => {
  vi.useFakeTimers()
  const question = { type, word: { word: 'cat', unit: 'U', lesson: 'L', explanation: '猫' } }
  const onAdvance = vi.fn()
  const onCommit = vi.fn()
  const quiz = renderHook(() => useQuizRunner({ question, onCommit, onAdvance }))
  act(() => {
    if (type === 'C') quiz.result.current.handleSpellSubmit('cat')
    else quiz.result.current.handleMCAnswer('cat')
  })
  expect(onCommit).toHaveBeenCalledTimes(1)
  act(() => { vi.advanceTimersByTime(499) })
  expect(onAdvance).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(1) })
  expect(onAdvance).toHaveBeenCalledTimes(1)
  quiz.unmount()
})

it('stamps a response at the quiz commit and retains that instant in a later adaptive settlement', async () => {
  const answeredAt = '2026-12-12T15:59:00.100Z'
  const finishedAt = '2026-12-13T00:10:00.000Z'
  const word = { id: 'entry', practiceSenseId: 'sense', word: 'cat', unit: 'U', lesson: 'L', explanation: '猫' }
  const question = { word, type: 'A' as const }
  vi.useFakeTimers().setSystemTime(new Date(answeredAt))
  const onCommit = vi.fn()
  const quiz = renderHook(() => useQuizRunner({ question, onCommit, onAdvance: vi.fn() }))
  act(() => quiz.result.current.handleMCAnswer('cat'))
  quiz.unmount()
  vi.setSystemTime(new Date(finishedAt))
  const info = onCommit.mock.calls[0][0]
  expect(info.answeredAt).toBe(answeredAt)
  const evidence = vocabularyEvidence(question, info, false)
  expect(evidence?.answeredAt).toBe(answeredAt)

  const row = {
    wordKey: 'U::L::cat', planId: 'plan', userId: 'child', status: 'LEARNING' as const,
    boxIndex: 1, targetBox: null, streakWrong: 0, nextReviewDate: null, introducedOn: null,
  }
  const outcome = { wordKey: row.wordKey, phase: 'step1_review' as const, quizType: 'A' as const, correct: true }
  rpc.mockResolvedValueOnce({ data: {}, error: null })
  await settleAdaptivePracticeRound({
    sessionId: 'round', userId: row.userId, planId: row.planId, practiceDate: '2026-12-13',
    mode: 'normal', startedAt: '2026-12-12T15:50:00.000Z', finishedAt, newWordCount: 0,
    reviewWordCount: 1, starsEarned: 1, beforeRows: [row], afterRows: [row],
    progressUpdates: [], masteryPatches: [], newGoal: 0, reviewGoal: 1, allDone: true,
    outcomes: [{ ...outcome, evidence }, { ...outcome, answeredAt }, outcome],
  })
  const logs = rpc.mock.calls[0][1].p_word_logs[0].outcomes
  expect(logs[0].answeredAt).toBe(answeredAt)
  expect(logs[1].answeredAt).toBe(answeredAt)
  expect(logs[2].answeredAt).toBeUndefined()
})

it.each(['C', 'D'] as const)('waits on a final %s miss until the answer card is dismissed', type => {
  vi.useFakeTimers()
  const question = { type, word: { word: 'cat', unit: 'U', lesson: 'L', explanation: '猫' } }
  const onAdvance = vi.fn()
  const onCommit = vi.fn()
  const quiz = renderHook(() => useQuizRunner({ question, onCommit, onAdvance }))
  const miss = () => act(() => {
    if (type === 'C') quiz.result.current.handleSpellSubmit('cot')
    else quiz.result.current.handleMCAnswer('cot')
  })
  miss()
  expect(quiz.result.current.attempt).toBe('retry')
  expect(onCommit).not.toHaveBeenCalled()
  miss()
  act(() => { vi.advanceTimersByTime(2000) })
  expect(quiz.result.current.showAnswerCard).toBe(true)
  expect(onAdvance).not.toHaveBeenCalled()
  act(() => quiz.result.current.requestAdvance())
  expect(onAdvance).toHaveBeenCalledTimes(1)
  expect(onCommit).toHaveBeenCalledTimes(1)
  quiz.unmount()
})
