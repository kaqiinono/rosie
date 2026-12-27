'use client'

import type { FeedbackKind } from './FeedbackOverlay'

export default function QuestionFeedbackHint({
  feedback,
  revealAnswer,
}: {
  feedback: FeedbackKind
  revealAnswer: string | null
}) {
  if (feedback === 'correct') return <span className="text-emerald-200">答对了 ✓</span>
  if (feedback === 'retry') return <span className="text-amber-200">再想想</span>
  if (feedback === 'wrong') {
    return <span className="text-rose-200">答案是 <strong className="tabular-nums">{revealAnswer}</strong></span>
  }
  return null
}
