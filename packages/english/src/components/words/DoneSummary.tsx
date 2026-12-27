'use client'

import type { ReactNode } from 'react'
import { PracticePetReward, PracticeScore } from '@rosie/ui'

interface DoneSummaryProps {
  score: number
  total: number
  /** Full Tailwind gradient classes for the score number, e.g. "from-[#d97706] to-[#f59e0b]". */
  scoreColorClass: string
  /** Optional star reward line above the detail line. */
  starsEarned?: number
  detailLine: ReactNode
  masteredCount?: number
  wordsCount: number
  actions: ReactNode
  fullWidth?: boolean
}

export default function DoneSummary({
  score,
  total,
  scoreColorClass,
  starsEarned,
  detailLine,
  masteredCount,
  wordsCount,
  actions,
  fullWidth = false,
}: DoneSummaryProps) {
  const pct = total ? Math.round((score / total) * 100) : 0
  const emoji = pct >= 90 ? '🏆' : pct >= 70 ? '🎉' : pct >= 50 ? '👍' : '💪'
  const msg = pct >= 90 ? '完美！' : pct >= 70 ? '太棒了！' : pct >= 50 ? '不错哦！' : '继续加油！'

  return (
    <div className={`px-5 py-10 text-center ${fullWidth ? 'w-full min-w-0' : 'mx-auto max-w-[500px]'}`}>
      <div className="mb-3.5 text-[3.5rem]">{emoji}</div>
      <div className={`font-fredoka mb-1.5 text-[3rem] ${scoreColorClass}`}>
        {score} / {total}
      </div>
      <PracticeScore correct={score} graded={total} showRate={false} />
      <div className="mb-2.5 text-[.9rem] font-bold text-[var(--wm-text-dim)]">{msg}</div>
      <PracticePetReward talent={total > 0 && score === total} subject="english" amount={starsEarned ?? 0} />
      <div className="mb-2 text-[0.875rem] leading-loose text-[var(--wm-text-dim)]">
        {detailLine}
      </div>
      {masteredCount !== undefined && <div className="mb-5 text-[1rem] font-bold text-[#4ade80]">
        本次练习：{masteredCount}/{wordsCount} 个单词已掌握 🦋
      </div>}
      <div className="flex flex-wrap justify-center gap-2.5">{actions}</div>
    </div>
  )
}
