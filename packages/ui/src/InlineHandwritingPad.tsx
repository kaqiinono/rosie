'use client'

import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Eraser, Keyboard, Undo2 } from 'lucide-react'
import { StickerCard } from './StickerCard'
import type { HandwritingStroke } from './HandwritingField'
import { Button, Flex, IconButton } from './themes'

/** Original ink shared by previews and exams. A completed stroke commits without a confirmation popover. */
export function InlineHandwritingPad({ label, strokes, onChange, readOnly, word = false, onDrawingChange, canvasSize, onKeyboardRequest, landscape = false, fullWidth = false, crossGuides = false, maxStrokes = 250, trailingAction, compactTools = false, guide, eraseAt }: {
  /** Optional local eraser in canvas coordinates. Only commit the resulting strokes on release. */
  eraseAt?: (ink:readonly HandwritingStroke[], x:number, y:number)=>readonly HandwritingStroke[]
  /** Static SVG under the ink, in canvas coordinates. */
  guide?: ReactNode
  label: string; strokes: readonly HandwritingStroke[]; onChange: (strokes: readonly HandwritingStroke[]) => void
  readOnly: boolean; word?: boolean; onDrawingChange: (drawing: boolean) => void
  canvasSize?: { width: number; height: number }
  onKeyboardRequest?: () => void
  /** Fill the available width, including the tool rail, preserving the ink aspect ratio. */
  fullWidth?: boolean
  /** Square writing area with center guides and controls below the paper. */
  crossGuides?: boolean
  /** Optional action at the end of the below-canvas toolbar in cross-guides mode. */
  trailingAction?: ReactNode
  /** Center the actions below a square pad and show ink tools only after the first stroke. */
  compactTools?: boolean
  maxStrokes?: number
  /** Wider symbol pad; grows with its question row up to 96px. */
  landscape?: boolean
}) {
  const width = canvasSize?.width ?? (word ? 600 : landscape ? 320 : 200)
  const height = canvasSize?.height ?? 200
  const compact = crossGuides && compactTools
  const toolSize = compact ? '3' : crossGuides ? '4' : '1'
  const toolClass = compact ? 'min-h-11 min-w-11' : undefined
  const iconSize = crossGuides ? 24 : 16
  const toolVariant = crossGuides ? 'soft' : 'ghost'
  const toolRadius = crossGuides ? 'full' : undefined
  const showInkTools = !readOnly && (!compact || strokes.length > 0)
  const pointer = useRef<number | null>(null)
  const ink = useRef(strokes)
  const [draft, setDraft] = useState(strokes)
  const [drawing, setDrawing] = useState(false)
  const [canRecover, setCanRecover] = useState(false)
  const release = useRef<(() => void) | null>(null)
  const lastMove = useRef(0)
  const latest = useRef({ onChange, readOnly })
  const callback = useRef(onDrawingChange)
  useLayoutEffect(() => {
    callback.current = onDrawingChange
    latest.current = { onChange, readOnly }
  }, [onDrawingChange, onChange, readOnly])
  const [syncedStrokes, setSyncedStrokes] = useState(strokes)
  if (strokes !== syncedStrokes) {
    setSyncedStrokes(strokes)
    if (!drawing) setDraft(strokes)
  }
  useLayoutEffect(() => { if (pointer.current === null) ink.current = strokes }, [strokes])
  useEffect(() => () => {
    pointer.current = null
    release.current?.()
    callback.current(false)
  }, [])
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (!rect.width || !rect.height) return ink.current.at(-1)?.at(-1) ?? { x: 0, y: 0 }
    const scale = Math.min(rect.width / width, rect.height / height)
    return { x: Math.max(0, Math.min(width, (event.clientX - rect.left - (rect.width - width * scale) / 2) / scale)),
      y: Math.max(0, Math.min(height, (event.clientY - rect.top - (rect.height - height * scale) / 2) / scale)) }
  }
  const show = (next: readonly HandwritingStroke[]) => { ink.current = next; setDraft(next) }
  const move = (event: PointerEvent<SVGSVGElement>, movedAt?: number) => {
    if (readOnly || pointer.current !== event.pointerId) return
    if (crossGuides && event.buttons === 0 && event.type === 'pointermove') {
      endStroke()
      return
    }
    if (movedAt !== undefined) lastMove.current = movedAt
    if (canRecover) setCanRecover(false)
    if (eraseAt) {
      const {x,y}=point(event)
      show(eraseAt(ink.current,x,y))
      return
    }
    const last = ink.current.at(-1)
    if (last && last.length < 2000 && ink.current.reduce((count, stroke) => count + stroke.length, 0) < 10000) show([...ink.current.slice(0, -1), [...last, point(event)]])
  }
  // Clear the lock before releasing capture: lostpointercapture can arrive synchronously.
  function endStroke(cancel = false) {
    if (pointer.current === null) return
    pointer.current = null
    release.current?.()
    release.current = null
    setCanRecover(false)
    setDrawing(false)
    callback.current(false)
    // Drop a cancelled tap, but preserve an interrupted visible line on a writing grid.
    const keepLine = crossGuides && (ink.current.at(-1)?.length ?? 0) > 1
    const next = cancel && !keepLine && !eraseAt ? ink.current.slice(0, -1) : ink.current
    show(next)
    if (!latest.current.readOnly) latest.current.onChange(next)
  }

  function watchStroke(svg: SVGSVGElement, id: number, kind: string) {
    lastMove.current = Date.now()
    const recover = () => { if (pointer.current === id) endStroke() }
    const hidden = () => { if (document.hidden) recover() }
    const outside = (e: globalThis.PointerEvent) => {
      if (e.pointerId !== id || (e.target instanceof Node && svg.contains(e.target))) return
      if (e.type === 'pointercancel') endStroke(true)
      else recover()
    }
    // Another primary contact of the same kind means the previous one has ended.
    const restart = (e: globalThis.PointerEvent) => {
      if (e.isPrimary && e.button === 0 && e.pointerType === kind) recover()
    }
    window.addEventListener('blur', recover)
    window.addEventListener('pagehide', recover)
    document.addEventListener('visibilitychange', hidden)
    window.addEventListener('pointerup', outside, true)
    window.addEventListener('pointercancel', outside, true)
    window.addEventListener('pointerdown', restart, true)
    // A stationary pen might just be pausing. Offer a manual exit without cutting the stroke.
    const timer = window.setInterval(() => {
      if (Date.now() - lastMove.current >= 3000) setCanRecover(true)
    }, 1000)
    release.current = () => {
      window.clearInterval(timer)
      window.removeEventListener('blur', recover)
      window.removeEventListener('pagehide', recover)
      document.removeEventListener('visibilitychange', hidden)
      window.removeEventListener('pointerup', outside, true)
      window.removeEventListener('pointercancel', outside, true)
      window.removeEventListener('pointerdown', restart, true)
      try {
        if (svg.hasPointerCapture?.(id)) svg.releasePointerCapture(id)
      } catch { /* The browser may already have discarded the pointer on pagehide. */ }
    }
  }

  const finish = (event: PointerEvent<SVGSVGElement>) => {
    if (pointer.current !== event.pointerId) return
    if (event.type === 'pointerup') move(event)
    endStroke(event.type === 'pointercancel')
    if (!crossGuides && event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  return <Flex direction={crossGuides ? 'column' : 'row'} align="stretch" className={fullWidth ? 'w-full min-w-0' : landscape ? 'w-fit max-w-full shrink-0 min-h-20 max-h-24' : 'w-fit max-w-full'}>
    <div className={fullWidth ? 'min-w-0 flex-1' : word ? 'w-40 max-w-full' : landscape ? 'w-32 shrink-0' : 'w-14 shrink-0'}>
      <StickerCard size="none" elevation="flat" radius={readOnly || crossGuides ? 'md' : 'left'} className="relative h-full overflow-hidden">
        <svg role="img" aria-label={`${label}，直接手写区域`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet"
          className={fullWidth ? 'block h-auto w-full' : landscape ? 'absolute inset-0 block h-full w-full' : 'block h-20 w-full'} style={{ touchAction: readOnly ? 'auto' : 'none', userSelect: 'none' }}
          onPointerDown={event => {
            if (crossGuides && !event.currentTarget.getBoundingClientRect().width) return
            if (readOnly || pointer.current !== null || !event.isPrimary || event.button !== 0) return
            if (!eraseAt && (ink.current.length >= maxStrokes || ink.current.reduce((count, stroke) => count + stroke.length, 0) >= 10000)) return
            event.preventDefault()
            try { event.currentTarget.setPointerCapture(event.pointerId) }
            catch { if (!crossGuides) return }
            pointer.current = event.pointerId; setDrawing(true); callback.current(true)
            if (crossGuides) watchStroke(event.currentTarget, event.pointerId, event.pointerType)
            const p=point(event)
            show(eraseAt ? eraseAt(ink.current,p.x,p.y) : [...ink.current, [p]])
          }} onPointerMove={event => move(event, Date.now())} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
          {guide ?? (crossGuides
            ? <path d={`M0 ${height / 2}H${width} M${width / 2} 0V${height}`} stroke="var(--gray-6)" strokeWidth={compact ? 4 : 2} strokeDasharray="14 10" />
            : <line x1="8" y1={height * 0.775} x2={width - 8} y2={height * 0.775} stroke="var(--gray-5)" strokeDasharray="6 6" />)}
          <g fill="none" stroke="currentColor" strokeWidth={crossGuides ? 12 : 7} strokeLinecap="round" strokeLinejoin="round">
            {draft.map((stroke, index) => stroke.length === 1
              ? <circle key={index} cx={stroke[0].x} cy={stroke[0].y} r="3.5" fill="currentColor" stroke="none" />
              : <path key={index} d={stroke.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' ')} />)}
          </g>
        </svg>
      </StickerCard>
    </div>
    {(!readOnly || compact) && <StickerCard size="none" elevation="flat" variant={crossGuides ? 'soft' : 'outlined'} tone={crossGuides ? 'paper' : 'white'} radius="none" className={crossGuides ? 'shrink-0' : '-ml-0.5 shrink-0'}>
      <Flex role="group" aria-label={`${label}书写操作`} direction={crossGuides ? 'row' : 'column'}
        justify={compact ? 'center' : crossGuides ? 'end' : 'between'} align="center" gap={compact ? '1' : crossGuides ? '2' : '0'}
        wrap={compact ? 'wrap' : 'nowrap'} minHeight={compact ? '56px' : undefined}
        height="100%" p={crossGuides ? '0' : '1'} pt={crossGuides ? '2' : undefined}>
        {canRecover && drawing && <Button type="button" size="2" color="orange" variant="soft"
          aria-label={`恢复${label}书写`} onClick={() => endStroke()}>恢复书写</Button>}
        {showInkTools && <IconButton size={toolSize} className={toolClass} variant={toolVariant} radius={toolRadius} color="gray"
          title="撤销最后一笔" aria-label={`撤销${label}最后一笔`} disabled={drawing || !strokes.length}
          onClick={() => onChange(strokes.slice(0, -1))}>
          <Undo2 size={iconSize} strokeWidth={crossGuides ? 2 : 1.5} aria-hidden="true" />
        </IconButton>}
        {showInkTools && <IconButton size={toolSize} className={toolClass} variant={toolVariant} radius={toolRadius} color="gray"
          title="清除本格" aria-label={`清除${label}`} disabled={drawing || !strokes.length}
          onClick={() => onChange([])}>
          <Eraser size={iconSize} strokeWidth={crossGuides ? 2 : 1.5} aria-hidden="true" />
        </IconButton>}
        {!readOnly && onKeyboardRequest && <IconButton size="1" variant="ghost" color="gray"
          title={strokes.length ? '清除笔迹后可切换键盘' : '键盘输入'} aria-label={`${label}切换键盘输入`}
          disabled={drawing || strokes.length > 0} onClick={onKeyboardRequest}>
          <Keyboard size={16} strokeWidth={1.5} aria-hidden="true" />
        </IconButton>}
        {crossGuides && trailingAction}
      </Flex>
    </StickerCard>}
  </Flex>
}
