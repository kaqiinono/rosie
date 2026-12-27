'use client'

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, InlineHandwritingPad, LearningIcon, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import CharWriter, { WritingModePicker } from '../components/chars/CharWriter'
import type { WritingAid } from '../types/chineseCharData'
import type { PoemEntry } from '../utils/g1b/types'
import { useWritingOptions } from '../writing-options'
import AnswerReview from './AnswerReview'
import Dictation from './Dictation'
import type { SpecialQuestion } from './bank'
import { readInk } from './inkReader'
import { decideInk } from './inkPolicy'
import { matchesInkStrokeCount } from './recognizeInk'
import { isG2aDictation, isOptionalWriting, practiceOutcome, type SpecialAttempt, type SpecialCell } from './types'
import type { LessonProgress, WritingState } from './writingDraft'
import { writingSession, type DraftStatus, type DraftTarget } from './writingSession'

type Ink = SpecialCell['strokes']
const canvasSize = { width: 1000, height: 1000 }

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

function SaveProgress({ status, disabled, large, onSave }: {
  status: DraftStatus; disabled: boolean; large?: boolean; onSave: () => Promise<void>
}) {
  const saved = status === 'synced'
  return (
    <Button type="button" color={saved ? 'green' : 'orange'} variant="soft" radius="full"
      size={large ? '4' : '3'} className="min-h-11 shrink-0"
      title={saved ? '已保存进度，下次可从本题继续' : '暂存当前进度，下次从本题继续'}
      disabled={disabled || saved || status === 'saving' || status === 'conflict'}
      onClick={() => void onSave()}>
      {saved && <Check size={18} aria-hidden="true" />}
      <span aria-live="polite">{saved ? '已暂存' : status === 'saving' ? '暂存中…' : '暂存'}</span>
    </Button>
  )
}

function DraftWarning({ status }: { status: DraftStatus }) {
  const warning = status === 'closed' ? '这道题已提交或已关闭，请返回计划重新进入。'
    : status === 'conflict' ? '另一处更新了本题，当前笔迹未同步。请确认后再提交。'
    : status === 'failed' ? '云端暂存失败，进度已保存在本机。请再点一次「暂存」。'
    : status === 'unsaved' ? '本机保存失败。请点「暂存」保存到云端后再退出。' : ''
  return warning && <p role="alert" className="col-span-full text-center text-sm text-rose-700">{warning}</p>
}

export function ChoiceProgress({ question, target, disabled }: {
  question: SpecialQuestion; target: DraftTarget; disabled: boolean
}) {
  const [session] = useState(() => writingSession(question, target))
  const [status, setStatus] = useState<DraftStatus>(session.initialStatus)
  useEffect(() => session.attach(setStatus), [session])
  return <div className="flex flex-col items-center gap-2">
    <DraftWarning status={status} />
    <SaveProgress status={status} disabled={disabled || status === 'closed'} onSave={session.saveToCloud} />
  </div>
}

type BoardProps = {
  question: SpecialQuestion
  target?: DraftTarget
  onDraftStatus?: (status: DraftStatus) => void
  poem?: PoemEntry
  onSubmit: (prepareCells: () => Promise<SpecialCell[]>) => Promise<void>
  disabled?: boolean
  onDirtyChange?: (dirty: boolean) => void
  /** Graded attempt from the server. Once it arrives it replaces the local in-place
   *  review so the child keeps flowing into the next question on one page. */
  graded?: Pick<SpecialAttempt, 'cells'>
  onCompare?: () => void
  reviewFooter?: ReactNode
}

export default function PracticeBoard(props: BoardProps) {
  // No key remount across questions: the board stays mounted for the whole practice
  // session; QuestionBoard resets in place so nothing flashes between questions.
  return <QuestionBoard {...props} />
}

function QuestionBoard({ question, target, onDraftStatus, poem, onSubmit, disabled, onDirtyChange, graded, onCompare, reviewFooter }: BoardProps) {
  const chars = [...question.answer]
  const targetId = target?.id
  const owner = target?.owner
  const options = useWritingOptions()
  const g2a = isG2aDictation(question)
  const autoSkip = g2a && options.autoSkip
  const [session, setSession] = useState(() => writingSession(question, target, autoSkip))
  const [writing, setWriting] = useState(session.current)
  const { cells, trace: traceCell, mode, lessons } = writing
  const [status, setStatus] = useState<DraftStatus>(session.initialStatus)
  const [drawing, setDrawing] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const submitLock = useRef(false)
  const editedCells = useRef<SpecialCell[] | undefined>(undefined)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const review = submitting || !!graded
  const [seen, setSeen] = useState({ question, targetId, owner, autoSkip })
  const resetNew = seen.autoSkip !== autoSkip && session.untouched && !drawing && !review
  if (seen.question !== question || seen.targetId !== targetId || seen.owner !== owner || resetNew) {
    const next = writingSession(question, target, autoSkip)
    setSeen({ question, targetId, owner, autoSkip })
    setSession(next)
    setWriting(next.current)
    setStatus(next.initialStatus)
    setDrawing(false)
    setNotice('')
    setError('')
    setSubmitting(false)
    submitLock.current = false
  }

  useEffect(() => {
    if (!targetId) return
    if (graded) session.finish()
    else return session.attach(setStatus)
  }, [session, targetId, graded])
  useEffect(() => {
    if (!graded) onDraftStatus?.(status)
  }, [graded, onDraftStatus, status])

  const update = useCallback((patch: Partial<WritingState>) => {
    setWriting(session.update(patch))
    onDirtyChange?.(true)
  }, [session, onDirtyChange])

  const locked = !!disabled || review || status === 'closed'
  const dictation = question.kind === 'word' || question.kind === 'extension' ||
    question.kind === 'poem' || question.kind === 'accumulation'
  const character = question.kind === 'character'
  const guided = character && mode !== 'independent'
  const cell = guided ? { ...traceCell, writingAids: cells[0].writingAids } : cells[0]
  useEffect(() => {
    if (guided || review || drawing) return
    const timer = setTimeout(() => {
      cells.forEach((item, index) => {
        if (item.strokes.length && !practiceOutcome(question, index, item.writingAids)) readInk(item.strokes)
      })
    }, 450)
    return () => clearTimeout(timer)
  }, [cells, guided, drawing, review, question])

  function store(index: number, value: SpecialCell) {
    const next = [...session.current.cells]
    // Keep assistance for this attempt even when the child clears the ink or rewrites.
    next[index] = { ...value, writingAids: value.writingAids ?? next[index].writingAids }
    update({ cells: next })
  }

  function changeLesson(index: number, progress: LessonProgress) {
    const next = [...session.current.lessons]
    next[index] = { ...progress, strokes: progress.strokes.map(stroke => compactStroke(stroke, 192)) }
    update({ lessons: next })
  }

  function recordAid(index: number, aid: WritingAid) {
    const item = session.current.cells[index]
    if (item.writingAids && !item.writingAids.includes(aid)) {
      store(index, { ...item, writingAids: [...item.writingAids, aid] })
    }
  }

  function changeInk(index: number, strokes: readonly HandwritingStroke[]) {
    const added = strokes.length > session.current.cells[index].strokes.length
    const ink = strokes.map(stroke => compactStroke(stroke, 192))
    store(index, { strokes: ink, recognized: null })
    editedCells.current = added ? session.current.cells : undefined
  }

  function changeSkip(index: number, skipped: boolean) {
    const item = session.current.cells[index]
    if (locked || !isOptionalWriting(question, index) || item.strokes.length) return
    if (!skipped && g2a && !options.allowChallenge) return
    store(index, { ...item, skipped })
    editedCells.current = skipped && session.current.cells.some(c => c.strokes.length)
      ? session.current.cells : undefined
  }

  function drawingChanged(value: boolean) {
    setDrawing(value)
    if (value) onDirtyChange?.(true)
  }

  const onUnavailable = useCallback(() => {
    update({ mode: 'independent' })
    setNotice('笔顺数据暂不可用，可以在田字格中自由书写。')
  }, [update])

  const ready = guided ? !!cell.guided : cells.every((item, index) =>
    item.strokes.length > 0 || (item.skipped && isOptionalWriting(question, index)))

  const submit = useCallback(async () => {
    if (locked || drawing || !ready || submitLock.current) return
    editedCells.current = undefined
    submitLock.current = true
    setSubmitting(true)
    setError('')
    try {
      const snapshot = guided ? [cell] : session.current.cells
      const strokeCount = snapshot.reduce((total, item) => total + item.strokes.length, 0)
      const limit = Math.max(2, Math.floor(32000 / Math.max(1, strokeCount)))
      const batch = crypto.randomUUID()
      await onSubmit(async () => snapshot.map((item, index) => {
        const strokes = limit >= 192 ? item.strokes : item.strokes.map(stroke => compactStroke(stroke, limit))
        if (guided || item.skipped || practiceOutcome(question, index, item.writingAids)) return { ...item, strokes }
        // No model wait on the save path. Only evidence for this exact final ink is reused.
        return { ...item, strokes, evidence: { batch, local: readInk(strokes).result } }
      }))
    } catch (cause) {
      // Submission failed: fall back to the writing state with the ink intact so the
      // child can try again without losing anything.
      setError(cause instanceof Error ? cause.message : '提交失败，请再试一次。')
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }, [locked, drawing, ready, guided, cell, session, onSubmit, question])

  // 只提交刚写完且本机可独立判定的原稿。恢复草稿、看范字和待补认时保留手动提交。
  useEffect(() => {
    if (locked || drawing || guided || !ready || status === 'conflict' || editedCells.current !== cells) return
    let cancelled = false
    const timer = window.setTimeout(async () => {
      const expected = Array.from(question.answer)
      const decisions = await Promise.all(cells.map(async (item, i) => {
        if (item.skipped) return true
        if (practiceOutcome(question, i, item.writingAids)) return false
        const local = await readInk(item.strokes).done
        if (cancelled || !local) return false
        const decision = decideInk(expected[i], item.strokes, { batch: '', local })
        return decision.outcome === 'correct' && matchesInkStrokeCount(expected[i], item.strokes.length)
      }))
      if (!cancelled && editedCells.current === cells && session.current.cells === cells && decisions.every(Boolean)) {
        void submit()
      }
    }, 750)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [cells, drawing, guided, locked, question, ready, session, status, submit])

  if (review) {
    return <AnswerReview key={question.key} question={question} cells={graded?.cells ?? (guided ? [cell] : cells)}
      onCompare={onCompare} footer={reviewFooter} inlinePoem={!!poem} />
  }

  const submitButton = (
    <Button type="button" color="orange" radius="full" size="4" loading={submitting}
      disabled={locked || drawing || !ready} onClick={() => void submit()}>
      <Check size={guided ? 20 : 24} aria-hidden="true" />{cells.every(item => item.skipped) ? '看答案' : '写好了'}
    </Button>
  )

  const saveButton = target && <SaveProgress status={status} large={dictation}
    disabled={locked || drawing} onSave={session.saveToCloud} />
  const draftNotice = <DraftWarning status={status} />

  if (dictation) {
    return <div className="flex w-full flex-col items-center gap-3">
      {draftNotice}
      <Dictation key={targetId ?? question.key} lessons={lessons} onLessonChange={changeLesson} question={question} poem={poem} cells={cells} locked={locked}
        options={g2a ? { ...options, preview: !!poem && !targetId } : undefined}
        onInk={changeInk} onSkipChange={changeSkip} onDrawingChange={drawingChanged} onAidShown={recordAid} />
      {error && <p role="alert">{error}</p>}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {saveButton}
        {submitButton}
      </div>
    </div>
  }

  const shortPrompt = question.before.length + question.after.length <= 4
  return (
    <div className="mx-auto grid w-full max-w-xl grid-cols-1 items-center gap-3 md:max-w-4xl md:grid-cols-2 md:gap-x-8">
      {draftNotice}
      <StickerCard tone="peach" size="sm" radius="lg" elevation="flat" className="min-w-0 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-text-secondary flex min-w-0 flex-1 items-center justify-center gap-1.5 text-center text-sm font-bold">
            <LearningIcon name="focus" size={18} />
            {question.title}
          </p>
          {saveButton}
        </div>
        <div className={`text-center font-black whitespace-pre-line ${shortPrompt ? 'text-[2.5rem] leading-snug' : 'text-2xl leading-loose'}`}>
          {question.before}
          <ruby className="mx-1">
            <span className="inline-flex size-14 items-center justify-center rounded-xl border-2 border-dashed border-orange-400 bg-white align-middle">
              {cell.strokes.length ? <SpecialInk strokes={cell.strokes} /> : cell.guided ? cell.recognized : null}
            </span>
            {question.hint && <rt className="text-center text-lg leading-tight whitespace-nowrap text-orange-700">{question.hint}</rt>}
          </ruby>
          {question.after}
        </div>
      </StickerCard>
      <div className={character ? 'cn-special-writing mx-auto w-full max-w-[340px] space-y-2' : 'mx-auto w-full max-w-[420px]'}>
        {character && <WritingModePicker current={mode} disabled={locked || drawing}
          onChange={next => { setNotice(''); update({ mode: next }) }} />}
        {guided
          ? <CharWriter key={(targetId ?? question.key) + mode} char={chars[0]} mode={mode === 'animate' ? 'animate' : 'quiz'} edgeToEdge
            completionAction={submitButton}
            initialProgress={{ strokes: cell.strokes, mistakes: cell.mistakes ?? 0, complete: !!cell.guided }}
            onLoadError={onUnavailable} onAidShown={aid => recordAid(0, aid)}
            onProgress={({ strokes, complete, mistakes }) => {
              update({ trace: {
                strokes: strokes.map(stroke => compactStroke(stroke, 192)),
                recognized: complete ? chars[0] : null, guided: complete, mistakes,
              } })
            }} />
          : <InlineHandwritingPad key={targetId ?? question.key} label="第 1 个字" fullWidth crossGuides trailingAction={submitButton}
            readOnly={locked} canvasSize={canvasSize} maxStrokes={64} strokes={cell.strokes}
            onChange={strokes => changeInk(0, strokes)} onDrawingChange={drawingChanged} />}
      </div>
      {notice && <p role="status" className="col-span-full text-center text-sm text-text-secondary">{notice}</p>}
      {error && <p role="alert" className="col-span-full text-center">{error}</p>}
    </div>
  )
}
