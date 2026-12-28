import { expect, it, vi } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PlanExtraQuestionView from '@rosie/english/components/words/PlanExtraQuestionView'

it('lets a learner finish selection first and return to the missing letter in natural', async () => {
  const user = userEvent.setup()
  const onAnswer = vi.fn()
  const word = { unit: 'Unit 6', lesson: 'Lesson 1', word: 'natural selection', explanation: 'a process in nature' }
  render(<PlanExtraQuestionView word={word} disabled={false} onAnswer={onAnswer}
    question={{ type: 'D', mask: 'n______ selec____', answer: word.word, spellingLevel: 3, options: ['tion', 'sion'] }} />)
  const type = async (text: string) => {
    for (const name of text) await user.click(screen.getByRole('button', { name }))
  }
  const first = screen.getByRole('group', { name: '第 1 个单词' })
  const second = screen.getByRole('group', { name: '第 2 个单词' })
  const submit = screen.getByRole('button', { name: '提交答案' })
  expect(screen.queryByText(/逐个点选字母|字母挖空/)).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: '空格' })).not.toBeInTheDocument()
  expect(within(first).getAllByRole('button')).toHaveLength(6)
  expect(within(second).getAllByRole('button')).toHaveLength(4)
  expect(screen.getByRole('button', { pressed: true })).toBe(within(first).getAllByRole('button')[0])

  await type('atual')
  expect(first).toHaveTextContent('natual_')
  const remaining = within(first).getByRole('button', { pressed: true })
  const nextWord = within(second).getAllByRole('button')[0]
  await user.click(nextWord)
  expect(nextWord).toHaveAttribute('aria-pressed', 'true')
  await type('tion')
  expect(second).toHaveTextContent('selection')
  expect(remaining).toHaveAttribute('aria-pressed', 'true')
  expect(submit).toBeDisabled()

  const editable = within(first).getAllByRole('button')
  await user.click(editable[4])
  await user.click(editable[3])
  expect(first).toHaveTextContent('natu___')
  expect(screen.getByRole('button', { pressed: true })).toBe(editable[3])
  await type('ral')
  expect(screen.queryByRole('button', { pressed: true })).not.toBeInTheDocument()
  expect(onAnswer).not.toHaveBeenCalled()
  await user.click(submit)
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith('natural selection')
})

it('keeps spaces and punctuation fixed even when an older mask hides them', async () => {
  const user = userEvent.setup()
  const onAnswer = vi.fn()
  const word = { unit: 'U1', lesson: 'L1', word: "it's me", explanation: 'a greeting' }
  render(<PlanExtraQuestionView word={word} disabled={false} onAnswer={onAnswer}
    question={{ type: 'D', mask: 'i__s_m_', answer: word.word, options: ['te', 'ta'] }} />)
  expect(screen.getAllByText('_')).toHaveLength(2)
  for (const name of ['t', 'e', '提交答案']) await user.click(screen.getByRole('button', { name }))
  expect(onAnswer).toHaveBeenCalledExactlyOnceWith("it's me")
})

it('keeps the correct u on retry and after resume, then waits for submission on both attempts', async () => {
  const user = userEvent.setup()
  const onAnswer = vi.fn()
  const view = (previous?: string) => (
    <PlanExtraQuestionView
      word={{ unit: 'U5', lesson: 'L3', word: 'tour', explanation: 'a short visit', ipa: '/tʊr/' }}
      question={{ type: 'D', mask: 't__r', answer: 'tour', spellingLevel: 3, options: ['ou', 'au'] }}
      disabled={false}
      wrongChoices={previous ? new Set([previous]) : undefined}
      onAnswer={onAnswer}
    />
  )
  const first = render(view())
  await user.click(screen.getByRole('button', { name: 'u' }))
  await user.click(screen.getByRole('button', { name: 'u' }))
  expect(onAnswer).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: '提交答案' }))
  expect(onAnswer).toHaveBeenCalledTimes(1)
  expect(onAnswer).toHaveBeenCalledWith('tuur')
  first.rerender(view('tuur'))
  expect(screen.getAllByText('_')).toHaveLength(1)
  first.unmount()

  render(view('tuur'))
  expect(screen.getAllByText('_')).toHaveLength(1)
  const retry = screen.getByRole('group', { name: '第 1 个单词' })
  expect(within(retry).getAllByRole('button')).toHaveLength(1)
  expect(within(retry).getByRole('button', { pressed: true })).toHaveAccessibleName(/待订正/)
  await user.click(screen.getByRole('button', { name: 'o' }))
  expect(onAnswer).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: '提交答案' }))
  expect(onAnswer).toHaveBeenCalledTimes(2)
  expect(onAnswer).toHaveBeenLastCalledWith('tour')
})
