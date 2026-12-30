'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AppDialog, HandwritingCandidates, HandwritingCell, InlineHandwritingPad } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { prepareInkReader, readInk, wordCandidates } from './inkReader'
import { decideInk, type LocalReading } from './inkPolicy'
import { matchesInkStrokeCount } from './recognizeInk'
import type { SpecialCell } from './types'

type Ink = SpecialCell['strokes']
type Reading = {
  ink: Ink
  local: LocalReading | null
  candidates: string[]
  text: string
  full: boolean
}

async function inspect(ink: Ink, expected: string): Promise<Reading> {
  const job = readInk(ink)
  const local = await job.done
  const candidates = [...new Set([local?.trace, ...job.candidates].filter((c): c is string => !!c))]
  const conflict = local?.trace && local.ocr && local.trace !== local.ocr
  const char = local && !local.ambiguous && !conflict
    ? local.trace || (local.score >= 0.95 ? local.ocr : null) : null
  const text = char && await matchesInkStrokeCount(char, ink.length) ? char : ''
  // A pause after 一 in 二 must never submit a wrong answer.
  const full = !!text && (text === expected || await matchesInkStrokeCount(expected, ink.length))
  return { ink, local, candidates, text, full }
}

// Null slots are given or assisted. Only fresh input can move focus or trigger submission.
export function useInkFeedback(inks: (Ink | null)[], answer: string, paused: boolean, confirmUncertain = false) {
  const [last, setLast] = useState<Ink>()
  const [editing, setEditing] = useState<Ink>()
  const [snapshot, setSnapshot] = useState<{ inks: typeof inks; rows: (Reading | null)[] }>()
  const [choices, setChoices] = useState<Record<number, { ink: Ink; char: string; candidates: string[] }>>({})
  useEffect(() => {
    if (paused || !inks.some(ink => ink?.length)) return
    prepareInkReader()
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      const rows = await Promise.all(inks.map((ink, i) => ink?.length ? inspect(ink, answer[i]) : null))
      if (controller.signal.aborted) return
      if (rows.some(row => row?.local && !row.text)) {
        const word = await wordCandidates(inks, controller.signal).catch(() => [])
        rows.forEach((row, i) => {
          if (row && word[i] && !row.candidates.includes(word[i])) row.candidates.unshift(word[i])
        })
      }
      if (!controller.signal.aborted) setSnapshot({ inks, rows })
    }, 750)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [inks, answer, paused])

  const rows = useMemo(() => inks.map((ink, i) => {
    const row = snapshot?.rows[i]
    if (!row || row.ink !== ink) return null
    const choice = choices[i]
    if (choice?.ink !== ink || !choice.char || !row.local) return row
    return { ...row, full: true, text: choice.char,
      local: { ...row.local, confirmed: choice.char, candidates: choice.candidates } }
  }), [inks, snapshot, choices])
  const index = last ? inks.indexOf(last) : -1
  const fresh = !paused && index >= 0 && snapshot?.inks === inks && (!editing || !inks.includes(editing))
  const eligible = rows.map((row, i) => {
    if (!row?.full) return false
    const decision = decideInk(answer[i], row.ink, { batch: '', local: row.local })
    return decision.outcome !== 'pending' || (decision.needsVision && !confirmUncertain)
  })
  const waiting = inks.some((ink, i) => !!ink?.length && !rows[i])
  const needsChoice = rows.map((row, i) => confirmUncertain && !!row &&
    (editing === row.ink || (!eligible[i] && choices[i]?.ink !== row.ink)))
  const deferred = rows.map((row, i) => !!row && choices[i]?.ink === row.ink && choices[i].char === '')
  const complete = inks.some(Boolean) && inks.every((ink, i) => !ink || eligible[i])
  let next = -1
  if (fresh && rows[index]?.full && !needsChoice[index]) {
    next = inks.findIndex((ink, i) => i > index && ink?.length === 0)
    if (next < 0) next = inks.findIndex(ink => ink?.length === 0)
  }
  function confirm(i: number, char: string) {
    const ink = inks[i]
    if (!ink || paused) return
    const candidates = rows[i]?.candidates.slice(0, 4) ?? []
    if (char && !candidates.includes(char)) return
    setEditing(undefined)
    setLast(ink)
    setChoices(previous => ({ ...previous, [i]: { ink, char, candidates } }))
  }
  function select(i: number, edit: boolean) {
    if (paused) return
    setLast(undefined)
    const ink = inks[i]
    setEditing(edit && ink?.length && editing !== ink ? ink : undefined)
  }
  return { rows, next, eligible, confirm, select, edited: setLast, ready: fresh && complete, paused,
    waiting, needsChoice, deferred }
}

export type InkFeedback = ReturnType<typeof useInkFeedback>

export function InkCell({ feedback, index, active, hasInk, given, assisted, onSelect }: {
  feedback: InkFeedback; index: number; active: boolean; hasInk: boolean
  given?: string; assisted?: boolean; onSelect?: () => void
}) {
  const row = feedback.rows[index]
  const value = given || (feedback.deferred[index] ? '' : row?.text)
  const reading = hasInk && !assisted && !row
  return <HandwritingCell active={active} value={value} hasInk={hasInk} reading={reading}
    uncertain={feedback.needsChoice[index] || feedback.deferred[index]} disabled={feedback.paused}
    label={`第${index + 1}格 ${value || (reading ? '识别中' : hasInk ? '已书写' : '空白')}`}
    onSelect={() => { feedback.select(index, true); onSelect?.() }} />
}

export function InkStatus({ feedback, index, hasInk, onClear }: {
  feedback: InkFeedback; index: number; hasInk: boolean; onClear: () => void
}) {
  const marker = useRef<HTMLDivElement>(null)
  const active = feedback.next === index
  useEffect(() => {
    if (!active) return
    marker.current?.focus({ preventScroll: true })
    marker.current?.parentElement?.scrollIntoView?.({ block: 'nearest' })
  }, [active])
  const row = feedback.rows[index]
  if (row && feedback.needsChoice[index]) return <HandwritingCandidates index={index}
    candidates={row.candidates} value={row.text} disabled={feedback.paused}
    onChoose={char => feedback.confirm(index, char)} onClear={onClear}>
    <Button type="button" variant="soft" disabled={feedback.paused}
      onClick={() => feedback.confirm(index, '')}>{row.candidates.length ? '都不是' : '保留笔迹'}</Button>
  </HandwritingCandidates>
  return <div ref={marker} tabIndex={-1} className="flex min-h-6 flex-wrap items-center justify-center gap-2 text-sm" role="status">
    {active && <Badge color="orange">接着写第 {index + 1} 格</Badge>}
    {hasInk && (!row ? <span>识别中…</span> : feedback.deferred[index]
      ? <><span>提交后再核对</span><Button type="button" variant="soft" disabled={feedback.paused} onClick={onClear}>重写</Button></>
      : row.text && !feedback.needsChoice[index]
      ? <>
        <Badge color={feedback.eligible[index] ? 'teal' : 'orange'} size="2">
          {row.local?.confirmed ? '已确认' : '识别为'}「{row.text}」
        </Badge>
        {!feedback.eligible[index] && <span>还需核对</span>}
      </>
      : <>
        <span>{row.candidates.length ? '你写的是哪个字？' : '还没认准'}</span>
        {row.candidates.slice(0, 4).map(char => <Button key={char} type="button" size="3" variant="soft"
          disabled={feedback.paused} onClick={() => feedback.confirm(index, char)}>{char}</Button>)}
        <Button type="button" color="gray" variant="soft" disabled={feedback.paused} onClick={onClear}>重写</Button>
      </>)}
  </div>
}

// Corrections after revealing a reference never replace the saved first answer.
export function RewriteCharacter({ char, index }: { char: string; index: number }) {
  const [ink, setInk] = useState<Ink>([])
  const [drawing, setDrawing] = useState(false)
  const inks = useMemo(() => [ink], [ink])
  const feedback = useInkFeedback(inks, char, drawing)
  const row = feedback.rows[0]
  const correct = row && decideInk(char, ink, { batch: '', local: row.local }).outcome === 'correct'
  return <AppDialog presentation="bottom-drawer" title={`重写第 ${index + 1} 格 · ${char}`}
    onOpenChange={open => { if (!open) setInk([]) }}
    trigger={<Button type="button" color="orange" variant="soft">重写</Button>}>
    <div className="mx-auto max-w-xs space-y-2 text-center">
      <p className="text-sm">这次只练习，不改变原成绩。</p>
      <InlineHandwritingPad label="重新练写" fullWidth crossGuides canvasSize={{ width: 1000, height: 1000 }}
        maxStrokes={64} readOnly={false} strokes={ink} onDrawingChange={setDrawing}
        onChange={strokes => setInk(strokes.map(line => [...line]))} />
      <InkStatus feedback={feedback} hasInk={!!ink.length} index={0} onClear={() => setInk([])} />
      {row?.text && <p role="status">{correct ? '写对了！' : `对照「${char}」再看一看。`}</p>}
    </div>
  </AppDialog>
}
