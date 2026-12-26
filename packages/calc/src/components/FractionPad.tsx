'use client'

import { useRef, useState, type ReactNode } from 'react'
import type { CalcAnswer } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { checkAnswer, shouldAdvanceFractionNumerator } from '../utils/calc-answer'
import CalcKeypad from './CalcKeypad'

interface Props {
  equation?: ReactNode
  /** Omitted for server grading. The caller owns the submission lock in that case. */
  answer?: Extract<CalcAnswer, { kind: 'fraction' }>
  autoSubmitOnMatch: boolean
  /** Submits the combined answer as "numerator/denominator". */
  onSubmit: (combined: string) => void
  disabled?: boolean
}

type Cell = 'num' | 'den'

const MAX_LEN = 2

export default function FractionPad({ equation, answer, autoSubmitOnMatch, onSubmit, disabled }: Props) {
  const [numerator, setNumerator] = useState('')
  const [denominator, setDenominator] = useState('')
  const [active, setActive] = useState<Cell>('num')
  const [submitted, setSubmitted] = useState(false)
  const denominatorRef = useRef<HTMLButtonElement>(null)
  const submitting = useRef(false)

  const locked = disabled || submitted
  const canSubmit = !locked && numerator.length > 0 && denominator.length > 0 && denominator !== '0'
  const activeValue = active === 'num' ? numerator : denominator
  const setActiveValue = active === 'num' ? setNumerator : setDenominator

  const submit = (num: string, den: string) => {
    if (locked || submitting.current || !num || !den || den === '0') return
    if (answer) {
      submitting.current = true
      setSubmitted(true)
    }
    onSubmit(`${num}/${den}`)
  }

  const focusDenominator = () => {
    setActive('den')
    denominatorRef.current?.focus({ preventScroll: true })
  }

  const enterDigit = (digit: number) => {
    if (locked || submitting.current || activeValue.length >= MAX_LEN) return
    const next = activeValue === '0' ? String(digit) : activeValue + digit
    const num = active === 'num' ? next : numerator
    const den = active === 'den' ? next : denominator
    setActiveValue(next)

    if (answer && active === 'num' && shouldAdvanceFractionNumerator(num, answer)) focusDenominator()
    if (answer && autoSubmitOnMatch && checkAnswer(`${num}/${den}`, answer)) submit(num, den)
  }

  const advance = () => {
    if (locked) return
    if (active === 'num') {
      focusDenominator()
      return
    }
    submit(numerator, denominator)
  }

  const renderCell = (which: Cell, value: string) => {
    const selected = active === which
    const label = which === 'num' ? '分子' : '分母'
    return (
      <Button
        ref={which === 'den' ? denominatorRef : undefined}
        type="button"
        variant="soft"
        radius="large"
        color={selected ? 'violet' : 'gray'}
        data-soft-outline="none"
        aria-label={`${label} ${value || '待输入'}`}
        aria-pressed={selected}
        disabled={locked}
        onClick={() => setActive(which)}
        className={`h-[clamp(44px,7svh,60px)] min-h-11 w-24 border-2 text-[#f2f4fb] ${selected
          ? 'border-[#b5a6ed] bg-[#292744]'
          : 'border-transparent bg-[#202939]'}`}
      >
        <span className="font-fredoka text-2xl font-bold tabular-nums">
          {value || (selected ? '·' : '')}
        </span>
      </Button>
    )
  }

  return (
    <div className="calc-workspace">
      <div className="calc-problem flex flex-col items-center">
        <div className="my-auto flex w-full shrink-0 flex-col items-center gap-[clamp(8px,2svh,20px)]">
          {equation}
          <div className="flex flex-col items-center gap-1.5">
            {renderCell('num', numerator)}
            <div className="h-0.5 w-28 rounded-full bg-[#aeb7ca]" />
            {renderCell('den', denominator)}
          </div>
        </div>
      </div>
      <CalcKeypad
        onDigit={enterDigit}
        onDelete={() => setActiveValue(activeValue.slice(0, -1))}
        onAction={advance}
        action={active === 'den' ? 'submit' : 'next'}
        disabled={locked}
        actionDisabled={active === 'den' && !canSubmit}
      />
    </div>
  )
}
