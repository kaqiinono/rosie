'use client'

import type { ReactNode } from 'react'
import { Button } from '@rosie/ui/themes'
import type { FeedbackKind } from './FeedbackOverlay'
import QuestionFeedbackHint from './QuestionFeedbackHint'

type Props = {
  onExit: () => void
  exitLabel: string
  onStash?: () => void
  companion?: ReactNode
  modeSwitch?: ReactNode
  showTimer: boolean
  remainingSec: number | null
  bonusSec: number | null
  timerOvertime: boolean
  idx: number
  planned: number
  total: number
  tag?: string
  onContinue?: () => void
  feedback: FeedbackKind
  revealAnswer: string | null
}

function formatTimer(s: number) {
  const neg = s < 0
  const abs = Math.abs(s)
  const m = Math.floor(abs / 60)
  const r = abs % 60
  return `${neg ? '-' : ''}${m}:${String(r).padStart(2, '0')}`
}

export default function CalcSessionStatusBar({
  onExit,
  exitLabel,
  onStash,
  companion,
  modeSwitch,
  showTimer,
  remainingSec,
  bonusSec,
  timerOvertime,
  idx,
  planned,
  total,
  tag,
  feedback,
  onContinue,
  revealAnswer,
}: Props) {
  const makeup = idx >= planned
  const progress = planned > 0 ? Math.min(100, (idx / planned) * 100) : 0
  const hasHint = feedback === 'correct' || feedback === 'wrong' || feedback === 'retry'

  return (
    <header className="calc-session-bar">
      <div className="calc-session-tools">
        <div className="flex flex-wrap items-center gap-1">
          <Button type="button" onClick={onExit} variant="ghost" size="2" color="gray" highContrast
            className="m-0 min-h-11 min-w-11">
            {exitLabel}
          </Button>
          {companion}
          {showTimer && (
            <div className="flex flex-col items-center whitespace-nowrap leading-tight tabular-nums sm:flex-row sm:gap-1">
              <span role="timer" aria-label="剩余时间" className={timerOvertime ? 'text-rose-200' : 'text-slate-300'}>
                {remainingSec === null ? '∞' : formatTimer(remainingSec)}
              </span>
              {bonusSec !== null && (
                <span className="text-xs font-bold text-violet-200">+{bonusSec}秒</span>
              )}
            </div>
          )}
        </div>
        <div className="calc-session-position min-w-0 text-center leading-tight" aria-live="polite">
          {hasHint ? (
            <QuestionFeedbackHint feedback={feedback} revealAnswer={revealAnswer} />
          ) : (
            <>
              {makeup ? (
                <span>补练 {idx - planned + 1} / {total - planned}</span>
              ) : (
                <span>{idx + 1} / {planned}</span>
              )}
              {tag && !makeup && <span className="ml-2 text-xs text-[#b8b2da]">{tag}</span>}
            </>
          )}
        </div>
        <div className="flex items-center justify-end gap-1">
          {onContinue ? (
            <Button type="button" color="teal" size="2" onClick={onContinue}>
              {idx + 1 === total ? '继续' : '下一题'}
            </Button>
          ) : modeSwitch}
          {onStash && (
            <Button type="button" onClick={onStash} variant="ghost" size="2" color="gray"
              highContrast className="m-0 min-h-11 min-w-11">
              暂存
            </Button>
          )}
        </div>
      </div>
      <div role="progressbar" aria-label="练习进度" aria-valuenow={Math.round(progress)}
        className="h-[3px] overflow-hidden rounded-full bg-[#2b3345]">
        <div className="h-full rounded-full bg-[#a59acf]" style={{ width: `${progress}%` }} />
      </div>
    </header>
  )
}
