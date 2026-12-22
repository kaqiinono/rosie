import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import PlanExtraQuestionView from '@rosie/english/components/words/PlanExtraQuestionView'

it('keeps the u from au on retry and after resume, then checks tour as soon as o is filled', async () => {
  const user = userEvent.setup()
  const onAnswer = vi.fn()
  const view = (previous?: string) => (
    <PlanExtraQuestionView
      word={{ unit: 'U5', lesson: 'L3', word: 'tour', explanation: 'a short visit', ipa: '/tʊr/' }}
      question={{ type: 'D', mask: 't__r', answer: 'tour', spellingLevel: 1, options: ['ou', 'au'] }}
      disabled={false}
      wrongChoices={previous ? new Set([previous]) : undefined}
      onAnswer={onAnswer}
    />
  )
  const first = render(view())
  await user.click(screen.getByRole('button', { name: 'au' }))
  await user.click(screen.getByRole('button', { name: /确认答案/ }))
  expect(onAnswer).toHaveBeenCalledWith('taur')
  first.rerender(view('taur'))
  expect(screen.getAllByText('_')).toHaveLength(1)
  first.unmount()

  render(view('taur'))
  expect(screen.getAllByText('_')).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'o' }))
  expect(onAnswer).toHaveBeenCalledTimes(2)
  expect(onAnswer).toHaveBeenLastCalledWith('tour')
})
