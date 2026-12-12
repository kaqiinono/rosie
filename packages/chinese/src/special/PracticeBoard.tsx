'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, Check, InlineHandwritingPad, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import CharWriter from '../components/chars/CharWriter'
import type { WritingAid } from '../types/chineseCharData'
import Dictation from './Dictation'
import type { SpecialQuestion } from './bank'
import { preloadInkDictionary, recognizeInk } from './recognizeInk'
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

function ReviewGrid({ reference = false, children }: { reference?: boolean; children: ReactNode }) {
  return (
    <StickerCard tone={reference ? 'peach' : 'white'} size="none" elevation="flat" radius="md"
      className="relative aspect-square overflow-hidden">
      <svg aria-hidden="true" viewBox="0 0 1000 1000" className="pointer-events-none absolute inset-0 size-full">
        <path d="M0 500H1000 M500 0V1000" stroke="var(--cn-grid-line)" strokeWidth="4" strokeDasharray="14 10" />
      </svg>
      {children}
    </StickerCard>
  )
}

function ReferenceGlyph({ char, overlay = false }: { char: string; overlay?: boolean }) {
  return (
    <svg role={overlay ? undefined : 'img'} aria-label={overlay ? undefined : `范字 ${char}`}
      aria-hidden={overlay || undefined} viewBox="0 0 1000 1000"
      className={`pointer-events-none absolute inset-0 size-full ${overlay ? 'text-orange-300' : 'text-orange-900'}`}>
      <text x="500" y="500" textAnchor="middle" dominantBaseline="central" fill="currentColor"
        fontFamily="KaiTi, STKaiti, 'Kaiti SC', serif" fontSize="730">{char}</text>
    </svg>
  )
}

function AnswerReview({ question, cells, onCompare, footer }: {
  question: SpecialQuestion
  cells: readonly SpecialCell[]
  onCompare?: () => void
  footer?: ReactNode
}) {
  const [index, setIndex] = useState(0)
  const [overlay, setOverlay] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const chars = Array.from(question.answer)
  const char = chars[index]
  const cell = cells[index]
  const hasInk = !!cell?.strokes.length
  const showOverlay = overlay && hasInk

  useEffect(() => {
    heading.current?.focus({ preventScroll: true })
    container.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <div ref={container} className="mx-auto w-full max-w-xl scroll-mt-4">
      <StickerCard as="section" aria-label="答案对照" size="sm" radius="lg" elevation="sm"
        className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-text-secondary flex min-w-0 items-center gap-1.5 text-sm font-semibold">
            <BookOpen size={15} className="shrink-0" aria-hidden="true" />
            <span className="truncate">{question.title}</span>
          </p>
          {hasInk && <div className="shrink-0">
            <Button type="button" variant={showOverlay ? 'solid' : 'soft'} color="orange" size="3"
              aria-pressed={showOverlay} onClick={() => { setOverlay(value => !value); onCompare?.() }}>
              叠加对照
            </Button>
          </div>}
        </div>

        {chars.length > 1 && (
          <div role="group" aria-label="逐字对照" className="flex flex-wrap gap-1.5">
            {chars.map((answer, i) => (
              <Button key={i} type="button" size="3" color="orange" variant={i === index ? 'solid' : 'soft'}
                aria-label={`第 ${i + 1} 格，${answer}`} aria-pressed={i === index}
                onClick={() => { setIndex(i); onCompare?.() }}>
                {answer}
              </Button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
          <div className="min-w-0 space-y-1.5">
            <h2 ref={heading} tabIndex={-1} className="text-center text-sm font-black text-orange-800 sm:text-base">
              正确答案<span className="sr-only">，{question.answer}</span>
            </h2>
            <ReviewGrid reference><ReferenceGlyph char={char} /></ReviewGrid>
          </div>
          <div className="min-w-0 space-y-1.5">
            <p className="text-text-secondary text-center text-sm font-bold sm:text-base">你的笔迹</p>
            <ReviewGrid>
              {showOverlay && <ReferenceGlyph char={char} overlay />}
              <div className="absolute inset-0">
                {hasInk && cell ? <SpecialInk strokes={cell.strokes} label={`第 ${index + 1} 格原笔迹`} /> : (
                  <span className="text-text-secondary grid h-full place-items-center px-2 text-center text-sm">
                    {cell?.recognized ? `识别记录：${cell.recognized}` : '未书写'}
                  </span>
                )}
              </div>
            </ReviewGrid>
          </div>
        </div>

        {showOverlay && <p className="text-text-secondary text-center text-xs" role="status">浅橙是范字，深色是你的笔迹</p>}
        {(question.before || question.after || question.hint || question.idiom) && (
          <p className="text-text-secondary max-h-20 overflow-y-auto text-sm leading-relaxed whitespace-pre-line">
            {question.idiom && <span className="block">{question.idiom.pinyin} · {question.idiom.meaning}</span>}
            {question.hint && <span className="mr-2 font-semibold">{question.hint}</span>}
            {(question.before || question.after) && <>
              {question.before}<strong className="font-black text-orange-800">{question.answerText ?? question.answer}</strong>{question.after}
            </>}
          </p>
        )}
        {footer}
      </StickerCard>
    </div>
  )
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
  onCompare?: () => void
  reviewFooter?: ReactNode
}

export default function PracticeBoard(props: BoardProps) {
  // No key remount across questions: the board stays mounted for the whole practice
  // session; QuestionBoard resets in place so nothing flashes between questions.
  return <QuestionBoard {...props} />
}

function QuestionBoard({ question, onSubmit, disabled, onDirtyChange, graded, onCompare, reviewFooter }: BoardProps) {
  const chars = [...question.answer]
  const [cells, setCells] = useState<SpecialCell[]>(() => chars.map(() =>
    question.kind === 'character' ? { ...emptyCell(), writingAids: [] } : emptyCell()))
  const currentCells = useRef(cells)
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
  const notifyDirty = useRef(onDirtyChange)
  notifyDirty.current = onDirtyChange
  // Keep one persistent board across questions: instead of remounting or swapping
  // views, reset per-question state in place so the page never animates or jumps.
  const [seenQuestion, setSeenQuestion] = useState(question)
  if (seenQuestion !== question) {
    setSeenQuestion(question)
    const freshCells: SpecialCell[] = [...question.answer].map(() =>
      question.kind === 'character' ? { ...emptyCell(), writingAids: [] } : emptyCell())
    currentCells.current = freshCells
    setCells(freshCells)
    setDrawing(false)
    setDemo(false)
    setOutline(false)
    setFreeFallback(false)
    setNotice('')
    setError('')
    setSubmitting(false)
    submitLock.current = false
  }

  const locked = !!disabled || review
  const dictation = question.kind === 'word' || question.kind === 'poem' || question.kind === 'accumulation'
  const guided = question.kind === 'character' && !freeFallback
  const cell = cells[0]
  useEffect(() => {
    if (!guided && !review) preloadInkDictionary()
  }, [guided, review])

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

  function changeInk(index: number, strokes: readonly HandwritingStroke[]) {
    const ink = strokes.map(stroke => compactStroke(stroke, 192))
    store(index, { strokes: ink, recognized: null })
  }

  function drawingChanged(value: boolean) {
    setDrawing(value)
    if (value) notifyDirty.current?.(true)
  }

  const onUnavailable = useCallback(() => {
    setDemo(false)
    setFreeFallback(true)
    setNotice('笔顺数据暂不可用，可以在田字格中自由书写。')
  }, [])

  const ready = cells.every(item => item.guided || item.strokes.length > 0)

  async function submit() {
    if (locked || drawing || !ready || submitLock.current) return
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

  if (review) {
    return <AnswerReview key={question.key} question={question} cells={graded?.cells ?? cells}
      onCompare={onCompare} footer={reviewFooter} />
  }

  const submitButton = (
    <Button type="button" color="orange" radius="full" size={guided ? '2' : '4'} loading={submitting}
      disabled={locked || drawing || !ready} onClick={() => void submit()}>
      {!guided && <Check size={24} aria-hidden="true" />}写好了
    </Button>
  )

  if (dictation) {
    return <div className="flex w-full flex-col items-center gap-3">
      <Dictation key={question.key} question={question} cells={cells} locked={locked}
        onInk={changeInk} onDrawingChange={drawingChanged} />
      {error && <p role="alert">{error}</p>}
      {submitButton}
    </div>
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3">
      <StickerCard variant="soft" tone="peach" size="sm" radius="md" className="w-full space-y-2">
        <p className="text-text-muted flex items-center gap-1 text-xs font-bold">
          <BookOpen size={12} aria-hidden="true" />
          {question.title}
        </p>
        <div className="max-h-48 overflow-y-auto pt-6 pb-1.5 text-2xl leading-loose font-bold whitespace-pre-line md:max-h-96">
          {question.before}
          <span className="relative mx-0.5 inline-flex size-11 items-center justify-center rounded-lg border-2 border-dashed border-orange-400 bg-orange-50 align-middle">
            {question.hint && <span className="absolute bottom-full mb-1 text-sm leading-none whitespace-nowrap text-orange-700">{question.hint}</span>}
            {cell.strokes.length ? <SpecialInk strokes={cell.strokes} /> : cell.guided ? cell.recognized : null}
          </span>
          {question.after}
        </div>
      </StickerCard>
      <Badge variant="soft" color="orange" radius="full">第 1 个字，共 1 个字</Badge>
      {guided && <div className="flex flex-wrap justify-center gap-2">
        <Button aria-pressed={demo} variant={demo ? 'solid' : 'soft'} color="orange" onClick={() => setDemo(true)}>看笔顺</Button>
        <Button aria-pressed={!demo && outline} variant={!demo && outline ? 'solid' : 'soft'} color="orange" onClick={() => { setDemo(false); setOutline(true) }}>跟着写</Button>
        <Button aria-pressed={!demo && !outline} variant={!demo && !outline ? 'solid' : 'soft'} color="orange" onClick={() => { setDemo(false); setOutline(false) }}>独立写</Button>
      </div>}
      {guided
        ? <div className="mx-auto aspect-square w-full max-w-[340px]">
            {cell.guided && !demo
              ? <SpecialInk strokes={cell.strokes} />
              : <GuidedPad key={`${question.key}-${outline}-${demo}`} char={chars[0]} cell={cell} outline={outline} demo={demo}
                  onUnavailable={onUnavailable} onAidShown={aid => recordAid(0, aid)}
                  onStroke={(index, points, mistakes) => {
                    const ink = currentCells.current[0].strokes.slice(0, index)
                    ink.push(compactStroke(points, 192))
                    store(0, { strokes: ink, recognized: null, mistakes })
                  }}
                  onComplete={mistakes => store(0, { ...currentCells.current[0], guided: true, recognized: chars[0], mistakes })} />}
          </div>
        : <div className="mx-auto w-full max-w-[420px]">
            <InlineHandwritingPad key={question.key} label="第 1 个字" fullWidth crossGuides trailingAction={submitButton}
              readOnly={locked} canvasSize={canvasSize} maxStrokes={64} strokes={cell.strokes}
              onChange={strokes => changeInk(0, strokes)} onDrawingChange={drawingChanged} />
          </div>}
      {notice && <p role="status" className="text-sm text-text-secondary">{notice}</p>}
      {error && <p role="alert">{error}</p>}
      {guided && cell.guided && <div className="flex flex-wrap justify-center gap-2">
        <Button variant="soft" onClick={() => {
          store(0, emptyCell())
          setDemo(false)
        }}>重新写这个字</Button>
        {submitButton}
      </div>}
    </div>
  )
}
