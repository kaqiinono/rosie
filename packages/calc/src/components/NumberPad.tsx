'use client'

import CalcKeypad from './CalcKeypad'

interface Props {
  value: string
  onChange: (next: string) => void
  onSubmit: () => void
  disabled?: boolean
  allowDecimal?: boolean
  answerDigits?: number
}

export default function NumberPad({
  value,
  onChange,
  onSubmit,
  disabled,
  allowDecimal = false,
  answerDigits = 0,
}: Props) {
  const maxDigits = allowDecimal ? 6 : Math.max(4, answerDigits)

  const enterDigit = (digit: number) => {
    if (disabled || value.replace('.', '').length >= maxDigits) return
    onChange(value === '0' ? String(digit) : value + digit)
  }

  const enterDecimal = () => {
    if (disabled || value.includes('.')) return
    onChange(value === '' ? '0.' : value + '.')
  }

  return (
    <CalcKeypad
      onDigit={enterDigit}
      onDelete={() => onChange(value.slice(0, -1))}
      onAction={onSubmit}
      action="submit"
      disabled={disabled}
      actionDisabled={value.length === 0}
      onDecimal={allowDecimal ? enterDecimal : undefined}
    />
  )
}
