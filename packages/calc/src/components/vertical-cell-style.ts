import type { CSSProperties } from 'react'

export const VERTICAL_ANSWER_CELL_MIN = '44px'
export const VERTICAL_ANSWER_CELL_CLASS =
  'flex shrink-0 touch-manipulation items-center justify-center rounded-[8px] border-2 font-black leading-none tabular-nums select-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white'

/** One square per digit, reserving room for the operator and a 4px column gap. */
export function verticalAnswerSize(columns: number, leadWidth: string, rowHeight: string) {
  const availableWidth = `(100cqw - ${leadWidth} - 8px) / ${columns} - 4px`
  return `clamp(${VERTICAL_ANSWER_CELL_MIN}, min(${availableWidth}, ${rowHeight}), 68px)`
}

export const VERTICAL_CARRY_CLASS =
  'flex touch-manipulation items-center justify-center justify-self-center rounded-t-[6px] border-x border-t font-bold leading-none tabular-nums select-none border-dashed border-[#71839e] bg-[#202939] text-[#c5d2e6] aria-pressed:border-solid aria-pressed:border-[#b5a6ed] aria-pressed:bg-[#292744] aria-pressed:text-[#f2f4fb]'

/** Shared editable-cell chrome for all 竖式 surfaces. */
export function editableCellStyle(opts: {
  isActive: boolean
  graded: boolean
  val: number | null
  correctVal: number
}): Pick<CSSProperties, 'borderColor' | 'background' | 'color'> {
  if (opts.graded && opts.val !== null) {
    return opts.val === opts.correctVal
      ? { borderColor: opts.isActive ? '#8af0bf' : '#528f81', background: '#18342f', color: '#a4f3cd' }
      : { borderColor: opts.isActive ? '#ff9fa9' : '#aa6475', background: '#422534', color: '#ffc0c8' }
  }
  return {
    borderColor: opts.isActive ? '#b5a6ed' : '#43526b',
    background: opts.isActive ? '#292744' : '#202939',
    color: '#f2f4fb',
  }
}
