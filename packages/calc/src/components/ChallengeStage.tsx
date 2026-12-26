'use client'

import { useState } from 'react'
import { useAuth, type CalcQuestion } from '@rosie/core'
import { DarkScope } from '@rosie/ui'
import { Button, Spinner } from '@rosie/ui/themes'
import { calcSettingsStore, useCalcSettings } from '../hooks/useCalcSettings'
import { checkAnswer, shouldAutoSubmitNumberPad } from '../utils/calc-answer'
import { applyVerticalAnswerMode, canSwitchAnswerMode, inferVerticalBlockId } from '../utils/calc-helpers'
import { replayQuestion } from '../utils/calc-question-replay'
import CalcQuestionStage from './CalcQuestionStage'

type Props = {
  display: string
  formula: { signature: string; blockId?: string }
  input: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  disabled: boolean
}

/** The shared pads detect a complete answer. Only the activity response advances the deck. */
export default function ChallengeStage({ display, formula, input, onChange, onSubmit, disabled }: Props) {
  const { user } = useAuth()
  const { settings, isLoading, error } = useCalcSettings(user)
  const [override, setOverride] = useState<CalcQuestion['answerMode']>()
  const [submitted, setSubmitted] = useState('')
  const [checkPartials, setCheckPartials] = useState(false)
  if (isLoading || !user) return <Spinner />
  if (error) return <Button onClick={() => calcSettingsStore.invalidate(user.id)}>重新读取口算设置</Button>

  const replay = replayQuestion({ ...formula, level: 0 })
  if (!replay) return <p role="alert">无法还原这道口算题，请重新打开挑战。</p>
  const question = { ...replay, display, sourceBlockId: formula.blockId ??
    (replay.answer.kind === 'int' ? inferVerticalBlockId(formula.signature) : undefined) }
  const stage = override ? { ...question, answerMode: override }
    : settings.verticalForBigNumbers ? applyVerticalAnswerMode(question) : question
  const switchable = canSwitchAnswerMode(stage)
  const vertical = stage.answerMode === 'vertical'

  function switchMode(mode: 'pad' | 'vertical') {
    onChange('')
    setCheckPartials(false)
    setOverride(mode)
  }

  function changeNumber(next: string) {
    onChange(next)
    if (settings.autoSubmitOnMatch && shouldAutoSubmitNumberPad(next, stage.answer)) onSubmit(next)
  }

  // Fraction, remainder and vertical pads lock themselves after submission.
  // Keep their raw input available for a retry if the server didn't confirm it.
  function submitOnce(value: string) {
    if (disabled || submitted) return
    setSubmitted(value)
    setCheckPartials(false)
    onSubmit(value)
  }

  return (
    <DarkScope>
      <div className="calc-practice rounded-3xl" style={{ position: 'relative',
        height: vertical || stage.answer.kind === 'fraction' ? 'clamp(30rem, 60svh, 40rem)' : 'clamp(22rem, 47svh, 34rem)' }}>
        <CalcQuestionStage
          question={stage}
          className="pt-2"
          padKey={vertical ? 'vertical' : 'pad'}
          disabled={disabled || !!submitted}
          input={input}
          onInputChange={changeNumber}
          onNumberSubmit={() => onSubmit(input.replace(/\.$/, ''))}
          onFractionSubmit={submitOnce}
          onRemainderSubmit={submitOnce}
          onVerticalSubmit={(correct, value) => {
            // A correct total alone cannot bypass incorrect partial products.
            if (!correct && checkAnswer(value, stage.answer)) {
              setCheckPartials(true)
              return
            }
            submitOnce(value)
          }}
          carryAssistEnabled={settings.carryAssistEnabled}
          autoSubmitOnMatch={settings.autoSubmitOnMatch}
          onSwitchToVertical={switchable ? () => switchMode('vertical') : undefined}
          onSwitchToPad={switchable ? () => switchMode('pad') : undefined}
        />
        {checkPartials && <p role="status">请检查竖式中每一行的乘积。</p>}
        {submitted && !disabled && <Button onClick={() => onSubmit(submitted)}>重新提交答案</Button>}
      </div>
    </DarkScope>
  )
}
