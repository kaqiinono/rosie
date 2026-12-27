'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { AnswerCheckResult, Problem } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { checkProblemAnswer } from '@rosie/math-kit/utils/check-problem-answer'
import {
  getProblemAnswerMode,
  isCustomAnswerWidget,
} from '@rosie/math-kit/utils/problem-answer-mode'
import VerticalDigitPuzzlePanel from '@rosie/math-kit/components/shared/VerticalDigitPuzzlePanel'
import NumericAnswerPanel from '@rosie/math-kit/components/shared/NumericAnswerPanel'
import ScratchPadCustomAnswerWidget from './ScratchPadCustomAnswerWidget'

type ScratchPadAnswerPanelProps = {
  problem: Problem
  mode: 'practice' | 'quiz'
  planPractice?: boolean
  onDontKnow?: () => Promise<void>
  onOpenDetails?: () => void
  initialAnswer?: unknown
  onAnswerDraftChange: (snapshot: unknown) => void
  onSubmitResult?: (correct: boolean, snapshot: unknown) => void | Promise<void>
  /** @deprecated 按钮外观由 Radix Button 统一提供，该参数不再生效，仅为兼容调用方保留。 */
  buttonClassName?: string
  /** 答题区导出容器（由浮层顶栏「加入画布」使用） */
  exportHostRef?: RefObject<HTMLDivElement | null>
  /** 竖式键盘固定底栏槽位；`undefined` 表示键盘跟网格内联 */
  padSlot?: HTMLElement | null
}

export default function ScratchPadAnswerPanel({
  problem,
  mode,
  planPractice = false,
  onDontKnow,
  onOpenDetails,
  initialAnswer,
  onAnswerDraftChange,
  onSubmitResult,
  buttonClassName,
  exportHostRef: exportHostRefProp,
  padSlot,
}: ScratchPadAnswerPanelProps) {
  const answerMode = getProblemAnswerMode(problem)
  const internalExportRef = useRef<HTMLDivElement>(null)
  const exportHostRef = exportHostRefProp ?? internalExportRef
  // The session owns this draft across collapse/reopen. Only user edits write it back.
  const answer = typeof initialAnswer === 'string' || typeof initialAnswer === 'number'
    ? String(initialAnswer)
    : ''
  const [interactiveState, setInteractiveState] = useState<unknown>(undefined)
  const [interactiveTouched, setInteractiveTouched] = useState(false)
  const [feedback, setFeedback] = useState<AnswerCheckResult | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const submittingRef = useRef(false)

  useEffect(() => {
    if (!isCustomAnswerWidget(problem)) return
    setFeedback(null)
    setInteractiveState(initialAnswer)
    setInteractiveTouched(initialAnswer != null)
  }, [initialAnswer, problem])

  const handleNumericChange = (next: string) => {
    if (submittingRef.current) return
    setFeedback(null)
    onAnswerDraftChange(next)
  }

  const recordInteractive = useCallback(
    (state: unknown) => {
      setInteractiveState(state)
      setInteractiveTouched(true)
      onAnswerDraftChange(state)
    },
    [onAnswerDraftChange],
  )

  const runCheck = useCallback(
    async (input: unknown) => {
      if (mode === 'quiz' || submittingRef.current) return
      const result = checkProblemAnswer(problem, input)
      if (!result.message && !result.ok) return
      if (!onSubmitResult) {
        setFeedback(result)
        return
      }
      submittingRef.current = true
      setSubmitting(true)
      if (result.ok) setFeedback(result)
      try {
        await onSubmitResult(result.ok, input)
        setFeedback(result)
      } catch {
        setFeedback({ ok: false, message: '记录失败，请稍后重试' })
      } finally {
        submittingRef.current = false
        setSubmitting(false)
      }
    },
    [mode, problem, onSubmitResult],
  )

  const handleCheck = useCallback(() => {
    runCheck(isCustomAnswerWidget(problem) ? interactiveState : answer)
  }, [runCheck, problem, interactiveState, answer])

  const handleWidgetSubmit = useCallback(
    (state: unknown) => {
      recordInteractive(state)
      runCheck(state)
    },
    [recordInteractive, runCheck],
  )

  const handleDontKnow = async () => {
    if (!onDontKnow || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    try {
      await onDontKnow()
    } catch {
      setFeedback({ ok: false, message: '记录失败，请稍后重试' })
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }

  const dontKnow = planPractice && onDontKnow && !feedback?.ok ? (
    <Button
      type="button"
      radius="full"
      variant="soft"
      color="indigo"
      size={{ initial: '2', sm: '3', xl: '4' }}
      className="min-h-12"
      disabled={submitting}
      onClick={handleDontKnow}
    >
      不会做
    </Button>
  ) : null

  if (answerMode === 'self-assessment') {
    return planPractice && onOpenDetails ? (
      <Button type="button" className="mt-4 min-h-12" color="indigo" size="3" onClick={onOpenDetails}>
        返回题目自评
      </Button>
    ) : null
  }

  if (answerMode === 'custom-widget') {
    const hasBuiltInCheck = Boolean(problem.verticalPuzzle)
    return (
      <div className="border-kid-line mt-3 border-t pt-3">
        <div className="mb-2 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
          作答
        </div>
        <div
          className={
            mode === 'quiz'
              ? undefined
              : 'border-kid-line overflow-x-auto rounded-lg border-2 bg-slate-50/60 p-2'
          }
        >
          <ScratchPadCustomAnswerWidget
            problem={problem}
            initialState={interactiveState ?? initialAnswer}
            feedback={mode === 'practice' ? feedback : null}
            exportHostRef={exportHostRef}
            padSlot={padSlot}
            onStateChange={recordInteractive}
            onSubmit={handleWidgetSubmit}
            disabled={submitting}
            deferGrading={mode === 'quiz'}
          />
        </div>
        {mode === 'practice' && !hasBuiltInCheck && (
          <Button
            type="button"
            size="2"
            radius="full"
            variant="solid"
            color="indigo"
            className="mt-2 w-full"
            loading={submitting}
            onClick={handleCheck}
            disabled={!interactiveTouched || submitting}
          >
            {submitting ? '记录中…' : '检查答案'}
          </Button>
        )}
        {dontKnow && <div className="mt-2 grid">{dontKnow}</div>}
        {mode === 'quiz' && interactiveTouched && (
          <p className="mt-2 text-[11px] font-medium text-indigo-600">已记录作答，交卷后批阅</p>
        )}
        {feedback?.message && !problem.verticalPuzzle && (
          <p className={`mt-2 text-[12px] ${feedback.ok ? 'text-emerald-600' : 'text-rose-600'}`}>
            {feedback.message}
          </p>
        )}
      </div>
    )
  }

  return (
    <div className={planPractice ? 'plan-scratch-answers' : 'border-kid-line mt-3 border-t pt-3'}>
      {answerMode === 'readonly-puzzle-numeric' && problem.verticalPuzzle && !problem.figureNode && (
        <>
          <div className="mb-2 text-[11px] font-bold tracking-wide text-slate-400 uppercase">
            竖式
          </div>
          <VerticalDigitPuzzlePanel
            spec={problem.verticalPuzzle}
            embedded
            exportGridRef={exportHostRef}
            onSubmit={() => {}}
          />
        </>
      )}
      <NumericAnswerPanel
        problem={problem}
        planScratch={planPractice}
        locked={submitting}
        trailingActions={dontKnow}
        answer={answer}
        onAnswerChange={handleNumericChange}
        onCheck={mode === 'practice' ? handleCheck : undefined}
        feedback={mode === 'practice' ? feedback : null}
        buttonClassName={buttonClassName}
      />
      {mode === 'quiz' && answer.trim() !== '' && (
        <p className="mt-1 text-[11px] font-medium text-indigo-600">已记录作答，交卷后批阅</p>
      )}
    </div>
  )
}
