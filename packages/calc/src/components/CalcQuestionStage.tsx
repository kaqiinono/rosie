'use client'

import type { CalcQuestion } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import CalcAnswerInput from './CalcAnswerInput'
import NumberPad from './NumberPad'
import QuestionFeedbackHint from './QuestionFeedbackHint'
import type { FeedbackKind } from './FeedbackOverlay'
import './calc-practice.css'

export function EquationHeader({
  display,
  size = 'lg',
  withEquals = true,
}: {
  display: string
  size?: 'lg' | 'md'
  withEquals?: boolean
}) {
  const expr = display.replace(/\s*=\s*\?\s*$/, '').trim()
  return (
    <div className="calc-expression font-fredoka" data-size={size}>
      {withEquals ? `${expr} =` : expr}
    </div>
  )
}

export function AnswerBox({ value }: { value: string }) {
  return (
    <span className="calc-answer-box" data-filled={!!value} aria-label={value || '待输入'}>
      {value || '?'}
    </span>
  )
}

export function AnswerModeButton({ mode, onClick, disabled }: {
  mode: 'vertical' | 'pad'
  onClick: () => void
  disabled?: boolean
}) {
  const label = mode === 'vertical' ? '竖式' : '横式'
  return (
    <Button
      type="button"
      variant="soft"
      color="gray"
      highContrast
      size="2"
      data-soft-outline="none"
      className="min-h-11 min-w-11"
      disabled={disabled}
      onClick={onClick}
      aria-label={`切换为${label}计算`}
    >
      {label}
    </Button>
  )
}

export function EquationLine({ display, input }: { display: string; input: string }) {
  const blank = display.indexOf('□')
  const left = blank >= 0
    ? display.slice(0, blank).trim()
    : `${display.replace(/\s*=\s*\?\s*$/, '').trim()} =`
  const right = blank >= 0 ? display.slice(blank + 1).trim() : ''
  return (
    <div className="calc-expression font-fredoka">
      {left && <span>{left}</span>}
      <AnswerBox value={input} />
      {right && <span>{right}</span>}
    </div>
  )
}

type Props = {
  question: CalcQuestion
  /** Optional status for standalone previews. */
  isChallenge?: boolean
  disabled: boolean
  /** Remount key forwarded to inner pads so a new question / retry resets them. */
  padKey: string | number
  /** Outer container classes (padding etc.). Defaults to the demo's phone padding. */
  className?: string
  /** Number-pad path (input-driven). */
  input: string
  onInputChange: (v: string) => void
  onNumberSubmit: () => void
  /** Single-shot grade for a "num/den" string. */
  onFractionSubmit: (raw: string) => void
  /** Single-shot grade for a "商…余" string. */
  onRemainderSubmit: (raw: string) => void
  /** Single-shot grade for self-checking 竖式 components (true = correct, plus the child's typed answer for diagnosis). */
  onVerticalSubmit: (correct: boolean, userAnswer: string) => void
  /** 预览页的提示。正式练习由状态栏展示。 */
  feedback?: FeedbackKind
  revealAnswer?: string | null
  attempt?: number
  /** 沉浸模式：竖式不显示对错着色，无文字反馈。 */
  immersive?: boolean
  /** 本题竖式进位格的初始开关，孩子可临时调整。 */
  carryAssistEnabled?: boolean
  /** 竖式、余数和分数题完整答对后可自动提交。 */
  autoSubmitOnMatch?: boolean
  /** 预览页的横竖式切换入口。 */
  onSwitchToVertical?: () => void
  /** 当前竖式题可改回横式录入答案时显示快捷入口。 */
  onSwitchToPad?: () => void
}

export default function CalcQuestionStage({
  question,
  isChallenge = false,
  disabled,
  padKey,
  className = 'px-4 pb-5',
  input,
  onInputChange,
  onNumberSubmit,
  onFractionSubmit,
  onRemainderSubmit,
  onVerticalSubmit,
  feedback = null,
  revealAnswer = null,
  attempt = 0,
  immersive = false,
  carryAssistEnabled,
  autoSubmitOnMatch = false,
  onSwitchToVertical,
  onSwitchToPad,
}: Props) {
  const isVertical = question.answerMode === 'vertical'
  const isNumberPad =
    !isVertical && (question.answer.kind === 'int' || question.answer.kind === 'decimal')
  const switchMode = isVertical ? onSwitchToPad : onSwitchToVertical

  return (
    <div className={`calc-stage ${className}`}>
      {(switchMode || isChallenge || feedback) && (
        <div className="flex items-center justify-center gap-3">
          {isChallenge && <span className="text-sm text-violet-200">挑战题</span>}
          <QuestionFeedbackHint feedback={immersive ? null : feedback} revealAnswer={revealAnswer} />
          {switchMode && (
            <AnswerModeButton
              mode={isVertical ? 'pad' : 'vertical'}
              onClick={switchMode}
              disabled={disabled}
            />
          )}
        </div>
      )}
      {isNumberPad ? (
        <div className="calc-workspace">
          <div className="calc-problem flex">
            <EquationLine display={question.display} input={input} />
          </div>
          <NumberPad
            key={padKey}
            value={input}
            onChange={onInputChange}
            onSubmit={onNumberSubmit}
            disabled={disabled}
            allowDecimal={question.answer.kind === 'decimal'}
            answerDigits={question.answer.kind === 'int' ? String(question.answer.value).length : undefined}
          />
        </div>
      ) : (
        <CalcAnswerInput
          key={padKey}
          question={question}
          disabled={disabled}
          fill={isVertical}
          equation={<EquationHeader display={question.display} />}
          input={input}
          onInputChange={onInputChange}
          onNumberSubmit={onNumberSubmit}
          onFractionSubmit={onFractionSubmit}
          onRemainderSubmit={onRemainderSubmit}
          onVerticalSubmit={onVerticalSubmit}
          attempt={attempt}
          immersive={immersive}
          carryAssistEnabled={carryAssistEnabled}
          autoSubmitOnMatch={autoSubmitOnMatch}
        />
      )}
    </div>
  )
}
