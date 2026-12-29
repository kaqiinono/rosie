import { Fragment, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { matchesInkStrokeCount } from '@rosie/chinese'
import { OptionalWritingHint, useWritingOptions } from '@rosie/chinese/writing-options'
import { InlineHandwritingPad } from '@rosie/ui'
import { Button, TextField } from '@rosie/ui/themes'
import type { Question } from '@rosie/workbook/accumulation'
import { inkCandidates, type Entry } from '../../workbook-preview/practice'
import type { Paddle } from '../../workbook-preview/paddle'
import { recognizeField } from '../../workbook-preview/recognition'
import { cellKey, slots, type Attempt, type FillQuestion } from './attempt'

type Props = {
  q: Question
  p: Attempt
  update: Dispatch<SetStateAction<Attempt>>
  paddle: Paddle
}

export function Answer({ q, p, update, paddle }: Props) {
  if (q.kind === 'fill') return <Blanks q={q} p={p} update={update} paddle={paddle}/>
  const key = cellKey(p.index)
  const locked = p.checked[p.index]
  const markLine = q.kind === 'line'
  return <div className="space-y-4">
    <h2 className="whitespace-pre-line text-xl leading-9 font-bold">{q.prompt}</h2>
    {markLine && <p className="text-sm text-text-secondary">点一句画横线，再点一次取消。</p>}
    <div className="grid gap-3">
      {p.accumulation.options[p.index].map((id, position) => {
        const selected = p.answers[key]?.text === String(id)
        const label = q.kind === 'pick' && (q.labels === 'A' ? 'ABCDEF' : '①②③④⑤⑥')[position]
        return <Button key={id} size="3" variant={selected && !markLine ? 'solid' : 'soft'}
          style={{ whiteSpace: 'normal', height: 'auto', minHeight: 52, justifyContent: markLine ? 'center' : 'start' }}
          color={selected ? 'teal' : 'gray'} aria-pressed={selected} aria-disabled={!!locked}
          onClick={() => {
            if (locked) return
            const text = selected && markLine ? '' : String(id)
            update(prev => ({ ...prev, answers: { ...prev.answers, [key]: { text, strokes: [] } } }))
          }}>
          {label && <span aria-hidden>{label}</span>}
          <span className={'py-2 text-left text-lg leading-8 ' + (markLine && selected ? 'underline decoration-2 underline-offset-4' : '')}>
            {q.options[id]}
          </span>
        </Button>
      })}
    </div>
  </div>
}

const empty: Entry['strokes'] = []

function Blanks({ q, p, update, paddle }: Omit<Props, 'q'> & { q: FillQuestion }) {
  const { autoSkip, showMarks } = useWritingOptions()
  const { index, checked, answers } = p
  const locked = checked[index]
  const chars = slots(q)
  const writable = chars.map((c, n) => n).filter(n => chars[n].required || !autoSkip)
  const active = writable.includes(p.active) ? p.active : writable[0] ?? 0
  const key = cellKey(index, active)
  const entry = answers[key]
  const [drawing, setDrawing] = useState(false)
  const [keyboard, setKeyboard] = useState(false)
  const [editing, setEditing] = useState('')
  const [manuallySelected, setManuallySelected] = useState(false)
  const awaiting = entry?.strokes.length && !entry.confirmed && entry.candidates === undefined
  const next = writable.find(n => n > active && !answers[cellKey(index, n)]?.text)
  const offset = q.blanks.map((_, i) => q.blanks.slice(0, i).join('').length)

  function activate(n: number) {
    setEditing('')
    setManuallySelected(true)
    update(prev => ({ ...prev, active: n }))
  }

  function write(value: Entry, advance = false) {
    setEditing('')
    setManuallySelected(false)
    update(prev => ({ ...prev, active: advance ? next ?? active : active, answers: { ...prev.answers, [key]: value } }))
  }

  function confirm(text: string) {
    if (/^\p{Script=Han}$/u.test(text)) write({ ...entry, text, strokes: entry?.strokes ?? empty, confirmed: true }, true)
  }

  // 本机识别只读取当前格笔迹。手动确认、切格和新落笔都会取消旧结果。
  useEffect(() => {
    if (!awaiting || drawing || locked || !entry) return
    const request = new AbortController()
    const timer = setTimeout(async () => {
      let value: Entry = { ...entry, candidates: [] }
      try {
        const [read] = await recognizeField(paddle, 'hanzi', [entry], request.signal)
        if (read) {
          const text = read.local && await matchesInkStrokeCount(read.local, read.strokes.length) ? read.local : ''
          value = { ...read, text }
        }
      } catch { /* 仍可用键盘确认，原笔迹保留。 */ }
      if (request.signal.aborted) return
      update(prev => prev.index !== index || prev.answers[key] !== entry ? prev :
        { ...prev, answers: { ...prev.answers, [key]: value } })
    }, 750)
    return () => { request.abort(); clearTimeout(timer) }
  }, [awaiting, drawing, locked, entry, key, index, paddle, update])

  useEffect(() => {
    if (locked || drawing || manuallySelected || !entry?.text || entry.confirmed || next === undefined) return
    const timer = setTimeout(() => {
      update(prev => prev.index === index && prev.answers[key] === entry && !prev.checked[index]
        ? { ...prev, active: next } : prev)
    }, 500)
    return () => clearTimeout(timer)
  }, [locked, drawing, manuallySelected, entry, next, update, index, key])

  return <div className="space-y-3">
    <div className="whitespace-pre-line text-xl leading-[3.25rem] font-bold">
      {q.parts.map((part, i) => <Fragment key={i}>{part}
        {Array.from(q.blanks[i] ?? '', (char, j) => {
          const n = offset[i] + j
          const a = answers[cellKey(index, n)]
          const optional = !chars[n].required
          const given = optional && (autoSkip || locked)
          const selected = !locked && active === n && !given
          const text = given ? char : a?.text || (a?.strokes.length ? '…' : '')
          const wrong = locked && !optional && text !== char
          return <Button key={n} size="3" variant={selected ? 'solid' : 'soft'}
            color={wrong ? 'red' : optional && showMarks ? 'gray' : selected ? 'orange' : 'teal'}
            className="mx-0.5 min-h-11 min-w-11 align-middle" style={{paddingInline: 4}}
            aria-label={'第' + (n + 1) + '格' + (optional ? '选写' : '') + (text || '未填')}
            aria-pressed={selected} aria-disabled={given || !!locked}
            onClick={() => { if (!given && !locked && !drawing) activate(n) }}>
            <span className="text-2xl">{text || '＿'}</span>
          </Button>
        })}
      </Fragment>)}
    </div>
    {!locked && <>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <strong>第 {active + 1} 格</strong>
        {!chars[active].required && <span>选写，不计分</span>}
        {autoSkip && showMarks && chars.some(c => !c.required) && <span>灰色字已给出</span>}
        <Button variant="soft" color="gray" disabled={drawing} onClick={() => {
          setManuallySelected(true); setEditing(''); setKeyboard(!keyboard)
        }}>{keyboard ? '手写' : '键盘'}</Button>
        {next !== undefined && <Button variant="soft" disabled={drawing} onClick={() => activate(next)}>下一格</Button>}
      </div>
      {keyboard ? <div className="flex gap-2">
        <TextField.Root key={key} size="3" autoFocus aria-label="输入一个汉字" placeholder="输入一个汉字"
          value={editing} onChange={e => setEditing(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) confirm(editing.trim()) }}/>
        <Button size="3" disabled={!/^\p{Script=Han}$/u.test(editing.trim())} onClick={() => confirm(editing.trim())}>填入</Button>
      </div> : <div className="mx-auto max-w-64">
        <InlineHandwritingPad key={key} label={'第' + (active + 1) + '格'} fullWidth crossGuides compactTools
          canvasSize={{ width: 1000, height: 1000 }} readOnly={false} maxStrokes={36}
          strokes={entry?.strokes ?? empty} onDrawingChange={setDrawing}
          onChange={strokes => write({ text: '', strokes })}/>
      </div>}
      {!!entry?.strokes.length && !keyboard && <div role="status" className="flex flex-wrap items-center justify-center gap-2">
        {awaiting ? '辨认笔迹中…' : <>
          {!entry.text && <span>请选字、重写或用键盘填入</span>}
          {inkCandidates(entry).map(c => <Button key={c} color="teal" size="3" disabled={drawing}
            variant={entry.text === c ? 'solid' : 'soft'} onClick={() => confirm(c)}>{c}</Button>)}
        </>}
      </div>}
    </>}
    {locked && chars.some(c => !c.required) && <div className="flex flex-wrap gap-3">
      {Array.from(new Set(chars.filter(c => !c.required).map(c => c.char))).map(char =>
        <span key={char} className="flex items-center gap-1">{char}<OptionalWritingHint char={char} challengeOnly/></span>)}
    </div>}
  </div>
}
