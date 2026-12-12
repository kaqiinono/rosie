'use client'

import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Eraser, Keyboard, Undo2 } from 'lucide-react'
import { StickerCard } from './StickerCard'
import type { HandwritingStroke } from './HandwritingField'
import { Flex, IconButton } from './themes'

/** Original ink shared by previews and exams. A completed stroke commits without a confirmation popover. */
export function InlineHandwritingPad({ label, strokes, onChange, readOnly, word = false, onDrawingChange, canvasSize, onKeyboardRequest, landscape = false, fullWidth = false, crossGuides = false, maxStrokes = 250, trailingAction, compactTools = false }: {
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
  const callback = useRef(onDrawingChange)
  useEffect(() => {
    callback.current = onDrawingChange
  }, [onDrawingChange])
  const [syncedStrokes, setSyncedStrokes] = useState(strokes)
  if (strokes !== syncedStrokes) {
    setSyncedStrokes(strokes)
    if (!drawing) setDraft(strokes)
  }
  useEffect(() => { if (pointer.current === null) ink.current = strokes }, [strokes])
  useEffect(() => () => callback.current(false), [])
  const point = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    const scale = Math.min(rect.width / width, rect.height / height)
    return { x: Math.max(0, Math.min(width, (event.clientX - rect.left - (rect.width - width * scale) / 2) / scale)),
      y: Math.max(0, Math.min(height, (event.clientY - rect.top - (rect.height - height * scale) / 2) / scale)) }
  }
  const show = (next: readonly HandwritingStroke[]) => { ink.current = next; setDraft(next) }
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (readOnly || pointer.current !== event.pointerId) return
    const last = ink.current.at(-1)
    if (last && last.length < 2000 && ink.current.reduce((count, stroke) => count + stroke.length, 0) < 10000) show([...ink.current.slice(0, -1), [...last, point(event)]])
  }
  const finish = (event: PointerEvent<SVGSVGElement>) => {
    if (pointer.current !== event.pointerId) return
    if (event.type === 'pointerup') move(event)
    const next = event.type === 'pointercancel' ? ink.current.slice(0, -1) : ink.current
    pointer.current = null
    setDrawing(false); callback.current(false); show(next)
    if (!readOnly) onChange(next)
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
  }
  return <Flex direction={crossGuides ? 'column' : 'row'} align="stretch" className={fullWidth ? 'w-full min-w-0' : landscape ? 'w-fit max-w-full shrink-0 min-h-20 max-h-24' : 'w-fit max-w-full'}>
    <div className={fullWidth ? 'min-w-0 flex-1' : word ? 'w-40 max-w-full' : landscape ? 'w-32 shrink-0' : 'w-14 shrink-0'}>
      <StickerCard size="none" elevation="flat" radius={readOnly || crossGuides ? 'md' : 'left'} className="relative h-full overflow-hidden">
        <svg role="img" aria-label={`${label}，直接手写区域`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="xMidYMid meet"
          className={fullWidth ? 'block h-auto w-full' : landscape ? 'absolute inset-0 block h-full w-full' : 'block h-20 w-full'} style={{ touchAction: readOnly ? 'auto' : 'none', userSelect: 'none' }}
          onPointerDown={event => {
            if (readOnly || pointer.current !== null || !event.isPrimary || event.button !== 0 || ink.current.length >= maxStrokes || ink.current.reduce((count, stroke) => count + stroke.length, 0) >= 10000) return
            event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId)
            pointer.current = event.pointerId; setDrawing(true); callback.current(true)
            show([...ink.current, [point(event)]])
          }} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
          {crossGuides
            ? <path d={`M0 ${height / 2}H${width} M${width / 2} 0V${height}`} stroke="var(--gray-6)" strokeWidth={compact ? 4 : 2} strokeDasharray="14 10" />
            : <line x1="8" y1={height * 0.775} x2={width - 8} y2={height * 0.775} stroke="var(--gray-5)" strokeDasharray="6 6" />}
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
