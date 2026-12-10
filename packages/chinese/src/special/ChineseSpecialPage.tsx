'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useImmersive } from '@rosie/core'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button, SegmentedControl } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import { getChineseBook, type ChineseBookSlug } from '../utils/chinese-books'
import type { SpecialKind } from './bank'
import { loadOverview, previewPractice, readAttempt, specialKindLabels, startPractice, submitPractice, type SpecialOverview } from './client'
import PracticeBoard from './PracticeBoard'
import ParentReview from './ParentReview'
import { resultSummary } from './SpecialResult'
import { specialKinds, type PracticeOrder, type SpecialAttempt, type SpecialCell, type SpecialStartResult, type SpecialNextPreview } from './types'

const kindOptions = specialKinds.map(value => ({ value, label: specialKindLabels[value] }))

function PracticeSelection<T extends string | number>({ title, options, selected, onChange, disabled }: {
  title: string
  options: { value: T; label: string }[]
  selected: T[]
  onChange: (selection: T[]) => void
  disabled: boolean
}) {
  const values = options.map(option => option.value)
  const allSelected = values.every(value => selected.includes(value))
  const action = allSelected ? '取消全选' : '全选'
  return <fieldset disabled={disabled} aria-label={title}>
    <legend className="mb-3 w-full">
      <span className="flex items-center justify-between gap-2">
        <span className="text-lg font-extrabold">{title} <span className="text-sm font-normal text-text-secondary">可多选</span></span>
        <Button size="3" variant="outline" disabled={disabled} aria-label={`${title}，${action}`}
          onClick={() => onChange(allSelected ? [] : values)}>{action}</Button>
      </span>
    </legend>
    <div className="flex flex-wrap gap-2">
      {options.map(({ value, label }) => {
        const checked = selected.includes(value)
        return <Button key={value} size="3" aria-pressed={checked} variant={checked ? 'solid' : 'soft'}
          onClick={() => onChange(values.filter(item => item === value ? !checked : selected.includes(item)))}>{label}</Button>
      })}
    </div>
  </fieldset>
}

export default function ChineseSpecialPage() {
  const { user, bookSlug } = useChineseContext()
  return user ? <PracticePage key={`${user.id}-${bookSlug}`} owner={user.id} book={bookSlug} /> :
    <ChinesePageShell><p role="status">正在读取账号…</p></ChinesePageShell>
}

function PracticePage({ owner, book }: { owner: string; book: ChineseBookSlug }) {
  const meta = getChineseBook(book)!
  const [units, setUnits] = useState<number[]>([meta.units[0].unit])
  const [kinds, setKinds] = useState<SpecialKind[]>(['pinyin'])
  const [order, setOrder] = useState<PracticeOrder>('lesson')
  const [overview, setOverview] = useState<SpecialOverview | null>(null)
  const [overviewError, setOverviewError] = useState('')
  const [revision, setRevision] = useState(0)
  const [reviewing, setReviewing] = useState(false)
  const [attempt, setAttempt] = useState<SpecialAttempt | null>(null)
  const [reviewDelay, setReviewDelay] = useState<'idle' | 'reading' | 'elapsed'>('idle')
  const [dirty, setDirty] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [poolState, setPoolState] = useState<{ exhausted: boolean; progress?: SpecialAttempt['progress'] } | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const pendingStart = useRef<{ scope: string; id: string; afterId?: string; ready?: SpecialStartResult } | null>(null)
  const preview = useRef<{ afterId: string; value: SpecialNextPreview } | null>(null)
  const [error, setError] = useState('')
  const refresh = useCallback(() => setRevision(value => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    loadOverview(owner, book, controller.signal).then(result => {
      if (!controller.signal.aborted) { setOverview(result); setOverviewError('') }
    }).catch(cause => {
      if (!controller.signal.aborted) setOverviewError(cause instanceof Error ? cause.message : '读取记录失败。')
    })
    return () => controller.abort()
  }, [owner, book, revision])

  const writing = !!attempt && attempt.cells === null
  const writingId = writing ? attempt.id : null
  useEffect(() => {
    preview.current = null
    if (!writingId) return
    const controller = new AbortController()
    void previewPractice(owner, writingId, controller.signal).then(value => {
      if (!controller.signal.aborted) preview.current = { afterId: writingId, value }
    }).catch(() => { /* Submission can select the next question without a preview. */ })
    return () => controller.abort()
  }, [owner, writingId])
  const practicing = writing || reviewDelay !== 'idle' || (!!attempt && busy)
  const { setIsImmersive } = useImmersive()
  useEffect(() => {
    if (!practicing) return
    setIsImmersive(true)
    return () => setIsImmersive(false)
  }, [practicing, setIsImmersive])

  const enter = useCallback((next: SpecialAttempt) => {
    setAttempt(next)
    setReviewDelay('idle')
    setDirty(false)
    setPoolState(null)
    setError('')
  }, [])

  function goHome() {
    // Keep the reservation ID for reentry, but read its latest state when returning from the shelf.
    if (pendingStart.current) delete pendingStart.current.ready
    setAttempt(null)
    setReviewDelay('idle')
    setDirty(false)
    setReviewing(false)
    setConfirmLeave(false)
    setPoolState(null)
    setError('')
    refresh()
  }

  function changeScope() {
    pendingStart.current = null
    setPoolState(null)
    setError('')
  }

  const perform = useCallback(async (task: () => Promise<void>) => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try { await task() }
    catch (cause) { setError(cause instanceof Error ? cause.message : '暂时无法打开练习，请重试。') }
    finally { busyRef.current = false; setBusy(false) }
  }, [])

  const startRequest = useCallback((restart: boolean) => {
    const scope = [book, kinds.join(','), units.join(','), order, restart].join('|')
    if (pendingStart.current?.scope !== scope) pendingStart.current = { scope, id: crypto.randomUUID() }
    return pendingStart.current
  }, [book, kinds, units, order])

  const start = useCallback((restart = false) => {
    void perform(async () => {
      setReviewDelay('idle')
      const request = startRequest(restart)
      const next = request.ready ?? await startPractice(owner, book, kinds, units, request.id, restart, order)
      pendingStart.current = null
      if (next.attempt) enter(next.attempt)
      else setPoolState({ exhausted: !!next.exhausted, progress: next.progress })
    })
  }, [book, kinds, units, order, owner, enter, perform, startRequest])

  useEffect(() => {
    if (reviewDelay !== 'reading') return
    const timer = window.setTimeout(() => setReviewDelay('elapsed'), 3000)
    return () => window.clearTimeout(timer)
  }, [reviewDelay])

  useEffect(() => {
    if (reviewDelay === 'elapsed' && attempt?.cells && !busy) start()
  }, [reviewDelay, attempt, busy, start])

  function resume(id: string) {
    void perform(async () => {
      const { attempt: saved } = await readAttempt(owner, id)
      if (pendingStart.current?.afterId !== saved.id) changeScope()
      setKinds(saved.kinds ?? [saved.question.kind])
      setUnits(saved.units ?? [saved.question.unit])
      setOrder(saved.order ?? 'lesson')
      enter(saved)
    })
  }

  async function submit(prepareCells: () => Promise<SpecialCell[]>) {
    if (!attempt || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setReviewDelay('reading')
    try {
      const currentId = attempt.id
      const request = startRequest(false)
      request.afterId = currentId
      const cells = await prepareCells()
      const prepared = preview.current?.afterId === currentId ? preview.current.value : undefined
      const saved = await submitPractice(owner, currentId, cells, request.id, prepared)
      request.id = saved.nextRequestId ?? request.id
      request.ready = saved.confirmed && prepared?.question ? { attempt: {
        ...saved.attempt, ...saved.confirmed, question: prepared.question, cells: null,
      } } : saved.next
      setAttempt(previous => previous?.id === currentId
        ? { ...saved.attempt, question: previous.question } : previous)
      setDirty(false)
      setPoolState(null)
      setError('')
    } catch (cause) {
      setReviewDelay('idle')
      throw cause
    } finally { busyRef.current = false; setBusy(false) }
  }

  const progress = poolState?.progress ?? attempt?.progress
  const progressLabel = progress ? `本轮已练习 ${progress.completed} / ${progress.total} 题` : '本轮进度暂不可用'
  const poolMessage = poolState && <StickerCard role="status" variant="soft" tone="warning" className="space-y-3">
    {poolState.exhausted && !attempt && <p className="font-bold">{progressLabel}</p>}
    <p>{poolState.exhausted
      ? progress && progress.completed === progress.total ? '本轮全部完成。' : '本轮已没有新题，尚未提交的题目不计入进度。'
      : '所选单元没有这些题型的题目，请调整选择。'}</p>
    <div className="flex flex-wrap gap-2">
      {attempt && <Button variant="soft" onClick={goHome}>重选练习范围</Button>}
      {poolState.exhausted && <Button disabled={busy} onClick={() => start(true)}>重新开始一轮</Button>}
    </div>
  </StickerCard>
  const backButton = <Button variant="soft" disabled={busy} onClick={() => {
    if (writing && dirty) setConfirmLeave(true)
    else goHome()
  }}>返回专项</Button>

  return <ChinesePageShell width="standard">
    <ChinesePageHeader eyebrow={attempt ? `${meta.label} · 第 ${attempt.question.unit} 单元` : meta.label}
      title={reviewing ? '家长批改' : attempt ? <span className="inline-flex flex-wrap items-center gap-2">
        {specialKindLabels[attempt.question.kind]}
        <Badge color="orange" variant="soft" radius="full" aria-live="polite">{progressLabel}</Badge>
      </span> : '专项练习'}
      action={attempt || reviewing ? backButton :
        <Button variant="soft" disabled={busy} onClick={() => { setError(''); setReviewing(true) }}>
          家长批改{overview && overview.pendingCount > 0 && <Badge color="amber" radius="full">{overview.pendingCount} 题待批</Badge>}
        </Button>}
    />
    {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
    {reviewing ? <ParentReview owner={owner} book={book} onUpdated={refresh} /> : attempt ? (
      <section className="space-y-4">
        {/* One persistent board: the answer shows in place after submitting, then the next
            question loads inside the same writing board — no dialog close/reopen per item. */}
        <PracticeBoard
          question={attempt.question}
          graded={attempt.cells !== null ? attempt : undefined}
          onSubmit={submit}
          disabled={busy}
          onDirtyChange={attempt.cells !== null ? undefined : setDirty}
        />
        {(attempt.cells !== null || reviewDelay !== 'idle') && <>
          {reviewDelay !== 'idle' && <p role="status" className="text-sm text-text-secondary">
            {reviewDelay === 'reading' ? '3 秒后自动进入下一题' : writing ? '正在保存笔迹并准备下一题…' : '正在进入下一题…'}
          </p>}
          {poolMessage || <Button size="3" disabled={busy} loading={busy} onClick={() => {
            if (reviewDelay === 'idle') start()
            else setReviewDelay('elapsed')
          }}>下一题</Button>}
        </>}
      </section>
    ) : <div className="space-y-5">
      <StickerCard className="space-y-6">
        <PracticeSelection title="选择单元" disabled={busy} selected={units}
          options={meta.units.map(unit => ({ value: unit.unit, label: unit.title.split(/[·・]/)[0] }))}
          onChange={next => { changeScope(); setUnits(next) }} />
        <PracticeSelection title="练习内容" disabled={busy} selected={kinds} options={kindOptions}
          onChange={next => { changeScope(); setKinds(next) }} />
        <fieldset disabled={busy} className="space-y-2">
          <legend className="mb-2 text-lg font-extrabold">练习顺序</legend>
          <SegmentedControl.Root size="3" value={order} aria-label="练习顺序"
            onValueChange={value => {
              if (value === 'lesson' || value === 'kind') { changeScope(); setOrder(value) }
            }}>
            <SegmentedControl.Item value="lesson" disabled={busy}>按课练习</SegmentedControl.Item>
            <SegmentedControl.Item value="kind" disabled={busy}>按题型练习</SegmentedControl.Item>
          </SegmentedControl.Root>
          <p className="text-sm text-text-secondary" aria-live="polite">
            {order === 'lesson' ? '练完一课选中的题型，再进入下一课。' : '练完所有选中课次的同一题型，再换下一种题型。'}
          </p>
        </fieldset>
        {poolMessage || <Button size="3" loading={busy} disabled={!units.length || !kinds.length || busy} onClick={() => start()}>开始练习</Button>}
      </StickerCard>
      {overviewError && <div className="flex items-center gap-2" role="alert">
        <span>{overviewError}</span><Button variant="soft" onClick={refresh}>重读记录</Button>
      </div>}
      {!!overview?.recent.length && <StickerCard className="space-y-3">
        <h2 className="text-lg font-extrabold">最近练习</h2>
        <ul className="divide-y divide-amber-100">
          {overview.recent.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <p className="font-bold">{specialKindLabels[item.question.kind]} · {item.question.title}</p>
              <p className="text-sm text-text-secondary">第 {item.question.unit} 单元 · {resultSummary(item.cells)}</p>
            </div>
            <Button variant="soft" disabled={busy} onClick={() => resume(item.id)}>{item.cells ? '看结果' : '继续练习'}</Button>
          </li>)}
        </ul>
      </StickerCard>}
    </div>}
    <AppDialog open={confirmLeave} onOpenChange={setConfirmLeave} title="离开这道题？" description="题目会保留在最近练习中。本次还未提交的笔迹将清除。">
      <div className="flex justify-end gap-3">
        <Button variant="soft" onClick={() => setConfirmLeave(false)}>继续写</Button>
        <Button onClick={goHome}>离开本题</Button>
      </div>
    </AppDialog>
  </ChinesePageShell>
}
