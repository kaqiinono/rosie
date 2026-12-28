import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PlanExtraQuestionView from '@rosie/english/components/words/PlanExtraQuestionView'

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
  await user.click(screen.getByRole('button', { name: 'o' }))
  expect(onAnswer).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: '提交答案' }))
  expect(onAnswer).toHaveBeenCalledTimes(2)
  expect(onAnswer).toHaveBeenLastCalledWith('tour')
})
