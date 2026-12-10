'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AppDialog, BookOpen, InlineHandwritingPad, StickerCard, X, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button, IconButton } from '@rosie/ui/themes'
import CharWriter from '../components/chars/CharWriter'
import type { SpecialQuestion } from './bank'
import { expectedStrokeCount, recognizeInk } from './recognizeInk'
import type { SpecialCell } from './types'

type Ink = SpecialCell['strokes']
const canvasSize = { width: 1000, height: 1000 }
const emptyCell = (): SpecialCell => ({ strokes: [], recognized: null })

function compactStroke(stroke: HandwritingStroke, limit: number): Ink[number] {
  // Keep endpoints and enough intermediate points to reproduce the child's original path.
  const count = Math.min(stroke.length, limit)
  return Array.from({ length: count }, (_, i) => {
    const p = stroke[Math.round(i * (stroke.length - 1) / Math.max(1, count - 1))]
    return { x: Math.round(p.x), y: Math.round(p.y) }
  })
}

export function SpecialInk({ strokes, label = '原始笔迹' }: { strokes: Ink; label?: string }) {
  return <svg role="img" aria-label={label} className="block h-full w-full" viewBox="0 0 1000 1000">
    <g fill="none" stroke="currentColor" strokeWidth="16" strokeLinecap="round" strokeLinejoin="round">
      {strokes.map((stroke, i) => stroke.length === 1
        ? <circle key={i} cx={stroke[0].x} cy={stroke[0].y} r="8" fill="currentColor" />
        : <polyline key={i} points={stroke.map(p => `${p.x},${p.y}`).join(' ')} />)}
    </g>
  </svg>
}

function GuidedPad({ char, cell, outline, demo, onStroke, onComplete, onUnavailable }: {
  char: string; cell: SpecialCell; outline: boolean; demo: boolean
  onStroke: (index: number, stroke: Ink[number], mistakes: number) => void
  onComplete: (mistakes: number) => void; onUnavailable: () => void
}) {
  const host = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState(0)
  const baseMistakes = useRef(cell.mistakes ?? 0)
  useEffect(() => {
    const element = host.current
    if (!element) return
    const resize = () => setSize(Math.floor(element.getBoundingClientRect().width))
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  return <div ref={host} className="aspect-square w-full">
    {size > 0 && <CharWriter char={char} mode={demo ? 'animate' : 'quiz'} size={size} edgeToEdge
      showOutline={outline} startStroke={cell.strokes.length}
      onQuizStroke={(i, points, mistakes) => onStroke(i, points, baseMistakes.current + mistakes)}
      onQuizComplete={({ totalMistakes }) => onComplete(baseMistakes.current + totalMistakes)}
      onLoadError={onUnavailable} />}
  </div>
}

type BoardProps = {
  question: SpecialQuestion
  onSubmit: (cells: SpecialCell[]) => Promise<void>
  disabled?: boolean
  onDirtyChange?: (dirty: boolean) => void
}

export default function PracticeBoard(props: BoardProps) {
  return <QuestionBoard key={props.question.key} {...props} />
}

function QuestionBoard({ question, onSubmit, disabled, onDirtyChange }: BoardProps) {
  const chars = [...question.answer]
  const [cells, setCells] = useState(() => chars.map(emptyCell))
  const currentCells = useRef(cells)
  const finished = useRef(chars.map(() => false))
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(true)
  const [drawing, setDrawing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [outline, setOutline] = useState(true)
  const [demo, setDemo] = useState(false)
  const [freeFallback, setFreeFallback] = useState(false)
  const version = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const summaryAction = useRef<HTMLButtonElement>(null)
  const slotButtons = useRef<(HTMLButtonElement | null)[]>([])
  const promptScroller = useRef<HTMLDivElement>(null)
  const notifyDirty = useRef(onDirtyChange)
  notifyDirty.current = onDirtyChange
  const locked = !!disabled || submitting
  const isPinyin = question.kind === 'pinyin'
  const guided = question.kind === 'character' && !freeFallback
  const cell = cells[active]
  const targetChar = chars[active]
  const cancel = useCallback(() => {
    version.current++
    clearTimeout(timer.current)
  }, [])
  useEffect(() => cancel, [cancel])
  useEffect(() => { if (locked) cancel() }, [locked, cancel])
  useEffect(() => {
    if (!open) return
    const slot = slotButtons.current[active]
    const viewport = promptScroller.current
    if (!slot || !viewport) return
    slot.focus({ preventScroll: true })
    const field = slot.getBoundingClientRect(), region = viewport.getBoundingClientRect()
    if (field.top < region.top) viewport.scrollTop += field.top - region.top
    else if (field.bottom > region.bottom) viewport.scrollTop += field.bottom - region.bottom
  }, [active, open])
  useEffect(() => {
    if (open && !guided) void expectedStrokeCount(targetChar)
  }, [open, guided, targetChar])

  function store(index: number, value: SpecialCell) {
    const next = [...currentCells.current]
    next[index] = value
    currentCells.current = next
    setCells(next)
    notifyDirty.current?.(next.some(item => item.strokes.length > 0 || item.guided))
  }

  function select(index: number) {
    cancel()
    setNotice('')
    setDrawing(false)
    setDemo(false)
    setActive(index)
    setOpen(true)
  }

  function finish(index: number, value: SpecialCell) {
    cancel()
    store(index, value)
    finished.current[index] = true
    for (let offset = 1; offset < chars.length; offset++) {
      const next = (index + offset) % chars.length
      if (!finished.current[next]) { select(next); return }
    }
    setNotice('')
    setOpen(false)
  }

  async function read(index: number, ink: Ink, ticket: number) {
    const [recognized, expectedCount] = await Promise.all([
      recognizeInk(ink), expectedStrokeCount(chars[index]),
    ])
    if (ticket !== version.current) return
    // The target's length only prevents jumping on a partial glyph. The recognizer never sees the answer.
    if (!recognized || (expectedCount && ink.length < expectedCount)) {
      setNotice(isPinyin ? '写完后点「写好了」进入下一题。' : '可以继续写，写好后也可以点「下一格」。')
      return
    }
    const value = { strokes: ink, recognized }
    if (isPinyin) store(index, value)
    else finish(index, value)
  }

  function changeInk(strokes: readonly HandwritingStroke[]) {
    cancel()
    setNotice('')
    const prior = currentCells.current[active]
    const ink = strokes.map(stroke => compactStroke(stroke, 192))
    store(active, { strokes: ink, recognized: null })
    finished.current[active] = false
    if (strokes.length <= prior.strokes.length) return
    const ticket = version.current
    // Give a child extra thinking time after the first strokes of a more complex character.
    timer.current = setTimeout(() => { void read(active, ink, ticket) }, ink.length <= 2 ? 2200 : 1350)
  }

  function manualNext() {
    const value = currentCells.current[active]
    if (value.strokes.length) finish(active, value)
  }

  const onUnavailable = useCallback(() => {
    cancel()
    setDemo(false)
    setFreeFallback(true)
    setNotice('笔顺数据暂不可用，可以在田字格中自由书写。')
  }, [cancel])

  async function submit() {
    if (locked || submitLock.current) return
    cancel()
    submitLock.current = true
    setSubmitting(true)
    setError('')
    try {
      const snapshot = currentCells.current
      const strokeCount = snapshot.reduce((total, item) => total + item.strokes.length, 0)
      const limit = Math.max(2, Math.floor(32000 / Math.max(1, strokeCount)))
      const answers = await Promise.all(snapshot.map(async item => ({
        ...item,
        recognized: item.recognized ?? (item.strokes.length && !guided ? await recognizeInk(item.strokes) : null),
        strokes: item.strokes.map(stroke => compactStroke(stroke, limit)),
      })))
      await onSubmit(answers)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '提交失败，请再试一次。')
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  function prompt(editing: boolean) {
    // 拼音逐字对齐：音节数与字数一致时每个字格上方标各自拼音，否则整词拼音放在首格上方
    const syllables = question.hint?.split(/\s+/).filter(Boolean)
    const perSlot = !!syllables && syllables.length === cells.length
    const slotPinyin = (i: number) =>
      perSlot ? syllables![i] : i === 0 ? question.hint : undefined
    return <div className="space-y-2">
      <p className="text-text-muted flex items-center gap-1 text-xs font-bold">
        <BookOpen size={12} aria-hidden="true" />
        {question.title}
      </p>
      <div ref={editing ? promptScroller : undefined}
        className={`whitespace-pre-line pt-6 pb-1.5 text-2xl leading-loose font-bold ${editing ? 'max-h-48 overflow-y-auto md:max-h-96' : ''}`}
        aria-label="题目与作答字格">
        {question.before}
        {cells.map((item, i) => {
          const filled = item.strokes.length > 0 || !!item.guided
          const isActive = editing && active === i
          return (
            <span key={i} className="relative mx-0.5 inline-flex align-middle">
              {slotPinyin(i) && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-sm leading-none font-bold whitespace-nowrap select-none ${isActive ? 'text-orange-700' : 'text-text-secondary'}`}
                >
                  {slotPinyin(i)}
                </span>
              )}
              <Button type="button"
                ref={element => { if (editing) slotButtons.current[i] = element }}
                disabled={locked || drawing} aria-pressed={isActive}
                aria-label={`第 ${i + 1} 个字，${filled ? '已写，可修改' : '未写'}`}
                variant="outline" color="gray"
                className={`!mx-0 !inline-flex !size-11 !rounded-lg !border-2 !p-0 align-middle !shadow-none focus:!shadow-none ${
                  filled
                    ? '!border-solid !border-orange-300 !bg-white'
                    : isActive
                      ? '!border-dashed !border-orange-400 !bg-orange-50'
                      : '!border-dashed !border-kid-line !bg-white'
                }`}
                onClick={() => select(i)}>
                {item.strokes.length ? <SpecialInk strokes={item.strokes} /> : item.guided ? item.recognized : null}
              </Button>
            </span>
          )
        })}
        {question.after}
      </div>
    </div>
  }

  return <>
    <StickerCard size="md" className="space-y-4">
      {prompt(false)}
      <Button ref={summaryAction} type="button" disabled={locked} onClick={() => select(active)} variant="soft" color="orange">打开写字板</Button>
      <Button type="button" className="ml-2" color="orange" disabled={locked || (isPinyin && !cell.strokes.length)} onClick={() => void submit()}>{submitting ? '提交中…' : isPinyin ? '写好了' : '提交本题'}</Button>
      {error && <p role="alert">{error}</p>}
    </StickerCard>
    <AppDialog title="写字板" size="preview" chrome="none" mobileFullscreen open={open}
      returnFocusRef={summaryAction} closeDisabled={drawing || locked} onOpenChange={value => {
        if (drawing || locked) return
        cancel()
        setOpen(value)
      }}>
      <div className="flex items-center justify-between gap-2 p-4 pb-0">
        <p className="text-base font-extrabold text-text-primary">写字板</p>
        <IconButton
          type="button"
          variant="soft"
          color="gray"
          aria-label="收起写字板"
          disabled={drawing || locked}
          onClick={() => { cancel(); setOpen(false) }}
        >
          <X size={18} aria-hidden="true" />
        </IconButton>
      </div>
      <div className="grid items-start gap-4 p-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,30rem)]">
        <div className="space-y-3">
          <StickerCard variant="soft" tone="peach" size="sm" radius="md">
            {prompt(true)}
          </StickerCard>
          <Badge aria-live="polite" variant="soft" color="orange" radius="full">
            第 {active + 1} 个字，共 {chars.length} 个字
          </Badge>
        </div>
        <div className="mx-auto w-full max-w-[480px] space-y-2">
          {guided ? <>
            <div className="flex flex-wrap gap-2">
              <Button variant={demo ? 'solid' : 'soft'} color="orange" onClick={() => setDemo(true)}>看笔顺</Button>
              <Button variant={!demo && outline ? 'solid' : 'soft'} color="orange" onClick={() => { setDemo(false); setOutline(true) }}>跟着写</Button>
              <Button variant={!demo && !outline ? 'solid' : 'soft'} color="orange" onClick={() => { setDemo(false); setOutline(false) }}>独立写</Button>
            </div>
            {cell.guided && !demo
              ? <div className="aspect-square"><SpecialInk strokes={cell.strokes} /></div>
              : <GuidedPad key={`${active}-${outline}-${demo}`} char={chars[active]} cell={cell} outline={outline} demo={demo}
                  onUnavailable={onUnavailable}
                  onStroke={(index, points, mistakes) => {
                    const ink = currentCells.current[active].strokes.slice(0, index)
                    ink.push(compactStroke(points, 192))
                    store(active, { strokes: ink, recognized: null, mistakes })
                  }}
                  onComplete={mistakes => finish(active, { ...currentCells.current[active], guided: true, recognized: chars[active], mistakes })} />}
            {cell.guided && <Button variant="soft" onClick={() => {
              finished.current[active] = false
              store(active, emptyCell())
              setDemo(false)
            }}>重新写这个字</Button>}
          </> : <InlineHandwritingPad key={active} label={`第 ${active + 1} 个字`} fullWidth crossGuides
            readOnly={locked} canvasSize={canvasSize} maxStrokes={64} strokes={cell.strokes} onChange={changeInk}
            onDrawingChange={value => {
              setDrawing(value)
              if (value) { cancel(); setNotice(''); notifyDirty.current?.(true) }
            }} />}
          {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
          {error && <p role="alert">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            {!guided && <Button loading={submitting} color="orange" disabled={locked || drawing || !cell.strokes.length} onClick={isPinyin ? () => void submit() : manualNext}>
              {cells.length === 1 || finished.current.filter(Boolean).length >= cells.length - 1 ? '写好了' : '下一格'}
            </Button>}
          </div>
        </div>
      </div>
    </AppDialog>
  </>
}
