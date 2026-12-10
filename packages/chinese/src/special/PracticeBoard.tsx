'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { BookOpen, InlineHandwritingPad, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import CharWriter from '../components/chars/CharWriter'
import type { WritingAid } from '../types/chineseCharData'
import type { SpecialQuestion } from './bank'
import { expectedStrokeCount, recognizeInk } from './recognizeInk'
import type { SpecialAttempt, SpecialCell } from './types'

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

function GuidedPad({ char, cell, outline, demo, onStroke, onComplete, onUnavailable, onAidShown }: {
  char: string; cell: SpecialCell; outline: boolean; demo: boolean
  onStroke: (index: number, stroke: Ink[number], mistakes: number) => void
  onComplete: (mistakes: number) => void; onUnavailable: () => void
  onAidShown: (aid: WritingAid) => void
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
      onLoadError={onUnavailable} onAidShown={onAidShown} />}
  </div>
}

type BoardProps = {
  question: SpecialQuestion
  onSubmit: (prepareCells: () => Promise<SpecialCell[]>) => Promise<void>
  disabled?: boolean
  onDirtyChange?: (dirty: boolean) => void
  /** Graded attempt from the server. Once it arrives it replaces the local in-place
   *  review so the child keeps flowing into the next question on one page. */
  graded?: SpecialAttempt
}

export default function PracticeBoard(props: BoardProps) {
  // No key remount across questions: the board stays mounted for the whole practice
  // session; QuestionBoard resets in place so nothing flashes between questions.
  return <QuestionBoard {...props} />
}

function QuestionBoard({ question, onSubmit, disabled, onDirtyChange, graded }: BoardProps) {
  const chars = [...question.answer]
  const [cells, setCells] = useState<SpecialCell[]>(() => chars.map(() =>
    question.kind === 'character' ? { ...emptyCell(), writingAids: [] } : emptyCell()))
  const currentCells = useRef(cells)
  const finished = useRef(chars.map(() => false))
  const [active, setActive] = useState(0)
  const [drawing, setDrawing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [outline, setOutline] = useState(false)
  const [demo, setDemo] = useState(false)
  const [freeFallback, setFreeFallback] = useState(false)
  // Handwriting recognition is unreliable on a device, so the child view never
  // judges right/wrong: the moment 写好了 is tapped we show the correct answer
  // locally (no server round-trip) and submit in the background.
  const review = submitting || !!graded
  const displayedCells = graded?.cells ?? cells
  const answerLine = useRef<HTMLParagraphElement>(null)
  const version = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const slotButtons = useRef<(HTMLButtonElement | null)[]>([])
  const promptScroller = useRef<HTMLDivElement>(null)
  const notifyDirty = useRef(onDirtyChange)
  notifyDirty.current = onDirtyChange
  useEffect(() => {
    if (submitting) answerLine.current?.scrollIntoView({ block: 'nearest' })
  }, [submitting])

  // Keep one persistent board across questions: instead of remounting or swapping
  // views, reset per-question state in place so the page never animates or jumps.
  const [seenQuestion, setSeenQuestion] = useState(question)
  if (seenQuestion !== question) {
    setSeenQuestion(question)
    const freshCells: SpecialCell[] = [...question.answer].map(() =>
      question.kind === 'character' ? { ...emptyCell(), writingAids: [] } : emptyCell())
    currentCells.current = freshCells
    setCells(freshCells)
    finished.current = [...question.answer].map(() => false)
    setActive(0)
    setDrawing(false)
    setDemo(false)
    setOutline(false)
    setFreeFallback(false)
    setNotice('')
    setError('')
    setSubmitting(false)
    submitLock.current = false
    version.current++
    clearTimeout(timer.current)
    notifyDirty.current?.(false)
  }

  // In review the writing surface is read-only.
  const busy = !!disabled || submitting
  const locked = busy || !!review
  const isPinyin = question.kind === 'pinyin'
  const guided = question.kind === 'character' && !freeFallback
  const cell = cells[active]
  const targetChar = chars[active]
  const lastBlank = finished.current.every((done, index) => done || index === active)
  const cancel = useCallback(() => {
    version.current++
    clearTimeout(timer.current)
  }, [])
  useEffect(() => cancel, [cancel])
  useEffect(() => { if (locked) cancel() }, [locked, cancel])
  useEffect(() => {
    const slot = slotButtons.current[active]
    const viewport = promptScroller.current
    if (!slot || !viewport) return
    slot.focus({ preventScroll: true })
    const field = slot.getBoundingClientRect(), region = viewport.getBoundingClientRect()
    if (field.top < region.top) viewport.scrollTop += field.top - region.top
    else if (field.bottom > region.bottom) viewport.scrollTop += field.bottom - region.bottom
  }, [active])
  useEffect(() => {
    if (!guided) void expectedStrokeCount(targetChar)
  }, [guided, targetChar])

  function store(index: number, value: SpecialCell) {
    const next = [...currentCells.current]
    // Keep assistance for this attempt even when the child clears the ink or rewrites.
    next[index] = { ...value, writingAids: value.writingAids ?? next[index].writingAids }
    currentCells.current = next
    setCells(next)
    notifyDirty.current?.(next.some(item => item.strokes.length > 0 || item.guided))
  }

  function recordAid(index: number, aid: WritingAid) {
    const item = currentCells.current[index]
    if (item.writingAids && !item.writingAids.includes(aid)) {
      store(index, { ...item, writingAids: [...item.writingAids, aid] })
    }
  }

  function select(index: number) {
    cancel()
    setNotice('')
    setDrawing(false)
    setDemo(false)
    setActive(index)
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
  }

  async function read(index: number, ink: Ink, ticket: number) {
    const [recognized, expectedCount] = await Promise.all([
      recognizeInk(ink), expectedStrokeCount(chars[index]),
    ])
    if (ticket !== version.current) return
    // The target's length only prevents jumping on a partial glyph. The recognizer never sees the answer.
    if (!recognized || (expectedCount && ink.length < expectedCount)) {
      setNotice(lastBlank ? '写完后点「写好了」核对答案。' : '可以继续写，写好后也可以点「下一格」。')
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
      await onSubmit(() => Promise.all(snapshot.map(async item => ({
        ...item,
        recognized: item.recognized ?? (item.strokes.length && !guided ? await recognizeInk(item.strokes) : null),
        strokes: item.strokes.map(stroke => compactStroke(stroke, limit)),
      }))))
    } catch (cause) {
      // Submission failed: fall back to the writing state with the ink intact so the
      // child can try again without losing anything.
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
        {displayedCells.map((item, i) => {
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
              {editing ? <Button type="button"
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
              </Button> : <span className="grid size-11 place-items-center rounded-lg border-2 border-orange-300 bg-white">
                {item.strokes.length ? <SpecialInk strokes={item.strokes} label={`第 ${i + 1} 格笔迹`} /> : item.recognized || '—'}
              </span>}
            </span>
          )
        })}
        {question.after}
      </div>
    </div>
  }

  // One page, no dialog, no view switch: a single centered column — question on top,
  // writing pad below — that flips into the in-place answer review after submitting.
  return <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3">
    <StickerCard variant="soft" tone="peach" size="sm" radius="md" className="w-full">
      {prompt(!review)}
      {review && <p ref={answerLine} role="status" className="mt-2 flex flex-wrap items-baseline gap-2">
        <span className="text-sm font-bold text-text-secondary">正确答案</span>
        <strong className="text-2xl break-all text-amber-900">{question.answer}</strong>
      </p>}
    </StickerCard>
    {!review && <Badge aria-live="polite" variant="soft" color="orange" radius="full">
          第 {active + 1} 个字，共 {chars.length} 个字
        </Badge>}
    {review ? (() => {
      const reviewCells = displayedCells
      // Single characters get a large pad-sized display; longer answers fall back
      // to a row of smaller boxes.
      const boxSize = reviewCells.length <= 1 ? 220 : reviewCells.length <= 4 ? 140 : 96
      return <div className="flex w-full flex-wrap justify-center gap-3">
        {reviewCells.map((gradedCell, index) => (
          <div key={index} className="flex flex-col items-center gap-1">
            <span className="text-xs">第 {index + 1} 格 · 你写的</span>
            {gradedCell.strokes.length > 0
              ? <span className="block rounded-xl border-2 border-kid-line bg-white p-2" style={{ width: boxSize, height: boxSize }}><SpecialInk strokes={gradedCell.strokes} label="原笔迹" /></span>
              : <span className="grid place-items-center rounded-xl border-2 border-kid-line bg-white text-4xl font-bold" style={{ width: boxSize, height: boxSize }}>{gradedCell.recognized || '—'}</span>}
          </div>
        ))}
      </div>
    })() : <>
      {guided && <div className="flex flex-wrap justify-center gap-2">
        <Button aria-pressed={demo} variant={demo ? 'solid' : 'soft'} color="orange" onClick={() => setDemo(true)}>看笔顺</Button>
        <Button aria-pressed={!demo && outline} variant={!demo && outline ? 'solid' : 'soft'} color="orange" onClick={() => { setDemo(false); setOutline(true) }}>跟着写</Button>
        <Button aria-pressed={!demo && !outline} variant={!demo && !outline ? 'solid' : 'soft'} color="orange" onClick={() => { setDemo(false); setOutline(false) }}>独立写</Button>
      </div>}
      {guided
        ? <div className="mx-auto aspect-square w-full max-w-[340px]">
            {cell.guided && !demo
              ? <SpecialInk strokes={cell.strokes} />
              : <GuidedPad key={`${active}-${outline}-${demo}`} char={chars[active]} cell={cell} outline={outline} demo={demo}
                  onUnavailable={onUnavailable} onAidShown={aid => recordAid(active, aid)}
                  onStroke={(index, points, mistakes) => {
                    const ink = currentCells.current[active].strokes.slice(0, index)
                    ink.push(compactStroke(points, 192))
                    store(active, { strokes: ink, recognized: null, mistakes })
                  }}
                  onComplete={mistakes => finish(active, { ...currentCells.current[active], guided: true, recognized: chars[active], mistakes })} />}
          </div>
        : <div className="mx-auto w-full max-w-[420px]">
            <InlineHandwritingPad key={active} label={`第 ${active + 1} 个字`} fullWidth crossGuides
              readOnly={locked} canvasSize={canvasSize} maxStrokes={64} strokes={cell.strokes} onChange={changeInk}
              onDrawingChange={value => {
                setDrawing(value)
                if (value) { cancel(); setNotice(''); notifyDirty.current?.(true) }
              }} />
          </div>}
      {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap justify-center gap-2">
        {guided && cell.guided && <Button variant="soft" onClick={() => {
          finished.current[active] = false
          store(active, emptyCell())
          setDemo(false)
        }}>重新写这个字</Button>}
        {(!guided || cell.guided) && <Button loading={submitting} color="orange" disabled={locked || drawing || (!cell.strokes.length && !cell.guided)} onClick={lastBlank ? () => void submit() : manualNext}>
          {lastBlank ? '写好了' : '下一格'}
        </Button>}
      </div>
    </>}
  </div>
}
