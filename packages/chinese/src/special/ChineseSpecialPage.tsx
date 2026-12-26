'use client'

import { FavoriteButton } from '../favorites/FavoriteButton'
import { specialFavorite } from '../favorites/questions'

import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useImmersive } from '@rosie/core'
import { AppDialog, ArrowIcon, ChevronDown, LearningIcon, LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge, Button, IconButton, Progress, Switch } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { ChineseHomeHero, ChinesePageHeader, ChinesePageShell } from '../components/ChinesePageLayout'
import { getChineseBook } from '../utils/chinese-books'
import { WritingOptionsButton } from '../writing-options'
import { useFormalHistory } from '../final-review/useFormalHistory'
import type { SectionKey } from '../final-review/sections'
import { loadOverview, readAttempt, specialKindLabels, type SpecialOverview } from './client'
import type { DraftStatus } from './writingSession'
import PracticeBoard, { ChoiceProgress } from './PracticeBoard'
import ChoiceBoard from './ChoiceBoard'
import SpecialPlanDialog from './SpecialPlanDialog'
import { useSpecialRequests } from './useSpecialRequests'
import { useChoiceQueue } from './useChoiceQueue'
import SpecialScopeFields, { StartPracticeButton, type ReviewMode } from './SpecialScopeFields'
import { canPracticeSpecialScope, readSpecialScope, specialQuestionLocation, specialUnitLabel, type SpecialScope, type SpecialScopeParams } from './selection'
import ParentReview from './ParentReview'
import { StudentReviews } from '../final-review/ParentReviews'
import { resultSummary } from './SpecialResult'
import type { SpecialAttempt, SpecialCell } from './types'

const progressNames = {
  pinyin: '看拼音写字', character: '会写字', radical: '部首', 'stroke-order': '笔顺',
  word: '会写词', extension: '拓展词', accumulation: '日积月累', poem: '古诗词',
}

const ReviewControls = dynamic(() => import('../final-review/ReviewControls'), {
  loading: () => <p role="status">正在读取题目…</p>,
})

function selectionSummary({ units, lessonKeys, kinds }: SpecialScope) {
  if (!units.length) return '请至少选一个单元'
  if (lessonKeys?.length === 0) return '请至少选一课'
  if (!kinds.length) return '请至少选一种练习内容'
  const range = lessonKeys ? `${lessonKeys.length} 课`
    : units.length === 1 ? specialUnitLabel(units[0]) : `${units.length} 个单元`
  const content = kinds.length === 1 ? specialKindLabels[kinds[0]] : `${kinds.length} 种题型`
  return `${range} · ${content}`
}

export default function ChineseSpecialPage({ params, dailyWords }: { params?: SpecialScopeParams; dailyWords?: string[][] }) {
  const { user, bookSlug } = useChineseContext()
  const scope = readSpecialScope(bookSlug, params)
  const resumeId = bookSlug === 'g2a' && typeof params?.resume === 'string' ? params.resume : undefined
  const autoStart = params?.start === '1' && canPracticeSpecialScope(scope)
  return user ? <PracticePage key={JSON.stringify([user.id, scope, autoStart, resumeId])} resumeId={resumeId}
    owner={user.id} initialScope={scope} autoStart={autoStart} dailyWords={dailyWords} /> :
    <ChinesePageShell><p role="status">正在读取账号…</p></ChinesePageShell>
}

function PracticePage({ owner, initialScope, autoStart, resumeId, dailyWords }: {
  owner: string; initialScope: SpecialScope; autoStart: boolean; resumeId?: string; dailyWords?: string[][]
}) {
  const router = useRouter()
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
  const [mode, setMode] = useState<ReviewMode>('formal')
  const [selectedSections, setSelectedSections] = useState<SectionKey[]>([])
  const [overviewError, setOverviewError] = useState('')
  const [revision, setRevision] = useState(0)
  const [reviewing, setReviewing] = useState(false)
  const [attempt, setAttempt] = useState<SpecialAttempt | null>(null)
  const [progressOpen, setProgressOpen] = useState(false)
  const progressId = useId()
  const [reviewDelay, setReviewDelay] = useState<'idle' | 'reading' | 'paused' | 'elapsed'>('idle')
  const [pausedId, setPausedId] = useState<string>()
  const [draftStatus, setDraftStatus] = useState<DraftStatus>('empty')
  const [dirty, setDirty] = useState(false)
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [poolState, setPoolState] = useState<{ exhausted: boolean; progress?: SpecialAttempt['progress'] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [openingPlan, setOpeningPlan] = useState(autoStart || !!resumeId)
  const autoStartConsumed = useRef(false)
  const busyRef = useRef(false)
  const requests = useSpecialRequests(owner, scope, attempt)
  const { reserve, save, clearReservation, reservedAfter } = requests
  const [error, setError] = useState('')
  const refresh = useCallback(() => setRevision(value => value + 1), [])

  const showRecent = book === 'g2a' && !attempt && !reviewing && !openingPlan
  const history = useFormalHistory(showRecent ? owner : '', revision)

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
  const practicing = writing || reviewDelay !== 'idle' || (!!attempt && busy)
  const { setIsImmersive } = useImmersive()
  useEffect(() => {
    if (!practicing) return
    setIsImmersive(true)
    return () => setIsImmersive(false)
  }, [practicing, setIsImmersive])

  const enter = useCallback((next: SpecialAttempt) => {
    setPausedId(undefined)
    setMode('formal')
    setDraftStatus('empty')
    setAttempt(next)
    setProgressOpen(false)
    setReviewDelay('idle')
    setDirty(false)
    setPoolState(null)
    setError('')
  }, [])

  const choices = useChoiceQueue(requests, setAttempt, enter, message => {
    setReviewDelay('idle')
    setError(message)
  })
  const { advance: advanceChoice, failure: saveFailure } = choices
  const leavingDisabled = busy || (choices.saving && !choices.failure)
  const reviewMs = attempt?.question.choice && attempt.cells?.[0]?.outcome === 'correct' ? 800 : 3000
  const upcoming = attempt?.upcoming?.[0]?.question

  function goHome() {
    if (choices.failure) choices.discard()
    if (book === 'g2a' && !reviewing && (autoStart || resumeId)) {
      router.replace('/chinese/g2a/special')
      return
    }
    // A fresh start must respect submissions made on other devices since the preview.
    clearReservation()
    setPausedId(writing && !choices.failure && !scope.recitation ? attempt?.id : undefined)
    if (scope.recitation) setScope(initialScope)
    setAttempt(null)
    setReviewDelay('idle')
    setDirty(false)
    setReviewing(false)
    setConfirmLeave(false)
    setPoolState(null)
    setError('')
    refresh()
  }

  const changeScope = useCallback(() => {
    setPausedId(undefined)
    clearReservation()
    setPlanSaved(false)
    setPoolState(null)
    setError('')
  }, [clearReservation])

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

  const start = useCallback((restart = false, resumePending = false) => {
    return perform(async () => {
      setReviewDelay('idle')
      const next = await reserve(restart, resumePending)
      if (next.attempt) {
        if (restart && next.attempt.skipPracticed === false) {
          setScope(current => ({ ...current, skipPracticed: false }))
        }
        enter(next.attempt)
      } else setPoolState({ exhausted: !!next.exhausted, progress: next.progress })
    })
  }, [enter, perform, reserve])

  useEffect(() => {
    if (!autoAdvance || reviewDelay !== 'reading') return
    const timer = window.setTimeout(() => {
      setReviewDelay(current => current === 'reading' ? 'elapsed' : current)
    }, reviewMs)
    return () => window.clearTimeout(timer)
  }, [autoAdvance, reviewDelay, reviewMs])

  useEffect(() => {
    if (reviewDelay !== 'elapsed' || !attempt?.cells || busy || saveFailure) return
    if (attempt.question.choice && advanceChoice(attempt) !== 'saved') return
    void start()
  }, [reviewDelay, attempt, busy, saveFailure, advanceChoice, start])

  const resume = useCallback((id: string) => {
    return perform(async () => {
      const { attempt: saved } = await readAttempt(owner, id)
      if (saved.book !== book) throw new Error('请选择本册的练习记录。')
      if (!reservedAfter(saved.id)) changeScope()
      setScope({
        book,
        kinds: saved.kinds ?? [saved.question.kind],
        units: saved.units ?? [saved.question.unit],
        lessonKeys: saved.lessonKeys,
        recitation: saved.recitation,
        order: saved.order ?? 'lesson',
        skipPracticed: saved.skipPracticed !== false,
      })
      enter(saved)
    })
  }, [owner, book, enter, perform, reservedAfter, changeScope])

  useEffect(() => {
    if ((!autoStart && !resumeId) || autoStartConsumed.current) return
    autoStartConsumed.current = true
    if (resumeId) void resume(resumeId).finally(() => setOpeningPlan(false))
    else void start(false, true).finally(() => setOpeningPlan(false))
  }, [autoStart, start, resumeId, resume])

  async function submit(prepareCells: () => Promise<SpecialCell[]>) {
    if (!attempt || busyRef.current) return
    busyRef.current = true
    setBusy(true)
    setReviewDelay(autoAdvance ? 'reading' : 'paused')
    try {
      const { attempt: saved, grading } = await save(attempt, prepareCells)
      setAttempt(previous => previous?.id === attempt.id ? saved : previous)
      void grading.then(cells => {
        if (!cells) return
        setAttempt(previous => previous?.id === saved.id ? { ...previous, cells } : previous)
        refresh()
      })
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
  const skipPracticed = scope.skipPracticed !== false
  const period = skipPracticed ? '本轮' : '本次'
  const progressLabel = progress ? `${period}已练习 ${progress.completed} / ${progress.total} 题` : `${period}进度暂不可用`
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
      ? progress && progress.completed === progress.total ? `${period}全部完成。` : `${period}已没有新题，尚未提交的题目不计入进度。`
      : '所选范围没有这些题型的题目，请调整选择。'}</p>
    <div className="flex flex-wrap gap-2">
      {attempt && <Button variant="soft" onClick={goHome}>重选练习范围</Button>}
      {poolState.exhausted && <Button disabled={busy} onClick={() => start(true)}>{skipPracticed ? '重新开始一轮' : '再练一次'}</Button>}
    </div>
  </StickerCard>
  function leavePractice() {
    if (choices.failure || (writing && (dirty || draftStatus !== 'empty'))) setConfirmLeave(true)
    else goHome()
  }
  const location = attempt && <>
    {meta.label} · {specialQuestionLocation(book, attempt.question)}
    {scope.units.length > 1 && <span> · {period}第 {scope.units.join('、')} 单元</span>}
  </>
  function pauseReview() {
    setReviewDelay(current => current === 'reading' || current === 'elapsed' ? 'paused' : current)
  }
  const saving = attempt?.question.choice ? '正在保存答案' : '正在保存笔迹'
  const reviewStatus = choices.failure ? '等待重新保存'
    : reviewDelay === 'reading' ? `${reviewMs / 1000} 秒后自动进入下一题`
    : reviewDelay === 'paused' ? (writing || choices.saving ? saving + '…' : autoAdvance ? '已暂停自动切题' : null)
    : reviewDelay === 'elapsed' ? (writing || choices.saving ? saving + '并准备下一题…' : '正在进入下一题…')
    : null
  const reviewFooter = poolMessage || (
    <div className="flex flex-wrap items-center gap-2 border-t border-kid-line pt-3">
      {reviewStatus && <p role="status" className="text-sm text-text-secondary">{reviewStatus}</p>}
      <div className="ml-auto">
        <Button size="3" color="orange" disabled={busy || writing || !!choices.failure} loading={busy}
          onClick={() => attempt?.question.choice ? setReviewDelay('elapsed') : void start()}>
          下一题
        </Button>
      </div>
    </div>
  )

  const lastId = pausedId ?? history.resumeId
  const lastQuestion = overview?.recent.find(item => item.id === lastId)?.question
  const recent = !!overview?.recent.length && !attempt && !reviewing && (
    <ul className="divide-y divide-kid-line">
      {overview.recent.map(item => <li key={item.id} className="flex items-center justify-between gap-3 py-3 last:pb-0">
        <div className="min-w-0 space-y-1">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 font-bold">
            <Badge color={item.cells ? 'gray' : 'orange'} radius="full">{specialKindLabels[item.question.kind]}</Badge>
            {item.question.title}
          </p>
          <p className="text-sm text-text-secondary">{specialQuestionLocation(book, item.question)} · {item.question.choice
            ? `「${item.question.answer}」· ${!item.cells ? '未提交' : item.cells[0].outcome === 'correct' ? '正确' : '有误'}`
            : resultSummary(item.cells, item.question)}</p>
        </div>
        <Button color="orange" variant={item.cells ? 'surface' : 'soft'} className="min-h-11"
          disabled={busy} onClick={() => resume(item.id)}>{item.cells ? '看结果' : '继续练习'}</Button>
      </li>)}
    </ul>
  )

  return <ChinesePageShell width="standard" className={attempt ? 'max-md:py-3' : undefined}>
    {attempt && <header className="mx-auto mb-3 max-w-xl md:hidden">
      <div className="flex items-center gap-3">
        <IconButton type="button" size="4" color="orange" variant="soft" radius="full"
          aria-label="返回专项" disabled={leavingDisabled} onClick={leavePractice}>
          <ArrowIcon className="rotate-180" size={21} />
        </IconButton>
        <h1 className="text-xl font-black text-text-primary">{progressNames[attempt.question.kind]}</h1>
        <div className="relative ml-auto shrink-0">
          <Button type="button" color="orange" variant="ghost" size="4" aria-expanded={progressOpen}
            aria-controls={progressId} aria-label={`${progressLabel}，${progressOpen ? '收起' : '展开'}练习详情`}
            onClick={() => setProgressOpen(open => !open)}>
            <span className="flex min-h-11 items-center gap-1 pb-2 text-sm font-bold tabular-nums" aria-live="polite">
              {progress ? `${period} ${progress.completed} / ${progress.total}` : '练习详情'}
              <ChevronDown size={16} aria-hidden="true" className={progressOpen ? 'rotate-180' : undefined} />
            </span>
          </Button>
          {progress && <div className="pointer-events-none absolute inset-x-0 bottom-0">
            <Progress value={progress.total ? progress.completed / progress.total * 100 : 0}
              color="orange" variant="soft" size="2" radius="full" aria-label={progressLabel} />
          </div>}
        </div>
      </div>
      <div id={progressId} hidden={!progressOpen} className="mt-2 space-y-2">
        <p className="text-sm font-semibold text-text-secondary">{location}</p>
        {breakdown ?? <p className="text-sm text-text-secondary">{progressLabel}</p>}
      </div>
    </header>}
    {attempt || reviewing ? <ChinesePageHeader className={attempt ? 'max-md:hidden' : undefined} eyebrow={location ?? meta.label}
      description={attempt && breakdown}
      title={!reviewing && attempt ? <span className="inline-flex flex-wrap items-center gap-2">
        {specialKindLabels[attempt.question.kind]}
        <Badge color="orange" variant="soft" radius="full" aria-live="polite">{progressLabel}</Badge>
      </span> : '家长批改'}
      action={<Button variant="soft" disabled={leavingDisabled} onClick={leavePractice}>返回专项</Button>}
    /> : <div className="mb-5">
      <ChineseHomeHero title="专项练习" eyebrow={meta.label}>
        <div className="flex flex-wrap items-center gap-2">
          {book === 'g2a' && <WritingOptionsButton />}
          <Button variant="surface" color="orange" className="min-h-11" disabled={busy}
            onClick={() => { setError(''); setReviewing(true) }}>
            <LearningIcon name="learn" /> 家长批改
          </Button>
          {book === 'g2a' && <StudentReviews owner={owner} source="all" onUpdated={refresh} />}
          {!!overview?.pendingCount && <Badge color="orange" radius="full" size="2">{overview.pendingCount} 题待批</Badge>}
        </div>
      </ChineseHomeHero>
    </div>}
    {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
    {choices.failure && <div role="alert" className="mx-auto mb-3 flex max-w-xl items-center justify-between gap-2">
      <span className="text-rose-700">{choices.failure}</span>
      <Button color="orange" onClick={() => void choices.retry()}>重新保存</Button>
    </div>}
    {reviewing ? <ParentReview owner={owner} book={book} onUpdated={refresh} /> : attempt ? (
      <section className="space-y-4">
        <div className="flex justify-end"><FavoriteButton question={specialFavorite(book, attempt)} /></div>
        {attempt.question.choice ? <ChoiceBoard key={attempt.id} char={attempt.question.answer}
          reviewMs={reviewDelay === 'reading' ? reviewMs : undefined}
          nextStrokeChar={upcoming?.kind === 'stroke-order' ? upcoming.answer : undefined}
          choice={attempt.question.choice} saved={attempt.cells?.[0]?.selection} disabled={busy || !!choices.failure}
          onSubmit={selection => {
            setReviewDelay(autoAdvance ? 'reading' : 'paused')
            setError('')
            choices.pick(attempt, selection)
          }} onCompare={pauseReview} footer={reviewFooter} /> : <PracticeBoard
          target={{ owner, id: attempt.id, draft: attempt.draft }}
          onDraftStatus={setDraftStatus}
          question={attempt.question}
          graded={attempt.cells !== null ? attempt : undefined}
          onSubmit={submit}
          disabled={busy}
          onDirtyChange={attempt.cells !== null ? undefined : setDirty}
          onCompare={pauseReview}
          reviewFooter={reviewFooter}
        />}
        {attempt.question.choice && writing && !choices.saving && <ChoiceProgress key={attempt.id}
          question={attempt.question} target={{ owner, id: attempt.id, draft: attempt.draft }}
          disabled={busy || !!choices.failure} />}
      </section>
    ) : <div className="space-y-5">
      {showRecent && (recent || lastId) && <StickerCard as="section" size="sm" className="flex flex-wrap items-center gap-3">
        <div className="min-w-32 flex-1">
          <h2 className="flex items-center gap-2 font-extrabold"><LearningIcon name="focus" size={22} /> 最近练习</h2>
          <p className="mt-1 text-sm text-text-secondary">
            {lastQuestion ? specialQuestionLocation(book, lastQuestion) + ' · ' + specialKindLabels[lastQuestion.kind]
              : !history.loading && !history.error && `已交 ${history.completed} 题`}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {recent && <AppDialog title="最近练习" presentation="bottom-drawer"
            trigger={<Button color="gray" variant="soft" disabled={busy}>查看记录</Button>}>{recent}</AppDialog>}
          {lastId && !(pausedId && mode === 'formal') && <Button color="orange" size="3" disabled={busy}
            onClick={() => resume(lastId)}>继续手写</Button>}
        </div>
      </StickerCard>}
      {showRecent && history.error && <p role="alert" className="flex items-center gap-2 text-red-800">
        {history.error}<Button variant="soft" color="red" onClick={history.retry}>重新读取</Button>
      </p>}
      <SpecialScopeFields scope={scope} disabled={busy} review={book === 'g2a' ? {
        mode, sections: selectedSections,
        onSelect: (next, sections) => {
          setMode(next)
          setSelectedSections(sections)
        },
        controls: mode !== 'formal' && <ReviewControls key={mode} mode={mode} userId={owner}
          dailyWords={dailyWords} scope={scope} selected={selectedSections} history={history} disabled={busy}
          onSharedProgress={() => { changeScope(); refresh() }} />,
      } : undefined} onChange={next => {
        changeScope()
        setScope(next)
      }} pageFooter={mode === 'formal' ? <>
        <label className="flex min-h-11 items-center justify-between gap-3 border-t border-kid-line pt-3">
          <span className="space-y-1">
            <span className="block text-base font-extrabold" id="special-auto-advance-label">自动切题</span>
            <span className="text-text-secondary block text-sm" id="special-auto-advance-description">
              {autoAdvance ? book === 'g2a' ? '选择题答对后 0.8 秒切题，答错后 3 秒切题。书写题显示 3 秒并保存后切题。'
                : '答案显示 3 秒且保存成功后自动进入下一题。' : '提交后停留在答案对照页，点「下一题」继续。'}
            </span>
          </span>
          <Switch size="2" color="orange" checked={autoAdvance} onCheckedChange={changeAutoAdvance} disabled={busy}
            aria-labelledby="special-auto-advance-label" aria-describedby="special-auto-advance-description" />
        </label>
        <p className="text-sm text-text-secondary">
          默写先在本机识别。需要补认时，仅发送相关字格的笔迹图给智谱，不附题目或答案。无法确认的字留给家长批改。
        </p>
        {poolMessage}
        <div className="grid gap-3 border-t border-kid-line pt-4">
          <p role="status" className="text-center text-sm font-bold text-orange-800">{selectionSummary(scope)}</p>
          {!poolMessage && <StartPracticeButton loading={busy} disabled={!canPracticeSpecialScope(scope) || busy}
            resume={!!pausedId} onClick={() => pausedId ? resume(pausedId) : void start()} />}
          <Button ref={createPlanButton} size="3" color="orange" variant="soft" className="min-h-11"
            disabled={!canPracticeSpecialScope(scope) || busy} onClick={() => { setPlanSaved(false); setPlanDialogOpen(true) }}>
            <LearningIcon name="plan" /> 创建专项练习计划
          </Button>
        </div>
        {planSaved && <div className="flex flex-wrap items-center gap-2">
          <p role="status" className="text-sm text-text-secondary">专项练习计划已保存。</p>
          <Button asChild size="2" variant="soft"><Link href="/setting/plans/chinese">查看计划</Link></Button>
        </div>}
      </> : null} />
      {overviewError && <div className="flex items-center gap-2" role="alert">
        <span>{overviewError}</span><Button variant="soft" onClick={refresh}>重读记录</Button>
      </div>}
      {book !== 'g2a' && recent && <StickerCard as="section">
        <h2 className="mb-2 flex items-center gap-2 text-lg font-extrabold">
          <LearningIcon name="focus" size={24} /> 最近练习
        </h2>
        {recent}
      </StickerCard>}
    </div>}
    {planDialogOpen && <SpecialPlanDialog owner={owner} fixedScope={scope} returnFocusRef={createPlanButton}
      onClose={() => setPlanDialogOpen(false)} onSaved={() => {
        setPlanDialogOpen(false)
        setPlanSaved(true)
      }} />}
    <AppDialog open={confirmLeave} onOpenChange={setConfirmLeave} title="离开这道题？"
      description={choices.failure ? '还有答案未保存，离开后会丢失。'
        : draftStatus === 'synced' ? '进度已暂存，下次打开同一计划将从本题继续。'
        : draftStatus === 'saving' ? '正在暂存到云端。要换设备的话，请等到显示「已暂存」再离开。'
        : draftStatus === 'local' || draftStatus === 'failed' ? '最新笔迹已保存在本机。想换设备继续写，请先返回点「暂存」。'
        : draftStatus === 'unsaved' || draftStatus === 'conflict' ? '离开后可能丢失当前笔迹，请先确认保存状态。'
        : '可以从最近练习重新打开这道题。'}>
      <div className="flex justify-end gap-3">
        <Button variant="soft" onClick={() => setConfirmLeave(false)}>{choices.failure ? '留下重试' : '继续写'}</Button>
        <Button onClick={goHome}>离开本题</Button>
      </div>
    </AppDialog>
  </ChinesePageShell>
}
