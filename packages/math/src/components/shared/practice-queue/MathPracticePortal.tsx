'use client'

import { useCallback, useRef, useState } from 'react'
import { useStarHud } from '@rosie/rewards'
import { useHydrated } from '@rosie/core'
import { createPortal } from 'react-dom'
import type {
  PracticeQueueItem,
  PracticeQueuePhase,
} from '@rosie/math-kit/utils/practice-queue-types'
import type { PracticeQueueStartOpts } from '@rosie/math-kit/utils/practice-queue-types'
import type { DeferCurrentResult } from '@rosie/math-kit/components/shared/practice-queue/practice-queue-context'
import { MathCompanion, reportMathResult } from '@rosie/math-kit/components/shared/MathCompanion'
import PracticeProblemBody from './PracticeProblemBody'
import PracticeCelebration from '@rosie/math-kit/components/shared/practice-queue/PracticeCelebration'
import ScratchPadSession from '@rosie/math-kit/components/shared/ScratchPad/ScratchPadSession'
import { ArrowIcon, BookOpen, Check } from '@rosie/ui'
import { Button, IconButton, Theme } from '@rosie/ui/themes'

type Props = {
  planPractice: boolean
  items: PracticeQueueItem[]
  currentIndex: number
  phase: PracticeQueuePhase
  sessionCorrect: number
  immersive: boolean
  title: string
  returnHref: string
  onExit: () => void
  onStash?: () => void
  onAnswerCorrect: () => void | Promise<void>
  onAnswerWrong: () => void
  onAdvance: () => void
  onDeferCurrent: () => DeferCurrentResult
  onRestart: () => void
  onToggleImmersive: () => void
  onSetImmersive: (value: boolean) => void
  checkRemaining?: PracticeQueueStartOpts['checkRemaining']
}

function PlanHeader({
  title,
  position,
  total,
  sessionCorrect,
  immersive,
  onLeave,
  onDefer,
  onCloseScratch,
}: {
  title: string
  position: number
  total: number
  sessionCorrect: number
  immersive: boolean
  onLeave: () => void
  onDefer?: () => void
  onCloseScratch: () => void
}) {
  // Snapshots only store the total correct count. Never guess which positions were skipped.
  const showSteps = immersive && total <= 12 && sessionCorrect === position - 1
  return (
    <header
      className={immersive
        ? 'shrink-0 border-b-[3px] border-amber-600/50 bg-white pb-2.5'
        : 'border-kid-line shrink-0 border-b-2 bg-white pb-2.5'}
      style={{ paddingTop: 'max(10px, env(safe-area-inset-top))' }}
    >
      <div className={immersive
        ? 'flex items-center justify-between gap-1 px-2 sm:gap-3 sm:px-4 lg:grid lg:grid-cols-[1fr_minmax(0,2.4fr)_1fr] lg:px-6'
        : 'mx-auto flex max-w-[1248px] items-center justify-between gap-2 px-3 sm:gap-5 sm:px-6'}>
        <Button
          type="button"
          variant={immersive ? 'soft' : 'outline'}
          data-soft-outline={immersive ? 'none' : undefined}
          color="indigo"
          size={{ initial: '2', sm: '3' }}
          className="min-h-11 shrink-0 justify-self-start"
          onClick={onLeave}
          aria-label={onDefer ? '暂存进度并退出练习' : '返回'}
        >
          <ArrowIcon className="hidden rotate-180 sm:block" size={18} />
          {onDefer ? '暂存退出' : '返回'}
        </Button>
        <div className={immersive ? 'min-w-0 flex-1 text-center' : 'min-w-0 flex-1 text-center sm:max-w-[520px]'}>
          <div className="flex flex-col items-center justify-center gap-x-4 gap-y-0.5 sm:flex-row">
            <h1 className={immersive
              ? 'text-text-primary max-w-full min-w-0 truncate text-sm font-bold sm:text-xl xl:text-2xl'
              : 'text-text-primary max-w-full min-w-0 truncate text-base font-bold sm:text-xl'}>{title}</h1>
            {showSteps ? (
              <div
                role="progressbar"
                aria-label="练习进度"
                aria-valuenow={position}
                aria-valuemax={total}
                aria-valuetext={`第 ${position} / ${total} 题，已对 ${sessionCorrect} 题`}
                className="text-text-primary flex shrink-0 items-center gap-4 text-sm font-bold whitespace-nowrap tabular-nums sm:text-lg xl:text-xl"
              >
                <span aria-hidden="true" className="hidden items-center gap-1 md:flex lg:gap-1.5 xl:gap-2">
                  {Array.from({ length: total }, (_, i) => {
                    if (i < sessionCorrect) return (
                      <Check
                        key={i}
                        strokeWidth={3}
                        className="motion-safe:animate-pop-in size-4 rounded-full bg-emerald-600 p-0.5 text-white lg:size-5 xl:size-7 xl:p-1"
                      />
                    )
                    if (i + 1 === position) return (
                      <span key={i} className="grid size-6 place-items-center rounded-full bg-indigo-600 text-sm text-white lg:size-7 xl:size-8 xl:text-lg">
                        {position}
                      </span>
                    )
                    return <span key={i} className="bg-border-light size-4 rounded-full lg:size-5 xl:size-7" />
                  })}
                </span>
                <span>{position} / {total}</span>
              </div>
            ) : onDefer && (
              <div className="text-text-secondary flex shrink-0 items-center gap-1.5 text-xs font-bold whitespace-nowrap tabular-nums sm:gap-4 sm:text-base">
                <span><span className="hidden sm:inline">第 </span>{position} / {total} 题</span>
                <span className="flex items-center gap-1">
                  <Check aria-hidden="true" size={16} className="hidden rounded-full bg-emerald-600 p-0.5 text-white sm:block" strokeWidth={3} />
                  <span>已对 {sessionCorrect}<span className="hidden sm:inline"> 题</span></span>
                </span>
              </div>
            )}
          </div>
          {onDefer && !showSteps && (
            <div
              role="progressbar"
              aria-label="练习进度"
              aria-valuenow={position}
              aria-valuemax={total}
              className="bg-border-light mt-1.5 h-2 overflow-hidden rounded-full"
            >
              <div
                className="h-full rounded-full bg-indigo-600 transition-[width] duration-300 motion-reduce:transition-none"
                style={{ width: `${(position / total) * 100}%` }}
              />
            </div>
          )}
        </div>
        {onDefer && (
          <div className="flex shrink-0 items-center justify-self-end gap-2">
            <Button
              type="button"
              variant="soft"
              data-soft-outline={immersive ? 'none' : undefined}
              color="indigo"
              size={{ initial: '2', sm: '3' }}
              className="min-h-11"
              onClick={onDefer}
              title="移到本次练习队尾"
              aria-label="稍后再做"
            >
              稍后再做
              <ArrowIcon size={18} className="hidden sm:block" />
            </Button>
            {immersive && (
              <IconButton
                type="button"
                aria-label="返回详情答题"
                title="返回详情答题"
                color="gray"
                variant="outline"
                radius="full"
                size="3"
                className="min-h-11 min-w-11"
                onClick={onCloseScratch}
              >
                <BookOpen size={20} aria-hidden="true" />
              </IconButton>
            )}
          </div>
        )}
      </div>
    </header>
  )
}

export default function MathPracticePortal({
  planPractice,
  items,
  currentIndex,
  phase,
  sessionCorrect,
  immersive,
  title,
  returnHref,
  onExit,
  onStash,
  onAnswerCorrect,
  onAnswerWrong,
  onAdvance,
  onDeferCurrent,
  onRestart,
  onToggleImmersive,
  onSetImmersive,
  checkRemaining,
}: Props) {
  const mounted = useHydrated()
  const { awardStars } = useStarHud()
  const [confirmedSuns, setConfirmedSuns] = useState(0)
  const handleRewardConfirmed = useCallback(() => setConfirmedSuns(n => n + 1), [])
  const current = items[currentIndex]
  const assignment = current?.planAssignment
  const currentIdentity = assignment
    ? `${assignment.planStart}::${assignment.assignmentId}`
    : current?.problem.id ?? 'none'
  const total = items.length
  const progressPct = total > 0 ? Math.min(100, ((currentIndex + 1) / total) * 100) : 0
  const [deferMessage, setDeferMessage] = useState<string | null>(null)
  const closeScratchRef = useRef<(() => void) | null>(null)
  // Review only this assignment. Keep the saved scratch-page preference for the next one.
  const [reviewIdentity, setReviewIdentity] = useState<string | null>(null)
  const reviewing = planPractice && immersive && phase === 'answering' && reviewIdentity === currentIdentity
  if (reviewIdentity !== null && !reviewing) setReviewIdentity(null)
  const showScratch = immersive && phase === 'answering' && !!current && !reviewing

  const handleWrong = useCallback(() => {
    onAnswerWrong()
  }, [onAnswerWrong])

  const handleScratchDontKnow = useCallback(() => {
    handleWrong()
    setReviewIdentity(currentIdentity)
  }, [currentIdentity, handleWrong])

  const handleCorrect = useCallback(() => {
    setDeferMessage(null)
    void Promise.resolve(onAnswerCorrect()).catch(() => {
      setDeferMessage('进度保存失败，请联网后再点一次继续')
    })
  }, [onAnswerCorrect])

  const handleAdvance = useCallback(() => {
    onAdvance()
  }, [onAdvance])

  const deferCurrent = useCallback(() => {
    const result = onDeferCurrent()
    setDeferMessage(result === 'moved' ? '已移到本次练习队尾' : '其他题已完成，请继续完成这道题')
    window.setTimeout(() => setDeferMessage(null), 2200)
  }, [onDeferCurrent])

  const header = planPractice ? (
    <PlanHeader
      title={title}
      position={currentIndex + 1}
      total={total}
      sessionCorrect={sessionCorrect}
      immersive={showScratch}
      onLeave={phase === 'answering' && onStash ? onStash : onExit}
      onDefer={phase === 'answering' && current ? deferCurrent : undefined}
      onCloseScratch={() => {
        if (closeScratchRef.current) closeScratchRef.current()
        else onSetImmersive(false)
      }}
    />
  ) : (
      <header
        className="border-kid-line relative z-20 flex shrink-0 flex-col gap-2 border-b bg-white px-4 py-3"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-2">
          <IconButton
            type="button"
            onClick={onExit}
            title="退出练习"
            variant="soft"
            color="gray"
            size="3"
            className="w-9 shrink-0"
          >
            ✕
          </IconButton>
          {phase === 'answering' && onStash && (
            <Button
              type="button"
              onClick={onStash}
              title="暂存进度并返回"
              variant="soft"
              color="amber"
              size="1"
              className="shrink-0"
            >
              💾 暂存
            </Button>
          )}
          <div className="min-w-0 flex-1">
            <div className="text-text-primary truncate text-[14px] font-extrabold">{title}</div>
            {phase === 'answering' && total > 0 && (
              <div className="text-text-muted text-[11px] font-medium">
                第 {currentIndex + 1} / {total} 题 · 已对 {sessionCorrect} 题
              </div>
            )}
          </div>
          {phase === 'answering' && current && (
            <>
              <Button
                type="button"
                onClick={deferCurrent}
                title="移到本次练习队尾"
                variant="soft"
                color="amber"
                size="1"
                className="shrink-0"
              >
                ⏭ 稍后再做
              </Button>
              {immersive && (
                <Button
                  type="button"
                  onClick={onToggleImmersive}
                  title="返回详情答题"
                  variant="soft"
                  color="gray"
                  size="1"
                  className="shrink-0"
                >
                  📄 详情
                </Button>
              )}
            </>
          )}
        </div>
        {phase === 'answering' && total > 0 && (
          <div className="relative h-2 overflow-hidden rounded-full bg-slate-100">
            <div
              className="bg-app-blue absolute inset-y-0 left-0 rounded-full transition-[width] duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        )}
      </header>
  )

  const shell = (
    <div className={`fixed inset-0 z-[200] flex flex-col pt-[var(--app-top-inset,0px)] ${planPractice ? 'bg-kid-paper' : 'bg-[#f8fafc]'}`}>
      {header}
      {items.length > 0 && <MathCompanion problem={(current ?? items[items.length-1]).problem}
        summary={phase === 'celebration'} silent={showScratch} />}

      {deferMessage && (
        <div className="shadow-sticker pointer-events-none fixed top-20 left-1/2 z-[230] -translate-x-1/2 rounded-full bg-amber-800 px-4 py-2 text-[12px] font-bold text-white">
          {deferMessage}
        </div>
      )}

      <main className={`relative min-h-0 flex-1 ${phase === 'celebration' ? 'overflow-y-auto' : 'overflow-hidden'}`}>
        {phase === 'celebration' ? (
          <PracticeCelebration
            confirmedSuns={confirmedSuns}
            total={total}
            sessionCorrect={sessionCorrect}
            title={title}
            returnHref={returnHref}
            onExit={onExit}
            onRestart={onRestart}
            checkRemaining={checkRemaining}
          />
        ) : showScratch ? (
          <ScratchPadSession
            key={`immersive-${currentIdentity}`}
            items={items.map((it) => ({ problem: it.problem, section: it.section }))}
            controlledIndex={currentIndex}
            mode="practice"
            disableEdgeNav
            embedded
            planPractice={planPractice}
            closeRef={planPractice ? closeScratchRef : undefined}
            onSolve={(id,attemptId) => {
              reportMathResult(id,true)
              if (attemptId) void awardStars('blue',1,{ operationId:'math:attempt:'+attemptId })
                .then(confirmed => { if (confirmed) handleRewardConfirmed() })
            }}
            onAnswerCorrect={handleCorrect}
            onWrong={id => { reportMathResult(id,false); handleWrong() }}
            onDontKnow={planPractice ? handleScratchDontKnow : undefined}
            onClose={() => {
              // 保存草稿后返回详情答题，整场练习仍由顶栏退出。
              onSetImmersive(false)
            }}
          />
        ) : current ? (
          <div
            key={planPractice ? currentIdentity : undefined}
            className={planPractice
              ? 'h-full overflow-y-auto overscroll-contain px-3 pt-3 pb-[max(24px,env(safe-area-inset-bottom))] sm:px-6 sm:pt-5'
              : 'h-full overflow-y-auto px-4 py-5'}
          >
            <div className={planPractice ? 'mx-auto max-w-[1200px]' : 'mx-auto max-w-[700px]'}>
              <PracticeProblemBody
                key={currentIdentity}
                planPractice={planPractice}
                initialDontKnowUsed={reviewing}
                item={current}
                onAnswerCorrect={handleCorrect}
                onAnswerWrong={handleWrong}
                onRewardConfirmed={handleRewardConfirmed}
                onAdvance={handleAdvance}
                onOpenScratch={reviewing ? undefined : () => onSetImmersive(true)}
                isLast={currentIndex >= total - 1}
              />
            </div>
          </div>
        ) : null}
      </main>
    </div>
  )

  if (!mounted) return null
  // The portal is outside the root Theme's DOM subtree. Restore its inherited tokens here.
  return createPortal(
    <Theme asChild hasBackground={false}>{shell}</Theme>,
    document.body,
  )
}
