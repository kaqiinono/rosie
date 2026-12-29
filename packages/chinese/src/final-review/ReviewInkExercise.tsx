'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '@rosie/core'
import { InlineHandwritingPad, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { inkImage } from '@rosie/ui/handwriting-ocr'
import { Badge, Button } from '@rosie/ui/themes'
import { OptionalWritingHint, useWritingOptions } from '../writing-options'
import { sendReviewInk } from '../special/client'
import { decideInk } from '../special/inkPolicy'
import { compactStroke, readInk } from '../special/inkReader'
import { InkStatus, RewriteCharacter, useInkFeedback } from '../special/InkFeedback'
import type { SpecialCell } from '../special/types'
import { writingOrigin } from './dailyScope'
import type { ReviewInk } from './useReviewDraft'
import type { ReviewItem } from './types'
import type { Result } from './useReviewProgress'

function OptionalBox({ char, pinyin, reading, disabled }: {
  char: string; pinyin: string; reading: boolean; disabled: boolean
}) {
  const { autoSkip, allowChallenge, showMarks } = useWritingOptions()
  const [shown, setShown] = useState(false)
  const visible = reading || autoSkip || shown
  return <StickerCard tone="paper" elevation="flat" className="flex h-full flex-col items-center justify-center gap-3 px-1!">
    {showMarks && <Badge color="violet">{reading ? '认读' : visible ? '已给出' : '选写'}</Badge>}
    {visible && <strong className="text-5xl">{char}</strong>}
    {visible && showMarks && <p className="text-center text-sm text-text-secondary">{writingOrigin(char)}</p>}
    <div className="flex flex-wrap justify-center gap-2">
      <OptionalWritingHint char={char} pinyin={pinyin} disabled={disabled} onReveal={() => setShown(true)} />
      {allowChallenge && <OptionalWritingHint char={char} pinyin={pinyin} disabled={disabled} challengeOnly />}
      {!visible && <Button color="gray" variant="soft" disabled={disabled} onClick={() => setShown(true)}>看这个字</Button>}
    </div>
  </StickerCard>
}

type Ink = SpecialCell['strokes']
type Decision = ReturnType<typeof decideInk>
const emptyInk: ReviewInk = {}

async function supplement(owner: string, strokes: Ink[], signal: AbortSignal): Promise<(string | null)[]> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner || signal.aborted) return []
  const response = await fetch('/api/ai/workbook', {
    method: 'POST', cache: 'no-store', signal: AbortSignal.any([signal, AbortSignal.timeout(27_000)]),
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action: 'read', types: strokes.map(() => 'hanzi'),
      image: inkImage(strokes.map(lines => ({ strokes: lines }))) }),
  })
  if (!response.ok) return []
  const { readings } = await response.json()
  return Array.isArray(readings) && readings.length === strokes.length ? readings : []
}

type Props = {
  item: ReviewItem
  owner?: string
  ink?: ReviewInk
  saving: boolean
  autoAdvance: boolean
  next: string
  onChange: (ink: ReviewInk) => void
  onMark: (result: Result, manual?: boolean) => void
  onWritingBusy?: (busy: boolean) => void
  onDrawing: (active: boolean) => void
}

export function ReviewInkExercise({ item, owner, ink = emptyInk, saving, autoAdvance, next,
  onChange, onMark, onWritingBusy, onDrawing }: Props) {
  const answer = item.dailySyllables ? item.title : item.answer
  const inputs = useMemo(() => Array.from(answer, (char, i) =>
    item.dailySyllables && item.outside?.includes(char) ? null :
      (ink[i] ?? [])), [answer, ink, item.dailySyllables, item.outside])
  const [drawing, setDrawing] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const [results, setResults] = useState<(Decision | null)[]>()
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  const request = useRef<AbortController | null>(null)
  const autoNext = useRef(false)
  const locked = saving || busy || !!results
  const feedback = useInkFeedback(inputs, answer, locked || drawing !== null)
  const filled = inputs.every(lines => !lines || lines.length > 0)
  const pending = results?.some(r => r?.outcome === 'pending')
  const wrong = results?.some(r => r?.outcome === 'incorrect')

  useEffect(() => () => { request.current?.abort() }, [])
  useEffect(() => {
    if (!busy) return
    onWritingBusy?.(true)
    return () => onWritingBusy?.(false)
  }, [busy, onWritingBusy])

  function change(i: number, lines: readonly HandwritingStroke[]) {
    const strokes = lines.map(line => compactStroke(line, 192))
    feedback.edited(lines.length > (ink[i]?.length ?? 0) ? strokes : undefined)
    setMessage('')
    setResults(undefined)
    onChange({ ...ink, [i]: strokes })
  }

  const check = useCallback(async () => {
    if (request.current || locked || !filled || drawing !== null) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    setMessage('')
    try {
      const readings = await Promise.all(inputs.map((lines, i) =>
        lines ? feedback.rows[i]?.local ?? readInk(lines).done : null))
      if (controller.signal.aborted) return
      const decide = (i: number, vision?: string | null) =>
        decideInk(answer[i], inputs[i]!, { batch: '', local: readings[i], vision })
      const grades = inputs.map((lines, i) => lines ? decide(i) : null)
      const indices = grades.flatMap((grade, i) => grade?.needsVision ? [i] : [])
      if (owner && indices.length && indices.length <= 12) {
        const votes = await supplement(owner, indices.map(i => inputs[i]!), controller.signal).catch(() => [])
        if (controller.signal.aborted) return
        indices.forEach((i, pos) => { grades[i] = decide(i, votes[pos] ?? null) })
      }
      autoNext.current = grades.every(grade => !grade || grade.outcome === 'correct')
      setResults(grades)
    } finally {
      request.current = null
      if (!controller.signal.aborted) setBusy(false)
    }
  }, [answer, drawing, feedback.rows, filled, inputs, locked, owner])

  useEffect(() => {
    if (feedback.ready) void check()
  }, [check, feedback.ready])

  useEffect(() => {
    if (!autoAdvance || !autoNext.current || !results || busy || saving) return
    const timer = window.setTimeout(() => {
      if (!autoNext.current) return
      autoNext.current = false
      onMark('correct')
    }, 500)
    return () => window.clearTimeout(timer)
  }, [autoAdvance, results, busy, saving, onMark])

  async function send() {
    if (!owner || busy || saving || !pending) return
    if (sent) return onMark('self', true)
    setBusy(true)
    setMessage('')
    try {
      const lines = inputs.filter((value): value is Ink => !!value)
      const limit = Math.min(192, Math.floor(32000 / lines.reduce((n, value) => n + value.length, 0)))
      const cells = inputs.flatMap((strokes, i) => {
        if (!strokes) return []
        const compact = strokes.some(line => line.length > limit)
        return [{
          recognized: null,
          strokes: compact ? strokes.map(line => compactStroke(line, limit)) : strokes,
          evidence: { batch: requestId, local: compact ? null : feedback.rows[i]?.local ?? readInk(strokes).result },
        }]
      })
      await sendReviewInk(owner, item.id, requestId, cells)
      setSent(true)
      onMark('self', true)
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : '送批失败，请再试一次。')
    } finally { setBusy(false) }
  }

  return <div className="space-y-3">
    <div className={inputs.length === 1 ? 'mx-auto max-w-64' : 'mx-auto grid max-w-xl grid-cols-2 gap-3'}>
      {inputs.map((lines, i) => {
        const grade = results?.[i]
        return <div key={i} className="flex min-w-0 flex-col gap-2 text-center">
          {item.dailySyllables && <span className="text-xl font-bold">{item.dailySyllables[i]}</span>}
          {!lines ? <OptionalBox char={answer[i]} pinyin={item.dailySyllables![i]} reading={locked} disabled={drawing !== null} />
            : <>
              <InlineHandwritingPad fullWidth crossGuides compactTools
                canvasSize={{ width: 1000, height: 1000 }} maxStrokes={64} label={`第${i + 1}个字`}
                readOnly={locked || (drawing !== null && drawing !== i)} strokes={lines}
                onDrawingChange={active => {
                  setDrawing(prev => active ? i : prev === i ? null : prev)
                  onDrawing(active)
                }} onChange={value => change(i, value)} />
              {grade ? <div className="flex flex-wrap items-center justify-center gap-2">
                {grade.outcome === 'correct' ? <Badge color="green">答对了 · {grade.recognized}</Badge>
                  : grade.outcome === 'incorrect' ? <>
                    <Badge color="red">写成了「{grade.recognized}」</Badge>
                    {!pending && <RewriteCharacter char={answer[i]} index={i} />}
                  </> : <Badge color="orange">还没认准</Badge>}
              </div> : <InkStatus feedback={feedback} index={i} hasInk={!!lines.length} onClear={() => change(i, [])} />}
            </>}
        </div>
      })}
    </div>
    {results && !pending && <StickerCard tone={wrong ? 'warning' : 'mint'} variant="soft" size="sm">
      <p role="status" className="font-bold">{wrong ? '再看一看，正确答案是「' + answer + '」' : '答对了！'}</p>
      {item.topic === 'writing' && <p>{item.study}</p>}
      <p>{item.tip}</p>
    </StickerCard>}
    <div className="flex flex-wrap items-center justify-center gap-2">
      {busy ? <span role="status">{pending ? '正在送批…' : '正在核对笔迹…'}</span>
        : pending ? <>
          {!sent && <Button variant="soft" disabled={saving} onClick={() => {
            setRequestId(crypto.randomUUID())
            feedback.edited(undefined)
            setResults(undefined)
            setMessage('')
          }}>返回修改</Button>}
          {owner && <Button disabled={saving} onClick={() => void send()}>{sent ? '已送批，继续' : '交家长核对'}</Button>}
        </> : results ? <Button disabled={saving} color={wrong ? 'orange' : 'teal'} onClick={() => {
          autoNext.current = false
          onMark(wrong ? 'wrong' : 'correct')
        }}>{wrong ? '留着再练 · ' + next : next}</Button>
          : filled && <Button color="orange" disabled={locked || drawing !== null} onClick={() => void check()}>写好了</Button>}
    </div>
    {!busy && !results && <p className="text-center text-sm text-text-secondary">
      停笔后自动识别。需要补认时只把相关字格发给智谱。
    </p>}
    {message && <p role="alert" className="text-red-800">{message}</p>}
  </div>
}
