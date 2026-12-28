import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CandyParticleProvider, JELLY_TILE_SIZE_DEFAULT } from '@rosie/ui'
import { SpellTiles, type SpellButtonStyle } from '@rosie/english'

function setup(word: string, buttonStyle?: SpellButtonStyle) {
  const onSubmit = vi.fn<(val: string) => void>()
  const utils = render(
    <CandyParticleProvider>
      <SpellTiles word={word} buttonStyle={buttonStyle} onSubmit={onSubmit} answered={false} isCorrect={null} />
    </CandyParticleProvider>,
  )
  return { onSubmit, ...utils }
}

async function clickPoolLetter(user: ReturnType<typeof userEvent.setup>, letter: string) {
  // Pool letter tiles are <button>letter</button>. Use the first one with that
  // accessible name (slot tiles are <div>, so they won't be matched).
  const candidates = screen.getAllByRole('button', { name: letter })
  await user.click(candidates[0])
}

function findSpaceTile(): HTMLButtonElement {
  // The space tile renders the ␣ glyph (jelly mode also sets aria-label="空格").
  const buttons = Array.from(document.querySelectorAll('button')) as HTMLButtonElement[]
  const space = buttons.find(
    (b) => b.textContent?.includes('␣') || b.getAttribute('aria-label') === '空格',
  )
  if (!space) throw new Error('space tile not found')
  return space
}

describe('SpellTiles', () => {
  it('uses a local particle canvas when a candy letter is tapped', async () => {
    const user = userEvent.setup()
    const context = {} as CanvasRenderingContext2D
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(context)
    const requestAnimationFrame = vi
      .spyOn(window, 'requestAnimationFrame')
      .mockReturnValue(1)
    const { unmount } = setup('abc', 'candy')

    expect(document.querySelector('canvas')).toBeNull()
    await clickPoolLetter(user, 'a')

    const canvas = document.querySelector<HTMLCanvasElement>(
      'canvas[data-candy-particle-canvas="local"]',
    )
    expect(canvas).not.toBeNull()
    expect(canvas?.style.width).not.toBe('100%')
    expect(canvas?.style.height).not.toBe('100%')

    expect(document.querySelectorAll('canvas')).toHaveLength(1)
    unmount()
    expect(document.querySelector('canvas')).toBeNull()
    getContext.mockRestore()
    requestAnimationFrame.mockRestore()
  })

  it('REGRESSION: submits the user-placed letters, not the correct answer', async () => {
    const user = userEvent.setup()
    const { onSubmit } = setup('abc')

    // Deliberately place letters in the WRONG order
    await clickPoolLetter(user, 'c')
    await clickPoolLetter(user, 'b')
    await clickPoolLetter(user, 'a')

    expect(onSubmit).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith('cba')
    expect(onSubmit).not.toHaveBeenCalledWith('abc')
  })

  it('submits the correct answer when letters are placed in order', async () => {
    const user = userEvent.setup()
    const { onSubmit } = setup('abc')

    await clickPoolLetter(user, 'a')
    await clickPoolLetter(user, 'b')
    await clickPoolLetter(user, 'c')

    expect(onSubmit).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    expect(onSubmit).toHaveBeenCalledWith('abc')
  })

  it('allows editing a full spelling before manual submission', async () => {
    const user = userEvent.setup()
    const { onSubmit, container } = setup('abc')
    const submit = screen.getByRole('button', { name: '提交答案' })

    await clickPoolLetter(user, 'a')
    await clickPoolLetter(user, 'b')
    expect(submit).toBeDisabled()
    await clickPoolLetter(user, 'a')
    expect(submit).toBeEnabled()
    await user.click(container.querySelector<HTMLElement>('[data-magic-slot="2"]')!)
    expect(submit).toBeDisabled()
    await clickPoolLetter(user, 'c')
    expect(onSubmit).not.toHaveBeenCalled()
    await user.click(submit)
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(onSubmit).toHaveBeenCalledWith('abc')
  })

  it('handles phrases with the space tile', async () => {
    const user = userEvent.setup()
    const { onSubmit } = setup('ab cd')

    await clickPoolLetter(user, 'a')
    await clickPoolLetter(user, 'b')
    await user.click(findSpaceTile())
    await clickPoolLetter(user, 'c')
    await clickPoolLetter(user, 'd')

    await user.click(screen.getByRole('button', { name: '提交答案' }))
    expect(onSubmit).toHaveBeenCalledWith('ab cd')
  })

  it('removes a placed letter when its slot is tapped', async () => {
    const user = userEvent.setup()
    const { container, onSubmit } = setup('abc')

    await clickPoolLetter(user, 'a')
    await clickPoolLetter(user, 'b')

    // Tap the first filled slot to clear it
    const slots = container.querySelectorAll('[class*="border-2"][class*="text-[#f0f0ff]"]')
    const firstFilledSlot = Array.from(slots).find(el => el.textContent === 'a') as HTMLElement
    expect(firstFilledSlot).toBeDefined()
    await user.click(firstFilledSlot)

    await clickPoolLetter(user, 'c')
    expect(onSubmit).not.toHaveBeenCalled()
    await clickPoolLetter(user, 'a')
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    expect(onSubmit).toHaveBeenCalledWith('cba')
  })
})

describe('spelling trays', () => {
  it.each([undefined, 1, 2, 3, 5, 6] as const)('defaults to jelly for spelling level %s', spellingLevel => {
    render(<SpellTiles word="cat" spellingLevel={spellingLevel} onSubmit={vi.fn()} answered={false} isCorrect={null} />)
    expect(screen.getByRole('button', { name: 'c' })).toHaveClass(JELLY_TILE_SIZE_DEFAULT)
  })

  it.each(['candy', 'jelly'] as const)('does not show sick in answer order with the %s preference', async buttonStyle => {
    // This pair seed leaves s, i, ck in their original order after the initial shuffle.
    const user = userEvent.setup()
    const { container } = render(
      <CandyParticleProvider>
        <SpellTiles word="sick" spellingLevel={4} pairId="000004d6" buttonStyle={buttonStyle}
          onSubmit={vi.fn()} answered={false} isCorrect={null} />
      </CandyParticleProvider>,
    )
    const order = () => screen.getAllByRole('button', { name: /^(s|i|ck)$/ })
      .map(button => button.getAttribute('aria-label') ?? button.textContent)
    const initial = order()
    expect([...initial].sort()).toEqual(['ck', 'i', 's'])
    expect(initial.join('')).not.toBe('sick')
    await clickPoolLetter(user, 'i')
    expect(order()).toEqual(initial.filter(tile => tile !== 'i'))
    await user.click(container.querySelector<HTMLElement>('[data-magic-slot="0"]')!)
    expect(order()).toEqual(initial)
  })

  it.each(['candy', 'jelly'] as const)('uses whole tiles and restores their original slots with the %s preference', async (buttonStyle) => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    const { container } = render(
      <CandyParticleProvider>
        <SpellTiles word="natural selection" spellingLevel={4} buttonStyle={buttonStyle}
          onSubmit={onSubmit} answered={false} isCorrect={null} />
      </CandyParticleProvider>,
    )
    const button = (name: string) => screen.queryByRole('button', { name })
    const trayOrder = () => screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent)
    const original = trayOrder()
    await clickPoolLetter(user, 'tion')
    expect(button('tion')).toBeNull()
    expect(button('t')).toBeEnabled()
    expect(button('n')).toBeEnabled()
    await user.click(container.querySelector<HTMLElement>('[data-magic-slot="2"]')!)
    expect(trayOrder()).toEqual(original)

    for (const tile of ['n', 'a', 't', 'ur', 'al']) await clickPoolLetter(user, tile)
    await user.click(findSpaceTile())
    expect(button('空格')).toBeNull()
    await clickPoolLetter(user, 's')
    await clickPoolLetter(user, 'e')
    expect(button('e')).toBeEnabled()
    await clickPoolLetter(user, 'l')
    await clickPoolLetter(user, 'e')
    expect(button('e')).toBeNull()
    await clickPoolLetter(user, 'c')
    await clickPoolLetter(user, 'tion')
    expect(screen.getAllByRole('button')).toEqual([screen.getByRole('button', { name: '提交答案' })])
    expect(onSubmit).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    expect(onSubmit).toHaveBeenCalledWith('natural selection')
  })

  it('keeps the entire gap tray reusable, including distractors', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    render(<SpellTiles word="book" spellingLevel={4} buttonStyle="jelly"
      letterGap={{ mask: 'b__k', mode: 'letters' }} onSubmit={onSubmit} answered={false} isCorrect={null} />)
    const buttons = screen.getAllByRole('button')
    expect(buttons.length).toBeGreaterThan(2)
    await clickPoolLetter(user, 'o')
    await clickPoolLetter(user, 'o')
    expect(screen.getAllByRole('button')).toEqual(buttons)
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    expect(onSubmit).toHaveBeenCalledWith('book')
  })
})

describe('combination spelling layout', () => {
  it.each([undefined, 'candy', 'jelly'] as const)('gives C4 whole teams full-size jelly tiles with preference %s', buttonStyle => {
    render(<SpellTiles word="natural selection" spellingLevel={4} buttonStyle={buttonStyle}
      onSubmit={vi.fn()} answered={false} isCorrect={null} />)
    for (const name of ['t', 'ur', 'tion']) {
      const tile = screen.getByRole('button', { name })
      expect(tile).toHaveClass('w-max', 'whitespace-nowrap')
      expect(tile.querySelector('svg, .text-base')).toBeNull()
    }
  })

  it('preserves explicitly selected candy for a letter gap even when a spelling level is supplied', () => {
    render(<SpellTiles word="book" spellingLevel={4} buttonStyle="candy" letterGap={{ mask: 'b__k', mode: 'letters' }}
      onSubmit={vi.fn()} answered={false} isCorrect={null} />)
    expect(screen.getByRole('button', { name: 'o' }).querySelector('svg')).not.toBeNull()
  })
})
