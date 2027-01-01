import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { WordEntry } from '@rosie/core'
import { inks, type Brush, type Mark } from '../../utils/print-highlights'

function highlightBackground(brush: Brush): CSSProperties {
  if (brush.fill === 'none') return {}
  return {
    backgroundColor: inks[brush.fill].paper,
    paddingInline: '0.2em',
    borderRadius: '0.28em',
    boxDecorationBreak: 'clone',
    WebkitBoxDecorationBreak: 'clone',
  }
}

export function markStyle(brush: Brush): CSSProperties {
  return {
    ...highlightBackground(brush),
    color: '#171717',
    fontWeight: 800,
    textDecorationLine: brush.style === 'none' ? 'none' : 'underline',
    textDecorationColor: inks[brush.lineColor].line,
    textDecorationStyle: brush.style === 'none' ? undefined : brush.style,
    textDecorationThickness: '0.09em',
    textUnderlineOffset: '0.25em',
    textDecorationSkipInk: 'auto',
  }
}

export type EditDefinition = (word: WordEntry, start: number, end: number) => void

type Range = { start: number; end: number }

function hit(root: HTMLElement, target: Element | null): Range | null {
  const token = target?.closest<HTMLElement>('[data-from]')
  if (!token || !root.contains(token)) return null
  return { start: Number(token.dataset.from), end: Number(token.dataset.to) }
}

export function PrintDefinition({ word, marks, edit }: {
  word: WordEntry
  marks: Mark[]
  edit?: EditDefinition
}) {
  const drag = useRef<{ anchor: Range; pointer: number } | null>(null)
  const [selection, setSelection] = useState<Range | null>(null)
  const text = word.explanation

  function rangeAt(e: PointerEvent<HTMLSpanElement>) {
    const active = drag.current
    if (!active || active.pointer !== e.pointerId) return null
    const token = hit(e.currentTarget, document.elementFromPoint(e.clientX, e.clientY))
    if (!token) return selection
    return { start: Math.min(active.anchor.start, token.start), end: Math.max(active.anchor.end, token.end) }
  }

  function reset() {
    drag.current = null
    setSelection(null)
  }

  function segment(from: number, to: number, mark?: Mark) {
    const part = text.slice(from, to)
    if (!edit) return mark ? <span style={markStyle(mark)}>{part}</span> : part
    const ink = mark && markStyle({ ...mark, fill: 'none' })
    return (
      <span style={mark && highlightBackground(mark)}>
      {Array.from(part.matchAll(/[a-zA-Z0-9À-ɏ]+(?:['’-][a-zA-Z0-9À-ɏ]+)*|\s+|./gu), match => {
        const token = match[0]
        const start = from + match.index!
        const end = start + token.length
        const selected = selection && selection.start <= start && end <= selection.end
        const style = selected ? { backgroundColor: '#cde6ff', color: '#171717' } : ink
        if (/^\s+$/.test(token)) return <span key={start} style={style}>{token}</span>
        return (
          <span
            key={start}
            data-from={start}
            data-to={end}
            role="button"
            tabIndex={0}
            aria-pressed={!!mark}
            className="inline-block max-w-full cursor-pointer touch-none hover:outline hover:outline-1"
            style={style}
            onKeyDown={e => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                edit(word, start, end)
              }
            }}
            onClick={e => { if (e.detail === 0) edit(word, start, end) }}
          >{token}</span>
        )
      })}
      </span>
    )
  }

  const content = <>
    {marks.map((m, i) => (
      <span key={m.start}>{segment(marks[i - 1]?.end ?? 0, m.start)}{segment(m.start, m.end, m)}</span>
    ))}
    {segment(marks[marks.length - 1]?.end ?? 0, text.length)}
  </>
  if (!edit) return content
  return (
    <span
      className="select-none"
      onPointerDown={e => {
        if (e.button !== 0 || !e.isPrimary) return
        const anchor = hit(e.currentTarget, e.target as Element)
        if (!anchor) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { pointer: e.pointerId, anchor }
        setSelection(anchor)
      }}
      onPointerMove={e => {
        if (drag.current?.pointer === e.pointerId) setSelection(rangeAt(e))
      }}
      onPointerUp={e => {
        if (drag.current?.pointer !== e.pointerId) return
        const range = rangeAt(e)
        reset()
        if (range) edit(word, range.start, range.end)
      }}
      onLostPointerCapture={reset}
      onPointerCancel={reset}
    >
      {content}
    </span>
  )
}
