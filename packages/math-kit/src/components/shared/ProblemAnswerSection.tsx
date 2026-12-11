'use client'

import type { ReactNode } from 'react'
import type { AnswerCheckResult, Problem } from '@rosie/core'
import NumericAnswerPanel from '@rosie/math-kit/components/shared/NumericAnswerPanel'
import VerticalDigitPuzzlePanel from '@rosie/math-kit/components/shared/VerticalDigitPuzzlePanel'
import ScratchPadCustomAnswerWidget from '@rosie/math-kit/components/shared/ScratchPad/ScratchPadCustomAnswerWidget'
import {
  useClaimAnswerActions,
  useClaimSolutionToggle,
} from '@rosie/math-kit/components/shared/QuestionLayout'
import { getProblemAnswerMode } from '@rosie/math-kit/utils/problem-answer-mode'

type ProblemAnswerSectionProps = {
  problem: Problem
  answer: string
  onAnswerChange: (value: string) => void
  feedback: AnswerCheckResult | null
  onSubmit: (input: unknown) => void
  onCheck: () => void
  onStateChange: () => void
  buttonClassName?: string
  tip?: ReactNode
  puzzleWrapperClassName?: string
  /** Shown after 检查答案 / under custom widgets (e.g. 不会). */
  trailingActions?: ReactNode
}

export default function ProblemAnswerSection({
  problem,
  answer,
  onAnswerChange,
  feedback,
  onSubmit,
  onCheck,
  onStateChange,
  buttonClassName = 'bg-sky-600 shadow-sticker-sm',
  tip,
  puzzleWrapperClassName = 'rounded-xl border border-sky-100 bg-white p-3 sm:p-4',
  trailingActions,
}: ProblemAnswerSectionProps) {
  const answerMode = getProblemAnswerMode(problem)
  const verticalPuzzle = problem.verticalPuzzle
  // Custom widgets have no 检查答案 row — claim toggle under the widget.
  // Numeric modes: NumericAnswerPanel claims beside 检查答案.
  const solutionToggle = useClaimSolutionToggle(answerMode === 'custom-widget' || answerMode === 'self-assessment')
  const sharedTrailingActions = useClaimAnswerActions()
  const effectiveTrailingActions = trailingActions ?? sharedTrailingActions

  if (answerMode === 'self-assessment') {
    return (
      <>
        {tip}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-text-secondary">先在草稿纸上完成，再对照题解自评。</p>
          {solutionToggle}
        </div>
      </>
    )
  }

  if (answerMode === 'custom-widget') {
    return (
      <>
        {tip}
        <div className={puzzleWrapperClassName}>
          <ScratchPadCustomAnswerWidget
            problem={problem}
            onSubmit={onSubmit}
            onStateChange={onStateChange}
            feedback={feedback}
          />
        </div>
        {effectiveTrailingActions || solutionToggle ? (
          <div className="mt-2 flex flex-wrap items-center justify-end gap-2">
            {effectiveTrailingActions}
            {solutionToggle}
          </div>
        ) : null}
      </>
    )
  }

  if (answerMode === 'readonly-puzzle-numeric' && verticalPuzzle) {
    return (
      <>
        {tip}
        {!problem.figureNode && (
          <div className={puzzleWrapperClassName}>
            <VerticalDigitPuzzlePanel spec={verticalPuzzle} embedded onSubmit={() => {}} />
          </div>
        )}
        <NumericAnswerPanel
          problem={problem}
          answer={answer}
          onAnswerChange={onAnswerChange}
          onCheck={onCheck}
          feedback={feedback}
          buttonClassName={buttonClassName}
          trailingActions={effectiveTrailingActions}
        />
      </>
    )
  }

  return (
    <>
      {tip}
      <NumericAnswerPanel
        problem={problem}
        answer={answer}
        onAnswerChange={onAnswerChange}
        onCheck={onCheck}
        feedback={feedback}
        buttonClassName={buttonClassName}
        trailingActions={effectiveTrailingActions}
      />
    </>
  )
}
