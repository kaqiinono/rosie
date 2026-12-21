import { StrictMode } from 'react'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { launchConfetti } from '@rosie/core'
import { CandyButton, CandyParticleProvider, ConfettiLayer } from '@rosie/ui'
import { LabeledSlider } from '@rosie/ui/themes'
import { useFormValidation } from '../../../packages/tasks/src/components/shared'

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('React-managed UI feedback', () => {
  it('expires overlapping confetti bursts independently and unsubscribes on unmount', () => {
    vi.useFakeTimers()
    const { container, unmount } = render(<StrictMode><ConfettiLayer /></StrictMode>)
    act(() => launchConfetti(2))
    act(() => vi.advanceTimersByTime(1000))
    act(() => launchConfetti(3))
    expect(container.querySelectorAll('span')).toHaveLength(5)
    act(() => vi.advanceTimersByTime(2000))
    expect(container.querySelectorAll('span')).toHaveLength(3)
    unmount()
    launchConfetti()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('unmounts a local burst when no drawing context is available', () => {
    vi.useFakeTimers()
    const { container } = render(
      <CandyParticleProvider><CandyButton preset="love" particleBurst="local" /></CandyParticleProvider>,
    )
    fireEvent.click(screen.getByRole('button'))
    expect(container.querySelector('[data-candy-particle-canvas="local"]')).toBeInTheDocument()
    act(() => vi.advanceTimersByTime(50))
    expect(container.querySelector('[data-candy-particle-canvas="local"]')).toBeNull()
  })

  it('labels the focusable slider thumb and updates its spoken value', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
    const dial = (value: number) => (
      <LabeledSlider size="2" value={[value]} aria-label="播放位置" aria-valuetext={`${value} 秒`} />
    )
    const { rerender } = render(dial(3))
    const thumb = screen.getByRole('slider', { name: '播放位置' })
    expect(thumb).toHaveAttribute('aria-valuetext', '3 秒')
    rerender(dial(5))
    expect(thumb).toHaveAttribute('aria-valuetext', '5 秒')
  })

  it('focuses and describes only the first invalid field and clears it on input', () => {
    function Editor() {
      const { fieldProps, validateForm } = useFormValidation('error')
      return (
        <form noValidate onSubmit={event => {
          event.preventDefault()
          validateForm(event.currentTarget)
        }}>
          <input required {...fieldProps('first')} />
          <input required {...fieldProps('second')} />
          <p id="error">必填</p>
        </form>
      )
    }
    render(<Editor />)
    const [first, second] = screen.getAllByRole('textbox')
    const form = first.closest('form')!
    fireEvent.submit(form)
    expect(first).toHaveFocus()
    expect(first).toHaveAccessibleDescription('必填')
    expect(second).not.toHaveAttribute('aria-invalid')
    fireEvent.input(first, { target: { value: '课程' } })
    expect(first).not.toHaveAttribute('aria-invalid')
    expect(first).not.toHaveAttribute('aria-describedby')
    fireEvent.submit(form)
    expect(second).toHaveFocus()
    expect(second).toHaveAttribute('aria-invalid', 'true')
  })
})
