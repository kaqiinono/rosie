import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { InlineHandwritingPad } from '@rosie/ui'

function start() {
  const onChange = vi.fn()
  const onDrawingChange = vi.fn()
  const old = [{ x: 5, y: 5 }, { x: 50, y: 5 }]
  render(<InlineHandwritingPad label="练习格" crossGuides readOnly={false}
    strokes={[old]} onChange={onChange} onDrawingChange={onDrawingChange} />)
  const pad = screen.getByLabelText('练习格，直接手写区域')
  pad.getBoundingClientRect = () => new DOMRect(0, 0, 200, 200)
  pad.setPointerCapture = vi.fn()
  pad.hasPointerCapture = () => false
  const pen = { pointerId: 9, isPrimary: true, pointerType: 'pen', button: 0, buttons: 1, clientX: 20, clientY: 40 }
  fireEvent.pointerDown(pad, pen)
  fireEvent.pointerMove(pad, { ...pen, clientY: 90 })
  return { pad, pen, onChange, onDrawingChange, old }
}

afterEach(() => { vi.useRealTimers() })
describe('田字格中断恢复', () => {
  it('失焦保留原笔迹，迟到的抬笔不能重复提交', () => {
    const { pad, pen, onChange, onDrawingChange, old } = start()
    fireEvent(window, new Event('blur'))
    fireEvent.pointerUp(pad, pen)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(onChange.mock.calls[0][0][0]).toEqual(old)
    expect(onDrawingChange).toHaveBeenLastCalledWith(false)
    expect(screen.getByLabelText('撤销练习格最后一笔')).toBeEnabled()
  })
  it('漏掉抬笔时，下一次主指针落笔能重新开始', () => {
    const { pad, pen, onChange, onDrawingChange } = start()
    const next = { ...pen, pointerId: 10 }
    fireEvent.pointerDown(pad, next)
    fireEvent.pointerUp(pad, next)
    expect(onChange).toHaveBeenCalledTimes(2)
    expect(onDrawingChange).toHaveBeenLastCalledWith(false)
  })
  it('长停只提供恢复入口，不能强制截笔', () => {
    vi.useFakeTimers()
    const { onChange, onDrawingChange } = start()
    act(() => { vi.advanceTimersByTime(4000) })
    expect(onChange).not.toHaveBeenCalled()
    fireEvent.click(screen.getByLabelText('恢复练习格书写'))
    expect(onDrawingChange).toHaveBeenLastCalledWith(false)
  })
})
