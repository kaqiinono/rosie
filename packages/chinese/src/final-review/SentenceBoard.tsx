'use client'

import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { matchesInkStrokeCount } from '../special/recognizeInk'
import { readInk } from '../special/inkReader'
import { InlineHandwritingPad, StickerCard, type HandwritingStroke } from '@rosie/ui'
import { Button, TextArea } from '@rosie/ui/themes'
import { paperText, type PaperMark } from './compositionPaper'

type SentencePaper = PaperMark[]

type Props = {
  label: string
  entry?: { paper?: SentencePaper; text?: string }
  limit?: number
  paragraphs?: boolean
  locked?: boolean
  allowRestart?: boolean
  disabled: boolean
  drawing: boolean
  onDrawing: (drawing: boolean) => void
  onChange: (paper: SentencePaper, text: string) => void
}

const empty: readonly HandwritingStroke[] = []
const square = { width: 1000, height: 1000 }
const punctuation = ['，', '。', '！', '？', '、', '：', '“', '”', '\n']
const textOf = (paper: SentencePaper) => paper.map(m => m.char || '□').join('')

// 保留笔画起止点，限制每笔点数和坐标精度，符合家长批改的逐字原稿格式。
function compact(line: HandwritingStroke, limit: number) {
  const count = Math.min(limit, line.length)
  return Array.from({ length: count }, (_, i) => {
    const p = line[Math.round(i * (line.length - 1) / Math.max(1, count - 1))]
    return { x: Math.round(p.x), y: Math.round(p.y) }
  })
}

function fromKeyboard(text: string, previous: SentencePaper): SentencePaper {
  const chars = text.match(/……|——|[\s\S]/gu) ?? []
  let start = 0
  while (start < Math.min(chars.length, previous.length) && chars[start] === (previous[start].char || '□')) start++
  let tail = 0
  while (tail < Math.min(chars.length, previous.length) - start &&
    chars[chars.length - 1 - tail] === (previous[previous.length - 1 - tail].char || '□')) tail++
  return chars.map((char, i) => {
    if (i < start) return previous[i]
    if (i >= chars.length - tail) return previous[previous.length - chars.length + i]
    if (chars.length === previous.length && previous[i]?.ink) return { ...previous[i], char }
    return { char }
  })
}

export default function SentenceBoard({
  label, entry, disabled, drawing, onDrawing, onChange, limit = 1600, paragraphs = false, locked = false, allowRestart = false,
}: Props) {
  const paper = useMemo(() => entry?.paper ?? fromKeyboard(entry?.text ?? '', []), [entry?.paper, entry?.text])
  const text = textOf(paper)
  const [keyboard, setKeyboard] = useState(false)
  const [selected, setSelected] = useState<number | null>(null)
  const [rewrite, setRewrite] = useState(false)
  const [history, setHistory] = useState<SentencePaper[]>([])
  const [composition, setComposition] = useState<string | null>(null)
  const preview = useRef<HTMLDivElement>(null)
  const pending = paper.findIndex(mark => !mark.char)
  const active = pending >= 0 ? pending : selected ?? paper.length
  const target = paper[active]
  const format = paragraphs ? paperText : textOf
  const size = format(paper).length
  const full = size >= limit
  const blocked = disabled || drawing || locked
  const commit = useRef(onChange)
  useLayoutEffect(() => { commit.current = onChange }, [onChange])
  useLayoutEffect(() => {
    if (preview.current && active >= paper.length - 1) preview.current.scrollTop = preview.current.scrollHeight
  }, [active, paper.length, keyboard])

  // 笔迹一变就取消旧回调。候选为空也要结束等待，让孩子可以重写或键盘改字。
  useLayoutEffect(() => {
    if (keyboard || blocked || pending < 0 || !target?.ink || target.choices) return
    const ink = target.ink
    let cancelled = false
    const timer = window.setTimeout(async () => {
      const job = readInk(ink)
      const result = await job.done
      if (cancelled) return
      const { trace, ocr, ambiguous, score } = result ?? {}
      const choices = Array.from(new Set([ocr, trace, ...job.candidates].filter(
        (char): char is string => !!char && /^[\u3400-\u9fff]$/.test(char),
      ))).slice(0, 5)
      const confident = !ambiguous && (trace ? trace === ocr && (score ?? 0) >= 0.6 : (score ?? 0) >= 0.95)
      const char = ocr && confident && await matchesInkStrokeCount(ocr, ink.length) ? ocr : ''
      if (cancelled) return
      const next = paper.slice()
      next[pending] = { ink, choices, char }
      commit.current(next, format(next))
    }, 750)
    return () => { cancelled = true; window.clearTimeout(timer) }
  }, [paper, pending, target, blocked, keyboard, format])

  function select(index: number | null) {
    setSelected(index)
    setRewrite(false)
  }

  function change(next: SentencePaper, remember = true) {
    const value = format(next)
    if (value.length > limit) return
    if (remember) setHistory(old => [...old.slice(-39), paper])
    select(null)
    onChange(next, value)
  }

  function undo() {
    const last = history.at(-1)
    if (!last) return
    setHistory(history.slice(0, -1))
    change(last, false)
  }

  function remove() {
    const at = Math.min(active, paper.length - 1)
    change(paper.filter((_, i) => i !== at))
  }

  function write(lines: readonly HandwritingStroke[]) {
    if (!lines.length) {
      if (pending >= 0) {
        if (history.length) undo()
        else remove()
      } else setRewrite(true)
      return
    }
    const next = paper.slice()
    const pointLimit = Math.min(96, Math.floor(1300 / lines.length))
    next[active] = { char: '', ink: lines.map(line => compact(line, pointLimit)) }
    change(next, pending < 0)
  }

  function enter(char: string) {
    const next = paper.slice()
    next[active] = { ...target, char }
    change(next)
  }

  function toggleKeyboard() {
    if (keyboard) select(null)
    setKeyboard(!keyboard)
  }

  function editText(value: string) {
    if (value !== text) change(fromKeyboard(value, paper))
  }

  const ink = rewrite ? empty : target?.ink ?? empty
  const status = rewrite ? '请在格子里重新写这个字' : pending >= 0
    ? drawing ? '正在书写' : !target.choices ? '停笔后自动识别…'
      : target.choices.length ? '请点选你写的字' : '还没认准，可以重写或打字'
    : target ? '正在修改第 ' + (active + 1) + ' 个字'
      : full ? '已写满，可点字修改' : '一次写一个字，停笔后自动识别'

  if (locked) return <p className="whitespace-pre-wrap text-lg" aria-label={label}>{format(paper)}</p>
  return <div className="space-y-2 @container">
    <StickerCard tone="paper" size="sm" elevation="flat" className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-auto text-sm font-bold text-text-secondary">我的答案　{size} / {limit}</span>
        {allowRestart && !!paper.length && <Button type="button" size="2" color="orange" variant="soft"
          disabled={blocked} onClick={() => change([])}>重新写一份</Button>}
        <Button type="button" size="2" color="gray" variant="soft" disabled={blocked || !history.length} onClick={undo}>撤销</Button>
        {!keyboard && <Button type="button" size="2" color="gray" variant="soft" disabled={blocked || !paper.length} onClick={remove}>删除</Button>}
        <Button type="button" size="2" color="teal" variant="soft" disabled={blocked} onClick={toggleKeyboard}>{keyboard ? '手写' : '打字'}</Button>
      </div>
      {keyboard ? <TextArea size="3" rows={3} value={composition ?? text} aria-label={label} disabled={disabled}
        placeholder="在这里打字…" maxLength={limit} autoFocus
        onFocus={event => {
          const start = textOf(paper.slice(0, active)).length
          event.currentTarget.setSelectionRange(start, start + (target ? target.char.length || 1 : 0))
        }}
        onCompositionStart={() => setComposition(text)}
        onCompositionEnd={event => {
          setComposition(null)
          editText(event.currentTarget.value)
        }}
        onChange={event => {
          if (composition !== null) setComposition(event.target.value)
          else editText(event.target.value)
        }} />
      : <div ref={preview} className="flex max-h-36 min-h-11 flex-wrap items-center gap-1 overflow-y-auto" role="group" aria-label="点字修改">
        {paper.map(({ char }, i) => <Button key={i} type="button" size="3"
          className="min-h-11 min-w-10 px-2! text-xl!" variant={i === active ? 'solid' : 'soft'}
          color={!char ? 'orange' : i === active ? 'blue' : 'gray'} aria-pressed={i === active}
          aria-label={'第' + (i + 1) + '个字，' + (char || '待确认')}
          disabled={blocked || pending >= 0} onClick={() => select(i === selected ? null : i)}>
          {!char ? '？' : char === '\n' ? '↵' : char}
        </Button>)}
        {!paper.length && <span className="text-text-secondary">写好的字会出现在这里</span>}
        {selected !== null && pending < 0 && <Button size="2" color="teal" variant="soft" disabled={blocked}
          onClick={() => select(null)}>继续写</Button>}
      </div>}
    </StickerCard>

    {!keyboard && <div className="grid items-center justify-items-center gap-2 @[30rem]:grid-cols-[auto_1fr] @[30rem]:gap-4">
      <div className="w-[clamp(14rem,34svh,19rem)] max-w-full text-blue-800">
        <InlineHandwritingPad label={label} crossGuides fullWidth compactTools maxStrokes={36}
          strokes={ink} canvasSize={square} readOnly={disabled || (full && !target)}
          onDrawingChange={onDrawing} onChange={write}
          trailingAction={target && (pending < 0 || target.choices) && !rewrite ?
            <Button size="3" color="orange" variant="soft" disabled={blocked} onClick={() => setRewrite(true)}>重写</Button> : undefined} />
      </div>
      <div className="w-full space-y-3 text-center">
        <p role="status" className="text-sm font-bold text-text-secondary">{status}</p>
        {pending >= 0 && target.ink && target.choices?.length === 0 && !rewrite &&
          <Button type="button" color="blue" variant="soft" disabled={blocked} onClick={() => {
            const next = paper.slice()
            next[pending] = { char: '', ink: target.ink?.slice() }
            change(next, false)
          }}>重新识别</Button>}
        {!!target?.choices?.length && !rewrite && <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="候选字">
          {target.choices.map(char => <Button key={char} type="button" size="3" color="blue"
            variant={target.char === char ? 'solid' : 'soft'} className="min-h-11 min-w-11 px-2! text-xl!"
            disabled={blocked} onClick={() => enter(char)}>{char}</Button>)}
        </div>}
        <div className="flex flex-wrap justify-center gap-1.5" role="group" aria-label="标点符号">
          {punctuation.map(char => <Button key={char} type="button" size="3" color="teal" variant="soft"
            className="min-h-11 min-w-11 px-2! text-xl!" disabled={blocked || pending >= 0 || (full && !target) || (char === '\n' && paragraphs && size + 3 > limit)}
            onClick={() => enter(char)}>{char === '\n' ? '换行' : char}</Button>)}
        </div>
      </div>
    </div>}
    <p className="text-center text-sm text-text-secondary">点已写好的字可以修改。请勿填写个人信息。</p>
  </div>
}
