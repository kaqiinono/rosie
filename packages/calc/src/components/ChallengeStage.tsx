'use client'

import type { CalcAnswer } from '@rosie/core'
import { DarkScope } from '@rosie/ui'
import { EquationHeader, EquationLine } from './CalcQuestionStage'
import NumberPad from './NumberPad'
import FractionPad from './FractionPad'
import RemainderPad from './RemainderPad'

type Props = {
  display: string
  kind: CalcAnswer['kind']
  input: string
  onChange: (value: string) => void
  onSubmit: (value: string) => void
  disabled: boolean
}

/** Only the input format is public. No local grading or answer-dependent focus changes. */
export default function ChallengeStage({ display, kind, input, onChange, onSubmit, disabled }: Props) {
  const paired = { equation: <EquationHeader display={display} />, autoSubmitOnMatch: false, disabled, onSubmit }
  return (
    <DarkScope>
      <div className="flex min-w-0 flex-col rounded-3xl bg-violet-950 p-3"
        style={{ height: kind === 'fraction' ? '26rem' : '22rem' }}>
        <div className="calc-stage">
          {kind === 'fraction' ? <FractionPad {...paired} /> :
            kind === 'remainder' ? <RemainderPad {...paired} /> :
            <div className="calc-workspace">
              <div className="calc-problem flex">
                <EquationLine display={display} input={input} />
              </div>
              <NumberPad value={input} onChange={onChange} onSubmit={() => onSubmit(input)}
                disabled={disabled} allowDecimal={kind === 'decimal'} answerDigits={12} />
            </div>}
        </div>
      </div>
    </DarkScope>
  )
}
