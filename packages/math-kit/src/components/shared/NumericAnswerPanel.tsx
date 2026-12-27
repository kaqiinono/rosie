'use client'

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { CircleCheck, Keyboard } from 'lucide-react'
import clsx from 'clsx'
import type { AnswerCheckResult, Problem } from '@rosie/core'
import { Badge, Button, TextField } from '@rosie/ui/themes'
import { isCompleteNumber, isNumberDraft, isNumericAnswerComplete } from '../../utils/numeric-entry'
import NumberPad from './NumberPad'
import NumberPadField from './NumberPadField'
import { useClaimAnswerActions, useClaimSolutionToggle } from './QuestionLayout'
import { useProblemWorkspaceRuntime } from './ProblemWorkspaceRuntime'

type NumericPrompt = Pick<Problem, 'id' | 'text' | 'finalQ' | 'finalUnit' | 'answerLabels' | 'additionalQuestions'>
  & Partial<Pick<Problem, 'finalAns' | 'selfAssessment' | 'checkAnswer'>>

interface NumericAnswerPanelProps {
  problem: NumericPrompt
  answer: string
  onAnswerChange: (value: string) => void
  onCheck?: () => void
  /** Server-graded callers control the pending state without supplying local feedback. */
  submitting?: boolean
  checkLabel?: string
  feedback: AnswerCheckResult | null
  /** @deprecated 按钮外观由 Radix Button 统一提供，该参数不再生效，仅为兼容调用方保留。 */
  buttonClassName?: string
  /** Extra actions after 检查答案 (e.g. 不会); 查看题解 still comes from QuestionLayout. */
  trailingActions?: ReactNode
  planScratch?: boolean
  locked?: boolean
}

function repeatsQuestion(problem: NumericPrompt) {
  const normalize = (text: string) =>
    text.replace(/<\/?(?:p|br|strong|em|b|i|u|span)\b[^>]*>|&nbsp;|\s/gi, '').replace(/[？?。]+$/, '')
  const prompt = normalize(problem.finalQ)
  return prompt.length > 0 && normalize(problem.text).endsWith(prompt)
}

export default function NumericAnswerPanel({
  problem,
  answer,
  onAnswerChange,
  onCheck,
  submitting,
  checkLabel = '检查答案',
  feedback,
  trailingActions,
  planScratch = false,
  locked = false,
}: NumericAnswerPanelProps) {
  const runtime = useProblemWorkspaceRuntime()
  const planPractice = planScratch || runtime?.planPractice === true
  const reviewing = planPractice && runtime?.dontKnowUsed
  const fields = useRef<HTMLDivElement>(null)
  const contextToggle = useClaimSolutionToggle(true)
  // Some lessons render this panel directly, without ProblemAnswerSection.
  const fallbackActions = useClaimAnswerActions(planPractice && trailingActions == null)
  const actions = trailingActions ?? (planPractice ? fallbackActions : null)
  const [collapsedFor, setCollapsedFor] = useState<string | null>(null)
  const [pendingCheck, setPendingCheck] = useState<{
    problemId: string
    feedbackAtStart: AnswerCheckResult | null
  } | null>(null)
  const isCorrect = feedback?.ok === true
  const isChecking = submitting ??
    (pendingCheck?.problemId === problem.id && pendingCheck.feedbackAtStart === feedback)
  if (pendingCheck && !isChecking) setPendingCheck(null)

  const questions = [problem, ...(problem.additionalQuestions ?? [])]
  const single = questions.length === 1
  const showPad = single && !isCorrect && collapsedFor !== problem.id
  const shortLabel = single && (!problem.finalQ || repeatsQuestion(problem))
  const values = answer.split('|')
  const incomplete = !isNumericAnswerComplete(answer, questions.length)
  const edited = useRef<{ id: string; value: string } | null>(null)
  const change = (value: string) => {
    edited.current = { id: problem.id, value }
    onAnswerChange(value)
  }

  const handleCheck = () => {
    if (!onCheck || isChecking || isCorrect || locked) return
    if (incomplete) {
      // The primary action guides the child to an unfinished field without recording a wrong answer.
      if (planScratch) {
        const missing = questions.findIndex((_, i) => !isCompleteNumber(values[i] ?? ''))
        fields.current?.querySelectorAll('input')[missing]?.focus()
      }
      return
    }
    edited.current = null
    if (submitting === undefined) setPendingCheck({ problemId: problem.id, feedbackAtStart: feedback })
    onCheck()
  }

  // 只响应本次输入。未匹配的数字仍可能是前缀，保留手动检查和原有错题记录入口。
  useEffect(() => {
    const edit = edited.current
    if (!edit || edit.id !== problem.id || edit.value !== answer) return
    edited.current = null
    if (incomplete || !onCheck || submitting !== undefined || problem.selfAssessment || problem.checkAnswer) return
    if (questions.every((q, i) => Number(values[i]) === q.finalAns)) handleCheck()
  })

  return (
    <div className="@container min-w-0">
      <div className={clsx('grid min-w-0 grid-cols-1 gap-3',
        showPad && '@xl:grid-cols-[minmax(0,1fr)_16rem] @xl:gap-x-6')}>
        <div ref={fields} className={clsx('grid min-w-0 self-end', planScratch ? 'gap-4' : 'gap-3')}>
          {questions.map((question, index) => {
            const fullLabel = shortLabel ? '答案' : question.finalQ
            const label = planScratch ? (problem.answerLabels?.[index] || fullLabel || '答案') : fullLabel
            const field = {
              size: '3',
              color: 'indigo',
              radius: planScratch ? 'large' : undefined,
              'aria-label': question.finalQ || '答案',
              className: 'min-h-11 min-w-0 flex-1 text-center font-bold tabular-nums',
              placeholder: planScratch ? '' : showPad ? '？' : '点这里填写',
              value: values[index] ?? '',
              disabled: locked || isChecking || isCorrect,
              onKeyDown: (event: React.KeyboardEvent<HTMLInputElement>) => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  handleCheck()
                }
              },
            } as const
            return (
              <div key={index} className={planScratch ? 'plan-scratch-row' : 'flex flex-wrap items-center justify-between gap-2'}>
                {planScratch && (
                  <Badge color="indigo" size="3" radius="full" className="min-h-8 min-w-8 justify-center">
                    {index + 1}
                  </Badge>
                )}
                <span className={planScratch
                  ? label.length > 5 ? 'plan-scratch-long-label' : undefined
                  : 'text-text-primary text-base font-bold'}>
                  {label}
                </span>
                <div className="flex min-w-0 max-w-60 flex-[1_1_10rem] items-center gap-2">
                  {single ? (
                    <TextField.Root
                      {...field}
                      type="text"
                      inputMode="none"
                      autoComplete="off"
                      onFocus={() => setCollapsedFor(null)}
                      onClick={() => setCollapsedFor(null)}
                      onChange={event => {
                        if (isNumberDraft(event.currentTarget.value)) change(event.currentTarget.value)
                      }}
                    >
                      {!showPad && !isCorrect && <TextField.Slot><Keyboard size={18} aria-hidden /></TextField.Slot>}
                    </TextField.Root>
                  ) : (
                    <NumberPadField
                      {...field}
                      onValueChange={value => change(
                        questions.map((_, i) => i === index ? value : (values[i] ?? '')).join('|'),
                      )}
                    />
                  )}
                  {question.finalUnit && (
                    <span className={planScratch ? 'max-w-[45%]' : 'text-text-secondary shrink-0 font-medium'}>
                      {question.finalUnit}
                    </span>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        {showPad && (
          <div className="w-full max-w-96 justify-self-center @xl:col-start-2 @xl:row-span-2 @xl:row-start-1">
            <NumberPad
              value={answer}
              onValueChange={change}
              disabled={isChecking || locked}
              onClose={() => setCollapsedFor(problem.id)}
            />
          </div>
        )}
        {onCheck && <div className={clsx('min-w-0 self-start', planScratch && 'pt-2')}>
          <div
            className={clsx(
              'grid min-w-0 [&>button]:w-full [&>button]:justify-center [&>button:only-child]:col-span-2',
              planPractice
                ? 'gap-3 [&>button]:min-h-12'
                : 'gap-2 [&_.ql-toggle-btn]:h-11 [&_.ql-toggle-btn]:w-full [&_.ql-toggle-btn]:justify-center [&>button]:h-11',
              planPractice && !isCorrect && !reviewing
                ? 'grid-cols-[minmax(0,2fr)_minmax(7rem,1fr)]'
                : 'grid-cols-2',
            )}
          >
            {isCorrect ? (
              contextToggle
            ) : (
              <Button
                type="button"
                size={planScratch ? { initial: '2', sm: '3', xl: '4' } : planPractice ? { initial: '2', xs: '3' } : '3'}
                radius="full"
                variant={reviewing ? 'soft' : 'solid'}
                color={reviewing ? 'gray' : 'indigo'}
                loading={isChecking}
                disabled={locked || isChecking || (!planScratch && incomplete)}
                aria-busy={isChecking}
                onClick={handleCheck}
                className={isChecking ? 'col-span-2' : undefined}
              >
                {!isChecking && <CircleCheck size={20} aria-hidden="true" />}
                {isChecking ? '检查中…' : checkLabel}
              </Button>
            )}
            {!isChecking ? actions : null}
            {!isCorrect && !isChecking ? contextToggle : null}
          </div>
        </div>}
        {feedback?.message && (
          <div
            role="status"
            className={clsx(
              'col-span-full text-sm font-bold',
              feedback.ok ? 'text-app-green-dark' : 'text-app-red',
            )}
          >
            {feedback.message}
          </div>
        )}
      </div>
    </div>
  )
}
