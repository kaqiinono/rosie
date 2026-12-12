import { useEffect, useRef } from 'react'

/** 跳格时只滚动竖式内部，保留数字键盘的位置。 */
export function useVerticalFocus(active: object) {
  const scrollArea = useRef<HTMLDivElement>(null)
  const activeButton = useRef<HTMLButtonElement>(null)
  const previous = useRef(active)

  useEffect(() => {
    const area = scrollArea.current
    const button = activeButton.current
    if (!area || !button) return
    if (previous.current !== active) button.focus({ preventScroll: true })
    previous.current = active
    if (area.scrollHeight <= area.clientHeight && area.scrollWidth <= area.clientWidth) return
    const viewport = area.getBoundingClientRect()
    const cell = button.getBoundingClientRect()
    area.scrollBy({
      top: cell.top < viewport.top ? cell.top - viewport.top : Math.max(0, cell.bottom - viewport.bottom),
      left: cell.left < viewport.left ? cell.left - viewport.left : Math.max(0, cell.right - viewport.right),
    })
  }, [active])

  return { scrollArea, activeButton }
}
