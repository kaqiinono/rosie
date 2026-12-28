import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import SpellingComparison from '@rosie/english/components/words/SpellingComparison'

const word = { word: 'tour', explanation: 'a short visit', unit: 'U5', lesson: 'L3' }

it.each([
  ['taur', 'a', 'o'],
  ['tur', '', 'o'],
  ['touer', 'e', ''],
  ['tuor', 'uo', 'ou'],
])('aligns %s with the intended spelling without flagging the matching suffix', (submitted, wrong, right) => {
  render(<SpellingComparison word={word} submitted={submitted} />)
  const entered = screen.getByText('你的答案').nextElementSibling!
  const expected = screen.getByText('正确答案').nextElementSibling!
  expect(entered).toHaveTextContent(submitted)
  expect(expected).toHaveTextContent('tour')
  const changed = (row: Element) => Array.from(row.querySelectorAll('strong'), el => el.textContent).join('')
  expect(changed(entered)).toBe(wrong)
  expect(changed(expected)).toBe(right)
})

it('keeps the issued gap answer and compares dictation with the closest accepted spelling', () => {
  const variant = { ...word, word: 'colour (AmE color)' }
  const view = render(<SpellingComparison word={variant} submitted="coler" />)
  expect(screen.getByText('正确答案').nextElementSibling).toHaveTextContent('color')
  view.rerender(<SpellingComparison word={variant} submitted="coler" gapAnswer="colour" />)
  expect(screen.getByText('正确答案').nextElementSibling).toHaveTextContent('colour')
})
