'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Button, SegmentedControl } from '@rosie/ui/themes'
import { readInk } from '../special/inkReader'
import { PaperSurface } from './PaperSurface'
import { paperText, punctuation, type PaperMark, type PenInk } from './compositionPaper'

type Props = {
  marks: PaperMark[]
  disabled: boolean
  locked: boolean
  onWriting: (writing: boolean) => void
  onChange: (marks: PaperMark[]) => void
}

type Snapshot = { marks: PaperMark[]; cursor: number }

// Only mount for a square the writer has left. Results never control the cursor.
function PendingMark({ ink, resolve }: { ink: PenInk; resolve: (ink: PenInk, mark: PaperMark) => void }) {
  const latest = useRef(resolve)
  useLayoutEffect(() => { latest.current = resolve })
  useEffect(() => {
    let live = true
    const job = readInk(ink)
    void job.done.then(result => {
      if (!live) return
      const { trace, ocr, score, ambiguous } = result ?? {}
      const choices = Array.from(new Set([ocr, trace, ...job.candidates].filter((c): c is string => !!c)))
      const char = ocr && (ocr === trace || (!ambiguous && (score ?? 0) >= .6))
        ? ocr : trace && !ocr ? trace : '□'
      latest.current(ink, { char, choices, ink })
    })
    return () => { live = false }
  }, [ink])
  return null
}

function replaceAt(marks: PaperMark[], index: number, mark: PaperMark) {
  const next = marks.slice()
  while (next.length < index) next.push({ char: '　' })
  next[index] = mark
  return next
}

export function HandwritingPaper({ marks, disabled, locked, onChange, onWriting }: Props) {
  const [cursor, setCursor] = useState(() => {
    const unfinished = marks.findLastIndex(mark => !mark.char)
    return unfinished < 0 ? marks.length : unfinished
  })
  const [drawing, setDrawing] = useState<number | null>(null)
  const drawingChanged = useCallback((index: number | null) => {
    setDrawing(index)
    onWriting(index != null)
  }, [onWriting])
  const [original, setOriginal] = useState(locked)
  const [notice, setNotice] = useState('')
  const [history, setHistory] = useState<Snapshot[]>([])
  const latest = useRef(marks)
  useLayoutEffect(() => { latest.current = marks }, [marks])
  const inactive = disabled || drawing != null
  const position = marks[cursor] ? cursor : Math.max(0, marks.length - 1)
  const target = marks[position]
  const unknown = marks.findIndex(mark => mark.char === '□')
  const current = drawing ?? cursor
  const pending = marks.some((mark, i) => !mark.char && i !== current)
  const unfinished = marks[cursor]?.char === ''

  function change(next: PaperMark[], at: number, remember = true) {
    if (paperText(next).length > 1600) {
      setNotice('已写满，请先删减一些文字。')
      return
    }
    if (remember) {
      const snapshot = { marks: latest.current, cursor }
      setHistory(previous => [...previous.slice(-79), snapshot])
    }
    latest.current = next
    setNotice('')
    setCursor(at)
    onChange(next)
  }

  function resolve(ink: PenInk, result: PaperMark) {
    // A previous recognition may finish after insertion, undo, manual correction or rewriting.
    const all = latest.current
    const index = all.findIndex(mark => mark.ink === ink && !mark.char)
    if (index < 0 || disabled || current === index) return
    const next = replaceAt(all, index, result)
    latest.current = next
    onChange(next)
  }

  function stroke(index: number, line: PenInk[number]) {
    const all = latest.current
    const previous = all[index]?.ink ?? []
    if (previous.length >= 64) {
      setNotice('这一格笔画太多了，可以点“重写”。')
      return
    }
    change(replaceAt(all, index, { char: '', ink: [...previous, line] }), index)
  }

  function insert(char: string, stay = false) {
    const at = cursor + (unfinished ? 1 : 0)
    const next = marks.slice()
    while (next.length < at) next.push({ char: '　' })
    next.splice(at, next[at]?.char === '　' ? 1 : 0, { char })
    change(next, stay ? at : at + 1)
  }

  function undo() {
    const last = history.at(-1)
    if (!last) return
    setHistory(history.slice(0, -1))
    change(last.marks, last.cursor, false)
  }

  return <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <p className="text-sm font-bold text-teal-900">开头空两格，标点也占格。</p>
      <SegmentedControl.Root aria-label="查看写话" value={original ? 'ink' : 'text'}
        disabled={drawing != null} onValueChange={value => setOriginal(value === 'ink')}>
        <SegmentedControl.Item value="ink">我的手写</SegmentedControl.Item>
        <SegmentedControl.Item value="text">识别文字</SegmentedControl.Item>
      </SegmentedControl.Root>
    </div>
    <PaperSurface marks={marks} cursor={current} original={original} locked={locked} disabled={disabled}
      onDrawing={drawingChanged} onSelect={index => { setCursor(index); setNotice('') }} onStroke={stroke} />
    {!disabled && marks.map((mark, i) => mark.ink && !mark.char && current !== i
      ? <PendingMark key={i} ink={mark.ink} resolve={resolve} /> : null)}
    {!locked && <>
      <div className="sticky bottom-0 z-10 flex touch-manipulation flex-wrap justify-center gap-1 bg-kid-paper py-2 select-none"
        onContextMenu={event => event.preventDefault()} style={{ WebkitTouchCallout: 'none' }}
        role="group" aria-label="标点符号">
        {punctuation.map(char => <Button type="button" key={char} color="teal" variant="soft" size="3"
          className="min-h-11 min-w-11 px-2! text-xl!" aria-label={'插入' + char}
          disabled={inactive} onClick={() => insert(char)}>{char}</Button>)}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {unfinished && <Button color="teal" disabled={inactive} onClick={() => setCursor(marks.length)}>写好了</Button>}
        <Button color="gray" variant="soft" disabled={inactive || !history.length} onClick={undo}>撤销</Button>
        <Button color="orange" variant="soft" disabled={inactive || !target} onClick={() =>
          change(replaceAt(marks, position, { char: '　' }), position)}>重写</Button>
        <Button color="gray" variant="soft" disabled={inactive || !target} onClick={() =>
          change(marks.filter((_, i) => i !== position), position)}>删除</Button>
        <Button color="gray" variant="soft" disabled={inactive} onClick={() => insert('　', true)}>插一格</Button>
        <Button color="gray" variant="soft" disabled={inactive} onClick={() => insert('\n')}>换段</Button>
      </div>
      {target?.choices?.length ? <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-sm font-bold">{marks[cursor] ? '当前格' : '上一格'}候选字</span>
        {target.choices.map(char => <Button key={char} color="teal" size="3" variant={target.char === char ? 'solid' : 'soft'}
          disabled={inactive} onClick={() => change(replaceAt(marks, position, { ...target, char }), position + 1)}>
          {char}
        </Button>)}
      </div> : null}
      {unknown >= 0 && <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button variant="soft" color="orange" disabled={inactive} onClick={() => setCursor(unknown)}>定位待确认的字</Button>
        点带问号的格子选字、重写，或切到键盘改字。
      </div>}
      <p role="status" className="text-sm text-text-secondary">
        {notice || (pending ? '正在识别前面的字，可以接着写。' : '换格或点标点时识别上一字。最后一个字写完，点“写好了”。')}
      </p>
    </>}
  </div>
}
