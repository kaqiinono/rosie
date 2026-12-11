'use client'

import { useMemo } from 'react'
import type { VerticalDigitPuzzleSpec } from '@rosie/core'
import VerticalDigitPuzzlePanel from '@rosie/math-kit/components/shared/VerticalDigitPuzzlePanel'
import type { VerticalPuzzleFills } from '@rosie/math-kit/utils/vertical-digit-puzzle'

type Props = {
  spec: VerticalDigitPuzzleSpec
  saved?: string[]
  slotCount: number
  submitted: boolean
  disabled: boolean
  onChange: (answers: string[]) => void
}

export default function ExtraVerticalPuzzle({ spec, saved, slotCount, submitted, disabled, onChange }: Props) {
  const display = useMemo(() => submitted && !spec.readonly ? { ...spec, readonly: true } : spec, [spec, submitted])
  // Restore from the saved revision. The panel keeps its cursor as local draft cells change.
  const initialFills = useMemo(() => {
    if (spec.readonly || !saved) return undefined
    const fills: VerticalPuzzleFills = {}
    saved.forEach((digit, index) => {
      if (index < slotCount && /^\d$/.test(digit)) fills[`b${index}`] = Number(digit)
    })
    return fills
  }, [spec.readonly, saved, slotCount])

  return <div className="mt-3">
    {submitted && !spec.readonly && <p className="mb-2 text-sm font-semibold">我的竖式</p>}
    <VerticalDigitPuzzlePanel embedded spec={display} initialFills={initialFills} disabled={disabled || submitted}
      deferGrading onSubmit={() => {}} onFillsChange={fills => {
        onChange(Array.from({ length: slotCount }, (_, i) => String(fills[`b${i}`] ?? '')))
      }} />
  </div>
}
