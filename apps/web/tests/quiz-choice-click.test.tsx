import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import QuizQuestionBody from '@rosie/english/components/words/QuizQuestionBody'
import PlanExtraQuestionView from '@rosie/english/components/words/PlanExtraQuestionView'
import { useQuizRunner } from '@rosie/english/components/words/useQuizRunner'

vi.mock('@rosie/english/components/words/SpeakButton', () => ({ default: () => null }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function showChoice(type: 'A' | 'B' | 'E' | 'F') {
  vi.useFakeTimers()
  const word = { unit: 'U', lesson: 'L', word: 'politician', explanation: 'an elected official' }
  const other = { ...word, word: 'stump', explanation: 'part of a tree' }
  const options = [word, other]
  const question = type === 'F'
    ? { type, word, prompt: 'She is a ___.', answer: word.word, options: options.map(o => o.word) }
    : { type, word, passageSentence: 'She is a politician.' }
  const onCommit = vi.fn()
  const onAdvance = vi.fn()
  function Practice() {
    const runner = useQuizRunner({ question, onCommit, onAdvance })
    return question.type === 'F'
      ? <PlanExtraQuestionView question={question} word={word} disabled={runner.answered}
          wrongChoices={runner.wrongChoices} selected={runner.selected}
          onAnswer={value => runner.handleMCAnswer(value, question.answer)} />
      : <QuizQuestionBody question={question} options={options} runner={runner} externalFeedback
          score={0} total={2} questionKey={0} />
  }
  render(<Practice />)
  return { onCommit, onAdvance, buttons: screen.getAllByRole('button') }
}

it.each(['A', 'B', 'E', 'F'] as const)('grades %s on tap and advances once after 500 ms', type => {
  const { onCommit, onAdvance, buttons } = showChoice(type)
  fireEvent.click(buttons[0])
  expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ finalCorrect: true, usedRetry: false }))
  expect(screen.queryByText('提交答案')).not.toBeInTheDocument()
  expect(buttons[0]).toBeDisabled()
  fireEvent.click(buttons[1])
  expect(onCommit).toHaveBeenCalledTimes(1)
  act(() => { vi.advanceTimersByTime(499) })
  expect(onAdvance).not.toHaveBeenCalled()
  act(() => { vi.advanceTimersByTime(1) })
  expect(onAdvance).toHaveBeenCalledTimes(1)
})

it('keeps the first miss on screen and accepts a correction without an extra submit', () => {
  const { onCommit, onAdvance, buttons } = showChoice('A')
  fireEvent.click(buttons[1])
  expect(buttons[1]).toBeDisabled()
  act(() => { vi.advanceTimersByTime(1000) })
  expect(onCommit).not.toHaveBeenCalled()
  expect(onAdvance).not.toHaveBeenCalled()
  fireEvent.click(buttons[0])
  expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ finalCorrect: true, usedRetry: true }))
  act(() => { vi.advanceTimersByTime(500) })
  expect(onAdvance).toHaveBeenCalledTimes(1)
})

it.each(['C', 'D'] as const)('waits for manual submission of %s, then advances automatically', type => {
  vi.useFakeTimers()
  const word = { unit: 'U5', lesson: 'L3', word: 'tour', explanation: 'a short visit', ipa: '/tʊr/' }
  const question = type === 'D'
    ? { type, word, mask: 't__r', answer: 'tour', options: ['ou', 'au'], spellingLevel: 3 as const }
    : { type, word }
  const onCommit = vi.fn()
  const onAdvance = vi.fn()
  function Practice() {
    const runner = useQuizRunner({ question, onCommit, onAdvance })
    return question.type === 'D'
      ? <PlanExtraQuestionView question={question} word={word} disabled={runner.answered}
          selected={runner.selected} onAnswer={value => runner.handleMCAnswer(value, question.answer)} />
      : <QuizQuestionBody question={question} options={[]} runner={runner} externalFeedback
          score={0} total={2} questionKey={0} />
  }
  render(<Practice />)
  for (const letter of type === 'D' ? 'ou' : 'tour') {
    fireEvent.click(screen.getAllByRole('button', { name: letter })[0])
  }
  act(() => { vi.advanceTimersByTime(1000) })
  expect(onCommit).not.toHaveBeenCalled()
  expect(onAdvance).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: '提交答案' }))
  expect(onCommit).toHaveBeenCalledWith(expect.objectContaining({ finalCorrect: true }))
  expect(screen.queryByRole('button', { name: /下一题/ })).not.toBeInTheDocument()
  act(() => { vi.advanceTimersByTime(500) })
  expect(onAdvance).toHaveBeenCalledTimes(1)
})
