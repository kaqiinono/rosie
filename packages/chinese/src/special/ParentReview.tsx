'use client'

import { useRef, useState } from 'react'
import { PracticeCompanion, StickerCard } from '@rosie/ui'
import { Button, TextField } from '@rosie/ui/themes'
import type { ChineseBookSlug } from '../utils/chinese-books'
import { readAttempt, readReviews, saveReview, specialKindLabels } from './client'
import { ParentReviews } from '../final-review/ParentReviews'
import { SpecialInk } from './PracticeBoard'
import { CellResult, CompletedPrompt, outcomeLabel } from './SpecialResult'
import type { GradedCell, SpecialAttempt } from './types'

function editable(cell: GradedCell | undefined) {
  return !!cell && !cell.manual && cell.strokes.length > 0 &&
    (cell.outcome === 'pending' || cell.outcome === 'correct' || cell.outcome === 'incorrect')
}

function Evidence({ cell }: { cell: GradedCell }) {
  const data = cell.evidence
  if (!data) return null
  const local = data.local
  return <div className="space-y-1 text-sm text-text-secondary">
    <p>笔画轨迹 · {local?.trace ?? '未确定'}</p>
    <p>本地 OCR · {local?.ocr ? `「${local.ocr}」` : '未确定'}</p>
    {data.vision !== undefined && <p>云端补认 · {data.vision ?? '未确定'}</p>}
    {cell.outcome === 'pending' && <p>{local?.ambiguous || (local?.ocr && local.trace && local.ocr !== local.trace)
      ? '识别结果有歧义，请对照原笔迹。' : '证据不足，请核对原笔迹。'}</p>}
  </div>
}

const pageSize = 15
type Props = { owner: string; book: ChineseBookSlug; onUpdated: () => void }

export default function ParentReview({ owner, book, onUpdated }: Props) {
  const [category, setCategory] = useState<'formal' | 'picture' | 'reading'>('formal')
  const [pin, setPin] = useState('')
  const [history, setHistory] = useState(false)
  const [verified, setVerified] = useState(false)
  const [items, setItems] = useState<SpecialAttempt[]>([])
  const [offset, setOffset] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [attempt, setAttempt] = useState<SpecialAttempt | null>(null)
  const [index, setIndex] = useState(0)
  const [decisions, setDecisions] = useState<Record<string, Record<number, boolean>>>({})
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const [error, setError] = useState('')

  async function run(task: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    setError('')
    try { await task() }
    catch (cause) { setError(cause instanceof Error ? cause.message : '操作失败，请重试。') }
    finally { lock.current = false; setBusy(false) }
  }

  async function select(id: string) {
    const response = await readAttempt(owner, id)
    setAttempt(response.attempt)
    setDecisions(prior => ({
      ...prior,
      [id]: Object.fromEntries(Object.entries(prior[id] ?? {}).filter(([i]) =>
        editable(response.attempt.cells?.[Number(i)]))),
    }))
    setIndex(Math.max(0, response.attempt.cells?.findIndex(cell => cell.outcome === 'pending') ?? 0))
  }

  async function loadPage(nextOffset: number, showHistory = history) {
    const queue = await readReviews(owner, book, pin, nextOffset, showHistory)
    setHistory(showHistory)
    setVerified(true)
    setOffset(nextOffset)
    setItems(queue.attempts)
    setHasMore(queue.hasMore)
    setAttempt(null)
    if (queue.attempts.length > 0) await select(queue.attempts[0].id)
  }

  const cells = attempt?.cells ?? []
  const cell = cells[index]
  const selected = attempt ? decisions[attempt.id] ?? {} : {}

  function mark(correct: boolean) {
    if (!attempt || !editable(cell)) return
    const updated = { ...selected, [index]: correct }
    setDecisions(prior => ({ ...prior, [attempt.id]: updated }))
    const next = cells.findIndex((item, i) => item.outcome === 'pending' && updated[i] === undefined)
    if (next >= 0) setIndex(next)
  }

  async function save() {
    if (!attempt) return
    const changes = Object.entries(selected).map(([position, correct]) => ({ index: Number(position), correct, previous: cells[Number(position)].outcome }))
    const { attempt: updated } = await saveReview(owner, attempt.id, pin, changes)
    setDecisions(prior => { const copy = { ...prior }; delete copy[updated.id]; return copy })
    onUpdated()
    if (history) { setAttempt(updated); return }
    const nextIndex = updated.cells?.findIndex(item => item.outcome === 'pending') ?? -1
    if (nextIndex >= 0) {
      setAttempt(updated)
      setIndex(nextIndex)
      return
    }
    const remaining = items.filter(item => item.id !== updated.id)
    setAttempt(null)
    setItems(remaining)
    if (remaining.length) await select(remaining[0].id)
    else if (hasMore) await loadPage(offset)
    else if (offset > 0) await loadPage(Math.max(0, offset - pageSize))
  }

  const warning = error && <p role="alert" className="text-sm text-red-700">{error}</p>
  if (!verified) return <StickerCard className="mx-auto max-w-md space-y-4">
    <h2 className="text-lg font-extrabold">输入家长 PIN</h2>
    <form className="space-y-3" onSubmit={event => { event.preventDefault(); if (pin.length === 6) void run(() => loadPage(0)) }}>
      <TextField.Root type="password" inputMode="numeric" autoComplete="off" maxLength={6} disabled={busy}
        size="3" aria-label="六位家长 PIN" placeholder="六位家长 PIN" value={pin}
        onChange={event => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))} />
      <Button type="submit" size="3" disabled={pin.length !== 6 || busy} loading={busy}>查看待批题目</Button>
    </form>
    {warning}
  </StickerCard>

  return <div className="space-y-4" aria-busy={busy}>
    {book === 'g2a' && <div className="flex flex-wrap gap-2" role="group" aria-label="批改分类">
      {(['formal','picture','reading'] as const).map(key => <Button key={key} disabled={busy} color="orange"
        variant={category === key ? 'solid' : 'soft'} aria-pressed={category === key} onClick={() => setCategory(key)}>
        {{ formal: '手写专项', picture: '看图写话', reading: '阅读与练习册' }[key]}
      </Button>)}
    </div>}
    <PracticeCompanion subject="chinese" track="parent" compact />
    {category !== 'formal' ? <ParentReviews key={category} source={category} owner={owner} pin={pin} onUpdated={onUpdated} /> : <>
    {warning}
    <div className="flex flex-wrap gap-2" role="group" aria-label="批改范围">
      <Button variant={history ? 'soft' : 'solid'} aria-pressed={!history} disabled={busy}
        onClick={() => void run(() => loadPage(0, false))}>待批题目</Button>
      <Button variant={history ? 'solid' : 'soft'} aria-pressed={history} disabled={busy}
        onClick={() => void run(() => loadPage(0, true))}>已判记录</Button>
    </div>
    {items.length ? <StickerCard className="space-y-3">
      <h2 className="font-extrabold">{history ? '已判记录 · 可纠正自动判分' : '待批题目'}</h2>
      <div className="flex flex-wrap gap-2">
        {items.map((item, i) => <Button key={item.id} variant={attempt?.id === item.id ? 'solid' : 'soft'}
          disabled={busy} aria-pressed={attempt?.id === item.id} onClick={() => void run(() => select(item.id))}>
          {offset + i + 1} · {item.question.title}
        </Button>)}
      </div>
    </StickerCard> : <StickerCard>{history ? '暂无已判记录。' : '本页没有待批题目。'}</StickerCard>}
    {(offset > 0 || hasMore) && <div className="flex gap-2">
      <Button variant="soft" disabled={!offset || busy} onClick={() => void run(() => loadPage(Math.max(0, offset - pageSize)))}>上一页</Button>
      <Button variant="soft" disabled={!hasMore || busy} onClick={() => void run(() => loadPage(offset + items.length))}>下一页</Button>
    </div>}
    {attempt && <StickerCard className="space-y-4">
      <h2 className="text-lg font-extrabold">{specialKindLabels[attempt.question.kind]} · {attempt.question.title}</h2>
      <CompletedPrompt attempt={attempt} />
      <div aria-label="查看各格笔迹" className="flex flex-wrap gap-2">
        {cells.map((item, i) => <Button key={i} disabled={busy} variant={index === i ? 'solid' : 'soft'}
          aria-pressed={index === i} onClick={() => setIndex(i)}>
          第 {i + 1} 格 · {selected[i] !== undefined ? selected[i] ? '拟判正确' : '拟判有误' :
            item.outcome === 'pending' ? '待批' : outcomeLabel(item.outcome, attempt.question)}
        </Button>)}
      </div>
      {cell && <div className="flex flex-wrap items-center gap-5">
        <StickerCard variant="soft" tone="paper" size="sm" className="aspect-square w-full max-w-64">
          {cell.strokes.length ? <SpecialInk strokes={cell.strokes} label={`第 ${index + 1} 格原笔迹`} /> :
            <span className="grid h-full place-items-center text-3xl">{cell.recognized || '—'}</span>}
        </StickerCard>
        <div className="space-y-3">
          <p className="text-lg font-bold">第 {index + 1} 格 · 参考字「{Array.from(attempt.question.answer)[index]}」</p>
          <CellResult cell={cell} question={attempt.question} index={index} />
          <Evidence cell={cell} />
          {editable(cell) && <div className="flex gap-2">
            <Button size="3" color="green" aria-pressed={selected[index] === true} variant={selected[index] === true ? 'solid' : 'soft'} disabled={busy} onClick={() => mark(true)}>正确</Button>
            <Button size="3" color="red" aria-pressed={selected[index] === false} variant={selected[index] === false ? 'solid' : 'soft'} disabled={busy} onClick={() => mark(false)}>有误</Button>
          </div>}
        </div>
      </div>}
      <Button size="3" disabled={busy || !Object.keys(selected).length} onClick={() => void run(save)}>保存本题批改</Button>
    </StickerCard>}
    </>}
  </div>
}
