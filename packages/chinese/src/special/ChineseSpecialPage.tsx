'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useImmersive } from '@rosie/core'
import { AppDialog, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import { getChineseBook, type ChineseBookSlug } from '../utils/chinese-books'
import { speakChinese } from '../utils/speak-chinese'
import type { SpecialKind } from './bank'
import { loadOverview, readAttempt, specialKindLabels, startPractice, submitPractice, type SpecialOverview } from './client'
import PracticeBoard from './PracticeBoard'
import ParentReview from './ParentReview'
import SpecialResult, { resultSummary } from './SpecialResult'
import type { SpecialAttempt, SpecialCell } from './types'

export default function ChineseSpecialPage() {
  const { user, bookSlug } = useChineseContext()
  return user ? <PracticePage key={`${user.id}-${bookSlug}`} owner={user.id} book={bookSlug} /> :
    <ChinesePageShell><p role="status">正在读取账号…</p></ChinesePageShell>
}

function PracticePage({ owner, book }: { owner: string; book: ChineseBookSlug }) {
  const meta = getChineseBook(book)!
  const [units, setUnits] = useState<number[]>([meta.units[0].unit])
  const [kind, setKind] = useState<SpecialKind>('pinyin')
  const [overview, setOverview] = useState<SpecialOverview | null>(null)
  const [overviewError, setOverviewError] = useState('')
  const [revision, setRevision] = useState(0)
  const [reviewing, setReviewing] = useState(false)
  const [attempt, setAttempt] = useState<SpecialAttempt | null>(null)
  const [showWord, setShowWord] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [poolState, setPoolState] = useState<'empty' | 'exhausted' | null>(null)
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const pendingStart = useRef<{ scope: string; id: string } | null>(null)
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

  const writing = !!attempt && attempt.cells === null && !showWord
  const { setIsImmersive } = useImmersive()
  useEffect(() => {
    if (!writing) return
    setIsImmersive(true)
    return () => setIsImmersive(false)
  }, [writing, setIsImmersive])

  function enter(next: SpecialAttempt) {
    setAttempt(next)
    setDirty(false)
    setShowWord(next.cells === null && next.question.kind === 'word')
    setPoolState(null)
    setError('')
  }

  function goHome() {
    setAttempt(null)
    setDirty(false)
    setShowWord(false)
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

  async function perform(task: () => Promise<void>) {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setError('')
    try { await task() }
    catch (cause) { setError(cause instanceof Error ? cause.message : '暂时无法打开练习，请重试。') }
    finally { busyRef.current = false; setBusy(false) }
  }

  async function openNext(restart: boolean, completed?: SpecialAttempt) {
    const scope = [book, kind, units.join(','), restart].join('|')
    if (pendingStart.current?.scope !== scope) pendingStart.current = { scope, id: crypto.randomUUID() }
    const next = await startPractice(owner, book, kind, units, pendingStart.current.id, restart)
    pendingStart.current = null
    if (next.attempt) enter(next.attempt)
    else {
      if (completed) enter(completed)
      setPoolState(next.exhausted ? 'exhausted' : 'empty')
    }
  }

  function start(restart = false) {
    void perform(async () => {
      await openNext(restart)
      refresh()
    })
  }

  function resume(id: string) {
    void perform(async () => {
      const { attempt: saved } = await readAttempt(owner, id)
      changeScope()
      setKind(saved.question.kind)
      setUnits(saved.units ?? [saved.question.unit])
      enter(saved)
    })
  }

  async function submit(cells: SpecialCell[]) {
    if (!attempt || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      const current = attempt
      // 看拼音写字逐题推进：把「取下一题」合并进提交请求，少一次串行往返
      const nextPayload = current.question.kind === 'pinyin'
        ? (() => {
            const scope = [book, kind, units.join(','), false].join('|')
            if (pendingStart.current?.scope !== scope) pendingStart.current = { scope, id: crypto.randomUUID() }
            return { book, kind, units, requestId: pendingStart.current.id, restart: false }
          })()
        : undefined
      const saved = await submitPractice(owner, current.id, cells, nextPayload)
      if (saved.next) {
        pendingStart.current = null
        if (saved.next.attempt) enter(saved.next.attempt)
        else { enter(saved.attempt); setPoolState(saved.next.exhausted ? 'exhausted' : 'empty') }
      } else if (nextPayload) {
        try {
          await openNext(false, saved.attempt)
        } catch {
          enter(saved.attempt)
          setError('本题已保存。下一题暂时未能打开，点「再练一题」重试。')
        }
      } else {
        enter(saved.attempt)
      }
      refresh()
    } finally { busyRef.current = false; setBusy(false) }
  }

  const poolMessage = poolState && <StickerCard role="status" variant="soft" tone="warning" className="space-y-3">
    <p>{poolState === 'exhausted' ? '所选单元的这一轮已经练完。' : '所选单元暂时没有这类题目。'}</p>
    <div className="flex flex-wrap gap-2">
      {attempt && <Button variant="soft" onClick={goHome}>重选单元</Button>}
      {poolState === 'exhausted' && <Button disabled={busy} onClick={() => start(true)}>重新开始一轮</Button>}
    </div>
  </StickerCard>
  const backButton = <Button variant="soft" disabled={busy} onClick={() => {
    if (writing && dirty) setConfirmLeave(true)
    else goHome()
  }}>返回专项</Button>

  return <ChinesePageShell width="standard">
    <ChinesePageHeader eyebrow={attempt ? `${meta.label} · 第 ${attempt.question.unit} 单元` : meta.label}
      title={reviewing ? '家长批改' : attempt ? specialKindLabels[attempt.question.kind] : '专项练习'}
      action={attempt || reviewing ? backButton :
        <Button variant="soft" disabled={busy} onClick={() => { setError(''); setReviewing(true) }}>
          家长批改{overview && overview.pendingCount > 0 && <Badge color="amber" radius="full">{overview.pendingCount} 题待批</Badge>}
        </Button>}
    />
    {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
    {reviewing ? <ParentReview owner={owner} book={book} onUpdated={refresh} /> : attempt ? (
      <section className="space-y-4">
        {!writing && <p className="text-sm font-bold text-text-secondary">{attempt.question.title}</p>}
        {attempt.cells !== null ? <>
          <SpecialResult key={attempt.id} attempt={attempt} />
          {poolMessage || <Button size="3" disabled={busy} loading={busy} onClick={() => start()}>再练一题</Button>}
        </> : showWord ? (
          <StickerCard tone="paper" className="space-y-5 text-center">
            <h2 className="text-base font-bold">记住这个词</h2>
            <p className="text-4xl font-black tracking-widest">{attempt.question.answer}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button size="3" variant="soft" onClick={() => speakChinese(attempt.question.answer)}>听读音</Button>
              <Button size="3" onClick={() => setShowWord(false)}>遮住词语，开始写</Button>
            </div>
          </StickerCard>
        ) : <PracticeBoard key={attempt.id} question={attempt.question} onSubmit={submit} disabled={busy} onDirtyChange={setDirty} />}
      </section>
    ) : <div className="space-y-5">
      <StickerCard className="space-y-6">
        <fieldset disabled={busy}>
          <legend className="mb-3 text-lg font-extrabold">选择单元 <span className="text-sm font-normal text-text-secondary">可多选</span></legend>
          <div className="flex flex-wrap gap-2">
            {meta.units.map(unit => (
              <Button key={unit.unit} size="3" aria-pressed={units.includes(unit.unit)} variant={units.includes(unit.unit) ? 'solid' : 'soft'} onClick={() => {
                changeScope()
                setUnits(current => current.includes(unit.unit) ? current.filter(value => value !== unit.unit) : [...current, unit.unit].sort((a, b) => a - b))
              }}>{unit.title.split(/[·・]/)[0]}</Button>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={busy}>
          <legend className="mb-3 text-lg font-extrabold">练习内容</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(specialKindLabels) as SpecialKind[]).map(value => <Button key={value} size="3" variant={kind === value ? 'solid' : 'soft'}
              aria-pressed={kind === value} onClick={() => { changeScope(); setKind(value) }}>{specialKindLabels[value]}</Button>)}
          </div>
        </fieldset>
        {poolMessage || <Button size="3" loading={busy} disabled={!units.length || busy} onClick={() => start()}>开始练习</Button>}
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
