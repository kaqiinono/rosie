'use client'

import { useRef, useState, type ReactNode } from 'react'
import { Button } from '@rosie/ui/themes'
import CalcKeypad from './CalcKeypad'

interface Props {
  equation?: ReactNode
  /** Omitted for server grading. The caller owns the submission lock in that case. */
  expectedQuotient?: number
  expectedRemainder?: number
  autoSubmitOnMatch: boolean
  /** Submits the combined answer as "quotient…remainder". */
  onSubmit: (combined: string) => void
  disabled?: boolean
}

type ActiveCell = 'q' | 'r'

const MAX_LEN = 3

export default function RemainderPad({
  equation,
  expectedQuotient,
  expectedRemainder,
  autoSubmitOnMatch,
  onSubmit,
  disabled,
}: Props) {
  const [quotient, setQuotient] = useState('')
  const [remainder, setRemainder] = useState('')
  const [active, setActive] = useState<ActiveCell>('q')
  const [submitted, setSubmitted] = useState(false)
  const remainderRef = useRef<HTMLButtonElement>(null)
  const submitting = useRef(false)

  const locked = disabled || submitted
  const activeValue = active === 'q' ? quotient : remainder
  const setActiveValue = active === 'q' ? setQuotient : setRemainder

  const submit = (q: string, r: string) => {
    if (locked || submitting.current || !q || !r) return
    if (expectedQuotient !== undefined) {
      submitting.current = true
      setSubmitted(true)
    }
    onSubmit(`${q}…${r}`)
  }

  const enterDigit = (digit: number) => {
    if (locked || submitting.current || activeValue.length >= MAX_LEN) return
    const next = activeValue === '0' ? String(digit) : activeValue + digit
    const q = active === 'q' ? next : quotient
    const r = active === 'r' ? next : remainder
    setActiveValue(next)

    // 只在输入数字时判断，手动切格或删除时保留当前输入位置。
    if (expectedQuotient === undefined || q !== String(expectedQuotient)) return
    if (active === 'q') {
      setActive('r')
      remainderRef.current?.focus({ preventScroll: true })
    }
    if (autoSubmitOnMatch && r === String(expectedRemainder)) submit(q, r)
  }

  const advance = () => {
    if (locked) return
    if (active === 'q') {
      setActive('r')
      return
    }
    submit(quotient, remainder)
  }

  const renderCell = (which: ActiveCell, value: string, label: string) => {
    const selected = active === which
    return (
      <div className="flex flex-col items-center gap-1.5">
        <Button
          ref={which === 'r' ? remainderRef : undefined}
          type="button"
          variant="soft"
          radius="large"
          color={selected ? 'violet' : 'gray'}
          data-soft-outline="none"
          aria-label={`${label} ${value || '待输入'}`}
          aria-pressed={selected}
          disabled={locked}
          onClick={() => setActive(which)}
          className={`h-[clamp(44px,8svh,64px)] min-h-11 w-20 border-2 px-1 text-[#f2f4fb] ${selected
            ? 'border-[#b5a6ed] bg-[#292744]'
            : 'border-transparent bg-[#202939]'}`}
        >
          <span className="font-fredoka text-2xl font-bold tabular-nums">
            {value || (selected ? '·' : '')}
          </span>
        </Button>
        <span className={`text-sm font-bold ${selected ? 'text-[#cfc5ff]' : 'text-[#aeb7ca]'}`}>
          {label}
        </span>
      </div>
    )
  }

  return (
    <div className="calc-workspace">
      <div className="calc-problem flex flex-col items-center">
        <div className="my-auto flex w-full shrink-0 flex-col items-center gap-[clamp(8px,2svh,20px)]">
          {equation}
          <div className="flex items-center justify-center gap-3">
            {renderCell('q', quotient, '商')}
            <span aria-hidden className="pb-6 text-xl tracking-widest text-[#aeb7ca]">……</span>
            {renderCell('r', remainder, '余')}
          </div>
        </div>
      </div>
      <CalcKeypad
        onDigit={enterDigit}
        onDelete={() => setActiveValue(activeValue.slice(0, -1))}
        onAction={advance}
        action={active === 'r' ? 'submit' : 'next'}
        disabled={locked}
        actionDisabled={active === 'r' && (!quotient || !remainder)}
      />
    </div>
  )
}
