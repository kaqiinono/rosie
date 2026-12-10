import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import PassageView from '../../../packages/english/src/components/reading/PassageView'
import { saveReadingHardWord } from '../../../packages/english/src/hooks/useHardWords'

vi.mock('@rosie/core', async (original) => ({
  ...await original<typeof import('@rosie/core')>(),
  useAuth: () => ({ user: { id: 'reader' } }),
}))
vi.mock('../../../packages/english/src/hooks/useHardWords', () => ({
  useHardWords: () => ({ match: () => [], savedWords: new Map() }),
  saveReadingHardWord: vi.fn().mockResolvedValue(undefined),
}))

const sentence = 'These peels help soil absorb water.'
const passage = {
  key: '5a-u5l2', stage: '5A', unit: 'Unit 5', lesson: 'Lesson 2', title: 'Kiara’s Solution to Drought',
  paragraphs: [sentence + ' The crops survive.'], listeningBreaks: { 0: ['absorb water.'] },
}

function renderPassage() {
  const { container } = render(<PassageView passage={passage} canSaveHardWords lessonWords={[]} masteryMap={{}}
    renderClipButton={() => <button aria-label="播放当前句">播放</button>} />)
  // jsdom has no layout. Supply geometry for the passage and selection only.
  const article = container.querySelector('article')!
  article.parentElement!.getBoundingClientRect = () => new DOMRect(10, 10, 640, 480)
  return Array.from(article.querySelectorAll('[data-narration-cue]'), cue => cue.firstChild!)
}

function select(start: Node, from: number, end: Node, to: number) {
  const range = document.createRange()
  range.setStart(start, from)
  range.setEnd(end, to)
  range.getBoundingClientRect = () => new DOMRect(50, 100, 80, 20)
  window.getSelection()!.removeAllRanges()
  window.getSelection()!.addRange(range)
  fireEvent(document, new Event('selectionchange'))
}

afterEach(() => {
  window.getSelection()?.removeAllRanges()
  vi.clearAllMocks()
})

describe('厚海正文选词', () => {
  it('saves a phrase across audio cues with its full source sentence and no control labels', async () => {
    const [first, second] = renderPassage()
    select(first, 'These peels help '.length, second, 'absorb'.length)
    fireEvent.click(screen.getByRole('button', { name: '加入难词本' }))
    expect(saveReadingHardWord).toHaveBeenCalledWith('reader', passage, 'soil absorb', sentence)
    expect(await screen.findByRole('button', { name: '已加入难词本' })).toBeDisabled()
  })

  it('offers the action for a single word and hides it when the selection crosses sentences', () => {
    const [, second, third] = renderPassage()
    select(third, 4, third, 9)
    expect(screen.getByRole('button', { name: '加入难词本' })).toBeVisible()
    select(second, 7, third, 9)
    expect(screen.queryByRole('button', { name: '加入难词本' })).toBeNull()
    expect(saveReadingHardWord).not.toHaveBeenCalled()
  })
})
