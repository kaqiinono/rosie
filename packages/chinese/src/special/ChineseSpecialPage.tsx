'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useImmersive } from '@rosie/core'
import { AppDialog, LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge, Button, Switch } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import { getChineseBook } from '../utils/chinese-books'
import { loadOverview, previewPractice, readAttempt, specialKindLabels, startPractice, submitPractice, type SpecialOverview } from './client'
import PracticeBoard from './PracticeBoard'
import SpecialPlanDialog from './SpecialPlanDialog'
import { chineseSpecialPlanProgressStore } from './plans'
import SpecialScopeFields from './SpecialScopeFields'
import { canPracticeSpecialScope, readSpecialScope, specialQuestionLocation, type SpecialScope, type SpecialScopeParams } from './selection'
import ParentReview from './ParentReview'
import { resultSummary } from './SpecialResult'
import { type SpecialAttempt, type SpecialCell, type SpecialStartResult, type SpecialNextPreview } from './types'

const progressNames = {
  pinyin: '看拼音写字', character: '会写字', word: '会写词', accumulation: '日积月累', poem: '古诗词',
}

export default function ChineseSpecialPage({ params }: { params?: SpecialScopeParams }) {
  const { user, bookSlug } = useChineseContext()
  const scope = readSpecialScope(bookSlug, params)
  const autoStart = params?.start === '1' && canPracticeSpecialScope(scope)
  return user ? <PracticePage key={JSON.stringify([user.id, scope, autoStart])} owner={user.id} initialScope={scope} autoStart={autoStart} /> :
    <ChinesePageShell><p role="status">正在读取账号…</p></ChinesePageShell>
}

function PracticePage({ owner, initialScope, autoStart }: { owner: string; initialScope: SpecialScope; autoStart: boolean }) {
  const [scope, setScope] = useState(initialScope)
  const { book } = scope
  const meta = getChineseBook(book)!
  const autoAdvanceKey = `rosie:chinese:special:auto-advance:${owner}`
  const [autoAdvance, setAutoAdvance] = useState(() => {
    try {
      return localStorage.getItem(autoAdvanceKey) !== 'off'
    } catch {
      return true
    }
  })
  const [planDialogOpen, setPlanDialogOpen] = useState(false)
  const [planSaved, setPlanSaved] = useState(false)
  const createPlanButton = useRef<HTMLButtonElement>(null)
  const [overview, setOverview] = useState<SpecialOverview | null>(null)
  const [overviewError, setOverviewError] = useState('')
  const [revision, setRevision] = useState(0)
  const [reviewing, setReviewing] = useState(false)
  const [attempt, setAttempt] = useState<SpecialAttempt | null>(null)
  const [reviewDelay, setReviewDelay] = useState<'idle' | 'reading' | 'paused' | 'elapsed'>('idle')
  const [dirty, setDirty] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [poolState, setPoolState] = useState<{ exhausted: boolean; progress?: SpecialAttempt['progress'] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [openingPlan, setOpeningPlan] = useState(autoStart)
  const autoStartConsumed = useRef(false)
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
    setPlanSaved(false)
    setPoolState(null)
    setError('')
  }

  function changeAutoAdvance(enabled: boolean) {
    setAutoAdvance(enabled)
    try {
      localStorage.setItem(autoAdvanceKey, enabled ? 'on' : 'off')
    } catch {
      // Keep the current setting usable when browser storage is unavailable.
    }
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
    const key = JSON.stringify([scope.book, scope.units, scope.kinds, scope.order, scope.lessonKeys, restart])
    if (pendingStart.current?.scope !== key) pendingStart.current = { scope: key, id: crypto.randomUUID() }
    return pendingStart.current
  }, [scope])

  const start = useCallback((restart = false, resumePending = false) => {
    return perform(async () => {
      setReviewDelay('idle')
      const request = startRequest(restart)
      const next = request.ready ?? await startPractice(owner, scope, request.id, restart, resumePending)
      if (restart) chineseSpecialPlanProgressStore.invalidate(owner)
      pendingStart.current = null
      if (next.attempt) enter(next.attempt)
      else setPoolState({ exhausted: !!next.exhausted, progress: next.progress })
    })
  }, [scope, owner, enter, perform, startRequest])

  useEffect(() => {
    if (!autoStart || autoStartConsumed.current) return
    autoStartConsumed.current = true
    void start(false, true).finally(() => setOpeningPlan(false))
  }, [autoStart, start])

  useEffect(() => {
    if (!autoAdvance || reviewDelay !== 'reading') return
    const timer = window.setTimeout(() => {
      setReviewDelay(current => current === 'reading' ? 'elapsed' : current)
    }, 3000)
    return () => window.clearTimeout(timer)
  }, [autoAdvance, reviewDelay])

  useEffect(() => {
    if (autoAdvance && reviewDelay === 'elapsed' && attempt?.cells && !busy) void start()
  }, [autoAdvance, reviewDelay, attempt, busy, start])

  function resume(id: string) {
    void perform(async () => {
      const { attempt: saved } = await readAttempt(owner, id)
      if (pendingStart.current?.afterId !== saved.id) changeScope()
      setScope({
        book,
        kinds: saved.kinds ?? [saved.question.kind],
        units: saved.units ?? [saved.question.unit],
        lessonKeys: saved.lessonKeys,
        order: saved.order ?? 'lesson',
      })
      enter(saved)
    })
  }

  async function submit(prepareCells: () => Promise<SpecialCell[]>) {
    if (!attempt || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setReviewDelay(autoAdvance ? 'reading' : 'paused')
    try {
      const currentId = attempt.id
      const request = startRequest(false)
      request.afterId = currentId
      const cells = await prepareCells()
      const prepared = preview.current?.afterId === currentId ? preview.current.value : undefined
      const saved = await submitPractice(owner, currentId, cells, request.id, prepared)
      chineseSpecialPlanProgressStore.invalidate(owner)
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

  if (openingPlan) {
    return <ChinesePageShell><div className="relative min-h-64"><LoadingOverlay visible placement="content" /></div></ChinesePageShell>
  }

  const progress = poolState?.progress ?? attempt?.progress
  const progressLabel = progress ? `本轮已练习 ${progress.completed} / ${progress.total} 题` : '本轮进度暂不可用'
  const counts = progress?.byKind
  const breakdown = counts && <span role="group" className="flex flex-wrap items-center gap-1.5" aria-label="各题型已练习题数和总题数">
    {scope.kinds.map(kind => {
      const current = kind === attempt?.question.kind
      const count = counts[kind]
      return <Badge key={kind} color={current ? 'orange' : 'gray'} variant={current ? 'solid' : 'soft'}
        radius="full" size="2" aria-current={current ? 'true' : undefined}>
        {progressNames[kind]} <span className="tabular-nums">{count?.completed ?? 0} / {count?.total ?? 0}</span>
      </Badge>
    })}
  </span>
  const poolMessage = poolState && <StickerCard role="status" variant="soft" tone="warning" className="space-y-3">
    {poolState.exhausted && !attempt && <p className="font-bold">{progressLabel}</p>}
    {!attempt && breakdown}
    <p>{poolState.exhausted
      ? progress && progress.completed === progress.total ? '本轮全部完成。' : '本轮已没有新题，尚未提交的题目不计入进度。'
      : '所选范围没有这些题型的题目，请调整选择。'}</p>
    <div className="flex flex-wrap gap-2">
      {attempt && <Button variant="soft" onClick={goHome}>重选练习范围</Button>}
      {poolState.exhausted && <Button disabled={busy} onClick={() => start(true)}>重新开始一轮</Button>}
    </div>
  </StickerCard>
  const backButton = <Button variant="soft" disabled={busy} onClick={() => {
    if (writing && dirty) setConfirmLeave(true)
    else goHome()
  }}>返回专项</Button>
  const reviewStatus = reviewDelay === 'reading' ? '3 秒后自动进入下一题'
    : reviewDelay === 'paused' ? (writing ? '正在保存笔迹…' : autoAdvance ? '已暂停自动切题' : null)
    : reviewDelay === 'elapsed' ? (writing ? '正在保存笔迹并准备下一题…' : '正在进入下一题…')
    : null
  const reviewFooter = poolMessage || (
    <div className="flex flex-wrap items-center gap-2 border-t border-kid-line pt-3">
      {reviewStatus && <p role="status" className="text-sm text-text-secondary">{reviewStatus}</p>}
      <div className="ml-auto">
        <Button size="3" color="orange" disabled={busy || writing} loading={busy} onClick={() => void start()}>
          下一题
        </Button>
      </div>
    </div>
  )

  return <ChinesePageShell width="standard">
    <ChinesePageHeader eyebrow={attempt ? <>
      {meta.label} · {specialQuestionLocation(book, attempt.question)}
      {scope.units.length > 1 && <span> · 本轮第 {scope.units.join('、')} 单元</span>}
    </> : meta.label}
      description={attempt && breakdown}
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
          onCompare={() => setReviewDelay(current =>
            current === 'reading' || current === 'elapsed' ? 'paused' : current
          )}
          reviewFooter={reviewFooter}
        />
      </section>
    ) : <div className="space-y-5">
      <StickerCard className="space-y-6">
        <SpecialScopeFields scope={scope} disabled={busy} onChange={next => {
          changeScope()
          setScope(next)
        }} />
        <label className="flex min-h-11 items-center justify-between gap-3 border-t border-kid-line pt-3">
          <span className="space-y-1">
            <span className="block text-base font-extrabold" id="special-auto-advance-label">自动切题</span>
            <span className="text-text-secondary block text-sm" id="special-auto-advance-description">
              {autoAdvance ? '答案显示 3 秒且保存成功后自动进入下一题。' : '提交后停留在答案对照页，点「下一题」继续。'}
            </span>
          </span>
          <Switch size="2" color="orange" checked={autoAdvance} onCheckedChange={changeAutoAdvance} disabled={busy}
            aria-labelledby="special-auto-advance-label" aria-describedby="special-auto-advance-description" />
        </label>
        {poolMessage}
        <div className="flex flex-wrap items-center gap-2">
          {!poolMessage && <Button size="3" loading={busy} disabled={!canPracticeSpecialScope(scope) || busy}
            onClick={() => void start(false, autoStart)}>开始练习</Button>}
          <Button ref={createPlanButton} size="3" variant="soft" disabled={!canPracticeSpecialScope(scope) || busy}
            onClick={() => { setPlanSaved(false); setPlanDialogOpen(true) }}>创建专项练习计划</Button>
        </div>
        {planSaved && <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-text-secondary">专项练习计划已保存。</p>
          <Button asChild size="2" variant="soft"><Link href="/setting/plans/chinese">查看计划</Link></Button>
        </div>}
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
              <p className="text-sm text-text-secondary">{specialQuestionLocation(book, item.question)} · {resultSummary(item.cells)}</p>
            </div>
            <Button variant="soft" disabled={busy} onClick={() => resume(item.id)}>{item.cells ? '看结果' : '继续练习'}</Button>
          </li>)}
        </ul>
      </StickerCard>}
    </div>}
    {planDialogOpen && <SpecialPlanDialog owner={owner} fixedScope={scope} returnFocusRef={createPlanButton}
      onClose={() => setPlanDialogOpen(false)} onSaved={() => {
        setPlanDialogOpen(false)
        setPlanSaved(true)
      }} />}
    <AppDialog open={confirmLeave} onOpenChange={setConfirmLeave} title="离开这道题？" description="题目会保留在最近练习中。本次还未提交的笔迹将清除。">
      <div className="flex justify-end gap-3">
        <Button variant="soft" onClick={() => setConfirmLeave(false)}>继续写</Button>
        <Button onClick={goHome}>离开本题</Button>
      </div>
    </AppDialog>
  </ChinesePageShell>
}
