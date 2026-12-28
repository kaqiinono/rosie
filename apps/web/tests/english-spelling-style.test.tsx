import { describe, expect, it, vi } from 'vitest'
import { render, renderHook, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { JELLY_TILE_SIZE_DEFAULT } from '@rosie/ui'
import { useWordsContext, WordsProvider } from '@rosie/english/WordsContext'
import PracticeSetup from '@rosie/english/components/words/PracticeSetup'
import PlanExtraQuestionView from '@rosie/english/components/words/PlanExtraQuestionView'

vi.mock('@rosie/core', async importOriginal => ({
  ...await importOriginal<typeof import('@rosie/core')>(),
  useAuth: () => ({ user: null }),
}))

const word = { unit: 'Unit 6', lesson: 'Lesson 1', word: 'book', explanation: 'a written work' }
const question = { type: 'D' as const, mask: 'b__k', answer: word.word, options: ['o', 'a'] }

describe('English letter tile preferences', () => {
  it('starts shared practice sessions with jelly', () => {
    const { result } = renderHook(useWordsContext, { wrapper: WordsProvider })
    expect(result.current.practiceButtonStyle).toBe('jelly')
  })

  it('selects jelly by default and forwards a manual switch to candy', async () => {
    const user = userEvent.setup()
    const onStart = vi.fn()
    render(<PracticeSetup words={[word]} scopeLabel="U6L1" onStart={onStart} />)
    expect(screen.getByRole('button', { name: /果冻砖/ })).toHaveAttribute('aria-pressed', 'true')
    const start = screen.getByRole('button', { name: /开始练习/ })
    await user.click(start)
    expect(onStart).toHaveBeenLastCalledWith(expect.any(Array), false, 'jelly')
    await user.click(screen.getByRole('button', { name: /糖果造型/ }))
    await user.click(start)
    expect(onStart).toHaveBeenLastCalledWith(expect.any(Array), false, 'candy')
  })

  it.each([true, false])('defaults to jelly for gaps with pronunciation set to %s', showPronunciation => {
    render(<PlanExtraQuestionView question={question} word={word} disabled={false}
      showPronunciation={showPronunciation} onAnswer={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'o' })).toHaveClass(JELLY_TILE_SIZE_DEFAULT)
  })

  it.each(['jelly', 'candy'] as const)('honors %s in a plan gap without pronunciation', buttonStyle => {
    render(<PlanExtraQuestionView question={question} word={word} disabled={false}
      buttonStyle={buttonStyle} onAnswer={vi.fn()} />)
    const tile = screen.getByRole('button', { name: 'o' })
    if (buttonStyle === 'candy') expect(tile.querySelector('svg')).not.toBeNull()
    else expect(tile).toHaveClass(JELLY_TILE_SIZE_DEFAULT)
  })
})
