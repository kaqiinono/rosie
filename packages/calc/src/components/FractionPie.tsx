'use client'

import { useRef, useState, type ReactNode } from 'react'
import type { CalcAnswer } from '@rosie/core'
import { Button } from '@rosie/ui/themes'
import { checkAnswer } from '../utils/calc-answer'

interface Props {
  equation?: ReactNode
  operands: [number, number]
  den: number
  op: '+' | '−'
  answer: Extract<CalcAnswer, { kind: 'fraction' }>
  autoSubmitOnMatch: boolean
  onSubmit: (raw: string) => void
  disabled?: boolean
}

function slicePath(i: number, den: number): string {
  const a0 = (i / den) * 2 * Math.PI - Math.PI / 2
  const a1 = ((i + 1) / den) * 2 * Math.PI - Math.PI / 2
  const x0 = 50 + 48 * Math.cos(a0)
  const y0 = 50 + 48 * Math.sin(a0)
  const x1 = 50 + 48 * Math.cos(a1)
  const y1 = 50 + 48 * Math.sin(a1)
  return `M 50 50 L ${x0} ${y0} A 48 48 0 0 1 ${x1} ${y1} Z`
}

function Pie({
  fillCount,
  den,
  onChange,
  disabled,
}: {
  fillCount: number
  den: number
  onChange?: (next: number) => void
  disabled?: boolean
}) {
  const updateValue = disabled ? undefined : onChange
  const fillColor = onChange ? '#b5a6ed' : '#93b5da'

  return (
    <svg
      viewBox="0 0 100 100"
      className={onChange
        ? 'size-[clamp(112px,23svh,200px)] shrink-0 touch-manipulation rounded-full focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-300'
        : 'size-[clamp(52px,11svh,88px)] shrink-0'}
      aria-hidden={onChange ? undefined : true}
      role={onChange ? 'slider' : undefined}
      aria-label={onChange ? '选择分子' : undefined}
      aria-valuemin={onChange ? 0 : undefined}
      aria-valuemax={onChange ? den : undefined}
      aria-valuenow={onChange ? fillCount : undefined}
      aria-disabled={onChange ? disabled : undefined}
      tabIndex={updateValue ? 0 : undefined}
      onKeyDown={(event) => {
        if (!updateValue) return
        const { key } = event
        if (key === 'ArrowUp' || key === 'ArrowRight') updateValue(Math.min(den, fillCount + 1))
        else if (key === 'ArrowDown' || key === 'ArrowLeft') updateValue(Math.max(0, fillCount - 1))
        else if (key === 'Home') updateValue(0)
        else if (key === 'End') updateValue(den)
        else return
        event.preventDefault()
      }}
    >
      {Array.from({ length: den }, (_, i) => (
        <path
          key={i}
          d={slicePath(i, den)}
          fill={i < fillCount ? fillColor : '#202939'}
          stroke="#66728b"
          strokeWidth="1.25"
          className={updateValue ? 'cursor-pointer' : undefined}
          onClick={updateValue ? () => updateValue(fillCount === i + 1 ? i : i + 1) : undefined}
        />
      ))}
      <circle cx="50" cy="50" r="48" fill="none" stroke="#aeb7ca" strokeWidth="1.5" pointerEvents="none" />
    </svg>
  )
}

export default function FractionPie({
  equation, operands, den, op, answer, autoSubmitOnMatch, onSubmit, disabled,
}: Props) {
  const [filled, setFilled] = useState(0)
  const [submitted, setSubmitted] = useState(false)
  const submitting = useRef(false)
  const locked = disabled || submitted

  const submit = (raw: string) => {
    if (locked || submitting.current) return
    submitting.current = true
    setSubmitted(true)
    onSubmit(raw)
  }

  const handleChange = (next: number) => {
    if (locked || submitting.current) return
    setFilled(next)
    // 仅在孩子调整选区时判断，初始的空饼图不触发提交。
    const raw = `${next}/${den}`
    if (autoSubmitOnMatch && checkAnswer(raw, answer)) submit(raw)
  }

  return (
    <div className="calc-workspace">
      <div className="calc-problem flex flex-col items-center">
        <div className="my-auto flex w-full shrink-0 flex-col items-center gap-[clamp(8px,2svh,20px)]">
          {equation}
          <div className="flex items-center justify-center gap-3">
            <Pie fillCount={operands[0]} den={den} />
            <span className="font-fredoka text-2xl font-bold text-[#aeb7ca]">{op}</span>
            <Pie fillCount={operands[1]} den={den} />
          </div>
        </div>
      </div>
      <div className="calc-pie-answer flex flex-col items-center justify-center gap-2">
        <Pie fillCount={filled} den={den} onChange={handleChange} disabled={locked} />
        <span className="font-fredoka text-xl leading-none font-bold text-[#f2f4fb] tabular-nums">
          {filled}/{den}
        </span>
        <Button
          type="button"
          color="teal"
          size="3"
          radius="large"
          onClick={() => submit(`${filled}/${den}`)}
          disabled={locked}
          className="min-h-11 w-full max-w-80"
        >
          确认答案
        </Button>
      </div>
    </div>
  )
}
