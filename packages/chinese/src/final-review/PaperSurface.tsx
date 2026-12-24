'use client'

import { memo, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Button } from '@rosie/ui/themes'
import { layoutPaper, type PaperMark, type PenInk } from './compositionPaper'
import './compositionPaper.css'

type Line = PenInk[number]
type Contact = {
  id: number
  index: number
  rect: DOMRect
  started: number
  pen: boolean
  line: Line
}

function addPoint(contact: Contact, x: number, y: number) {
  const { rect, line } = contact
  const clamp = (n: number) => Math.round(Math.max(0, Math.min(1000, n)))
  const p = { x: clamp((x - rect.left) * 1000 / rect.width), y: clamp((y - rect.top) * 1000 / rect.height) }
  const last = line.at(-1)
  if (line.length < 256 && (!last || Math.hypot(last.x - p.x, last.y - p.y) >= 9)) line.push(p)
}

const Ink = memo(function Ink({ lines }: { lines: PenInk }) {
  return <svg aria-hidden viewBox="0 0 1000 1000" className="absolute inset-0 size-full"
    stroke="currentColor" fill="none" strokeWidth="28" strokeLinecap="round" strokeLinejoin="round">
    {lines.map((line, i) => <polyline key={i} points={line.map(p => p.x + ',' + p.y).join(' ')} />)}
  </svg>
})

type Props = {
  marks: PaperMark[]
  cursor: number
  original: boolean
  disabled: boolean
  locked: boolean
  onDrawing: (index: number | null) => void
  onSelect: (index: number) => void
  onStroke: (index: number, line: Line) => void
}

export function PaperSurface({ marks, cursor, original, disabled, locked, onDrawing, onSelect, onStroke }: Props) {
  const boxes = useMemo(() => layoutPaper(marks), [marks])
  const contact = useRef<Contact | null>(null)
  const ignoreTouchBefore = useRef(0)
  const [preview, setPreview] = useState<{ index: number; lines: PenInk }>()
  const [large, setLarge] = useState(false)
  const selected = boxes.findIndex(box => box.index === cursor || box.tailIndex === cursor)
  const current = marks[cursor]
  const next = boxes.find(box => box.index > cursor)

  const paper = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const element = paper.current
    if (!element) return
    const prevent = (event: Event) => event.preventDefault()
    element.addEventListener('selectstart', prevent)
    element.addEventListener('gesturestart', prevent, { passive: false })
    return () => {
      element.removeEventListener('selectstart', prevent)
      element.removeEventListener('gesturestart', prevent)
    }
  }, [])

  function down(event: PointerEvent<HTMLDivElement>) {
    if (disabled || event.button !== 0 || !event.isPrimary) return
    const el = (event.target as Element).closest<HTMLElement>('[data-paper-index]')
    if (!el) return
    event.preventDefault()
    const index = Number(el.dataset.paperIndex)
    if (index < 0) return
    const pen = event.pointerType === 'pen'
    if (event.pointerType === 'touch' && (Date.now() < ignoreTouchBefore.current ||
      Math.max(event.width, event.height) > 42)) return
    if (contact.current && (!pen || contact.current.pen)) return
    const rect = el.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    if (pen) ignoreTouchBefore.current = Date.now() + 850
    const next: Contact = { id: event.pointerId, index, pen, rect, started: Date.now(), line: [] }
    addPoint(next, event.clientX, event.clientY)
    contact.current = next
    setPreview(undefined)
    onDrawing(index)
    try { event.currentTarget.setPointerCapture(event.pointerId) } catch { /* Interrupted contact. */ }
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = contact.current
    if (!active || active.id !== event.pointerId) return
    event.preventDefault()
    if (!event.buttons && event.pointerType !== 'touch') { finish(event); return }
    const before = active.line.length
    addPoint(active, event.clientX, event.clientY)
    if (active.line.length !== before) setPreview({ index: active.index, lines: [[...active.line]] })
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const active = contact.current
    if (!active || active.id !== event.pointerId) return
    if (event.type === 'lostpointercapture' && event.target !== event.currentTarget) return
    contact.current = null
    if (active.pen) ignoreTouchBefore.current = Date.now() + 850
    setPreview(undefined)
    onDrawing(null)
    if (disabled || event.type === 'pointercancel') return
    if (event.type === 'pointerup') addPoint(active, event.clientX, event.clientY)
    const start = active.line[0]
    const minimum = Math.max(22, 2000 / active.rect.width)
    const moved = active.line.some(p => Math.hypot(start.x - p.x, start.y - p.y) >= minimum)
    if (moved) onStroke(active.index, active.line)
    else if (event.type === 'pointerup' && Date.now() - active.started < 450) onSelect(active.index)
  }

  useEffect(() => {
    const cancel = () => {
      if (!contact.current) return
      contact.current = null
      setPreview(undefined)
      onDrawing(null)
    }
    window.addEventListener('blur', cancel)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [onDrawing])

  function content(index: number, label?: string) {
    const mark = marks[index]
    const active = preview?.index === index
    const showInk = mark?.ink && (original || active || !mark.char || mark.char === '□')
    return <>
      {showInk && mark.ink ? <Ink lines={mark.ink} /> : !active && label}
      {active && <Ink lines={preview.lines} />}
      {mark?.char === '□' && mark.ink && <span className="cn-paper-question">?</span>}
    </>
  }
  return <div ref={paper} className="cn-paper-surface" data-locked={disabled}
    onContextMenu={event => event.preventDefault()} onDragStart={event => event.preventDefault()}
    onPointerDown={down} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={finish} onLostPointerCapture={finish}>
    <div className="cn-paper-grid" role="group" aria-label="写话方格，每行十八格，开头空两格">
      {boxes.map((box, i) => <div key={i} data-paper-index={box.index}
        className="cn-paper-cell" data-active={!locked && i === selected}>
        {box.indent ? <span className="cn-paper-dot" /> : content(box.index, box.label)}
        {box.tail && <span data-paper-index={box.tailIndex} className="cn-paper-tail">{box.tail}</span>}
      </div>)}
    </div>
    {!locked && <div className="cn-paper-enlarge" data-expanded={large}>
      <div className="cn-paper-cell cn-paper-big" data-paper-index={cursor} data-active>
        {content(cursor, current?.char)}
      </div>
      <div className="space-y-1 text-sm text-text-secondary">
        <p>第 {Math.floor(selected / 18) + 1} 行 · 第 {selected % 18 + 1} 格</p>
        <p className="cn-paper-large-tip">也可以在大格里写</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" color="teal" disabled={disabled || !!preview || !current || !next}
            onClick={() => next && onSelect(next.index)}>下一格</Button>
          <Button type="button" className="cn-paper-size-toggle" color="teal" variant="ghost"
            disabled={disabled || !!preview} onClick={() => setLarge(!large)}>
            {large ? '收起大格' : '放大当前格'}
          </Button>
        </div>
      </div>
    </div>}
  </div>
}
