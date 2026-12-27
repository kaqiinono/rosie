'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import CalcKeypad from './CalcKeypad'
import {
  editableCellStyle,
  VERTICAL_ANSWER_CELL_CLASS,
  verticalAnswerSize,
} from './vertical-cell-style'

type DivisionVerticalProps = {
  dividend: number
  divisor: number
  onSubmit: (result: { correct: boolean; quotient: number[]; remainder: number }) => void
  disabled?: boolean
  attempt?: number
  immersive?: boolean
  /** Same as number-pad: when 商 is complete and correct, submit without tapping ✓. */
  autoSubmitOnMatch?: boolean
  fill?: boolean
}

interface Step {
  col: number // dividend digit column this quotient digit sits over
  q: number // quotient digit
  product: number // q × divisor
  minuend: number // partial dividend before subtracting
  diff: number // remainder after subtracting
}

/** Full long-division breakdown, tracking the column each quotient digit sits over. */
function longDivision(dividend: number, divisor: number) {
  const digits = String(dividend).split('').map(Number)
  const n = digits.length
  const quotient: (number | null)[] = new Array(n).fill(null)
  const steps: Step[] = []
  let current = 0
  let started = false
  for (let i = 0; i < n; i++) {
    current = current * 10 + digits[i]
    if (current >= divisor || started) {
      started = true
      const q = Math.floor(current / divisor)
      const product = q * divisor
      const diff = current - product
      quotient[i] = q
      steps.push({ col: i, q, product, minuend: current, diff })
      current = diff
    }
  }
  return { digits, n, quotient, steps, remainder: current }
}

/** Place a number's digits right-aligned so its last digit lands in column `endCol`. */
function placeDigits(value: number, endCol: number, n: number): (string | null)[] {
  const s = String(value)
  const cells: (string | null)[] = new Array(n).fill(null)
  for (let k = 0; k < s.length; k++) {
    const col = endCol - (s.length - 1 - k)
    if (col >= 0 && col < n) cells[col] = s[k]
  }
  return cells
}

type WorkRow =
  | { kind: 'digits'; cells: (string | null)[] }
  | { kind: 'line'; from: number; to: number }

const BORDER = '#8799b4'
const CELL_BASE = 'flex shrink-0 items-center justify-center leading-none'

function DivisionVertical({
  dividend,
  divisor,
  onSubmit,
  disabled = false,
  attempt = 0,
  immersive = false,
  autoSubmitOnMatch = false,
  fill = false,
}: DivisionVerticalProps) {
  const { digits, n, quotient, steps, remainder } = useMemo(
    () => longDivision(dividend, divisor),
    [dividend, divisor],
  )
  const quotientCols = useMemo(
    () => quotient.map((q, i) => (q !== null ? i : -1)).filter((i) => i >= 0),
    [quotient],
  )

  const [userQuotient, setUserQuotient] = useState<(number | null)[]>(() => new Array(n).fill(null))
  const [activeIdx, setActiveIdx] = useState(0)
  const [graded, setGraded] = useState(false)
  const [locked, setLocked] = useState(false)
  const [lastCorrect, setLastCorrect] = useState(false)
  const autoSubmittedRef = useRef(false)

  const activeCol = quotientCols[activeIdx]

  const cellFont = fill ? 'clamp(20px, min(12cqh, 9cqw), 38px)' : '36px'
  // Budget 10px before the bracket, 10px inside it, and room for every divisor digit.
  const lead = `calc(20px + ${cellFont} * 0.7 * ${String(divisor).length})`
  const answerSize = fill ? verticalAnswerSize(n, lead, '23cqh') : '68px'
  const columnWidth = `calc(${answerSize} + 4px)`
  // Quotient height + row gap (8px) + bracket border and padding (6px).
  const divisorPad = `calc(${answerSize} + 14px)`
  // Only the read-only rows shrink when showing the two lines of work per step.
  const visibleSteps = locked && lastCorrect ? steps.length : 0
  const workHeight = fill
    ? `clamp(20px, (100cqh - ${divisorPad} - ${10 + visibleSteps * 4}px) / ${1 + visibleSteps * 2}, ${answerSize})`
    : '68px'
  const workFont = `min(${cellFont}, ${workHeight} * 0.8)`
  const workSize = { width: columnWidth, height: workHeight, fontSize: workFont }

  // Plain handlers — React Compiler memoizes these; hand-tuned useCallback deps
  // here disagreed with its inference and forced it to skip the whole component.
  const handleDigit = (d: number) => {
    if (disabled || locked) return
    setUserQuotient((prev) => {
      const next = [...prev]
      next[activeCol] = d
      return next
    })
    if (activeIdx < quotientCols.length - 1) setActiveIdx(activeIdx + 1)
  }

  const handleDelete = () => {
    if (disabled || locked) return
    setUserQuotient((prev) => {
      const next = [...prev]
      next[activeCol] = null
      return next
    })
    if (activeIdx > 0) setActiveIdx(activeIdx - 1)
  }

  const handleCheck = () => {
    if (locked) return
    const allCorrect = quotientCols.every((c) => userQuotient[c] === quotient[c])
    onSubmit({
      correct: allCorrect,
      quotient: quotientCols.map((c) => userQuotient[c] ?? 0),
      remainder,
    })
    if (immersive) {
      setLocked(true)
      return
    }
    setGraded(true)
    setLastCorrect(allCorrect)
    if (allCorrect || attempt >= 1) setLocked(true)
    if (!allCorrect) {
      const wrongCol = quotientCols.find((c) => userQuotient[c] !== quotient[c])
      if (wrongCol !== undefined) {
        const wrongIdx = quotientCols.indexOf(wrongCol)
        if (wrongIdx >= 0) setActiveIdx(wrongIdx)
      }
    }
  }

  // Action key is value-based: 'Enter' jumps to the next empty 商 cell and only
  // becomes '✓' once every 商 cell is filled — so tapping cells out of order never
  // surfaces ✓ with blanks still open.
  const quotientComplete = quotientCols.every((c) => userQuotient[c] !== null)

  useEffect(() => {
    if (!autoSubmitOnMatch || locked || disabled || autoSubmittedRef.current) return
    if (!quotientComplete) return
    const allCorrect = quotientCols.every((c) => userQuotient[c] === quotient[c])
    if (!allCorrect) return
    autoSubmittedRef.current = true
    handleCheck()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSubmitOnMatch, locked, disabled, quotientComplete, userQuotient, quotient, quotientCols])

  const handleAction = () => {
    if (quotientComplete) {
      handleCheck()
      return
    }
    const nextEmpty = quotientCols.findIndex((c) => userQuotient[c] === null)
    if (nextEmpty >= 0) setActiveIdx(nextEmpty)
  }

  // Subtraction work, column-aligned (product → underline → bring-down minuend → … → remainder).
  const workRows = useMemo<WorkRow[]>(() => {
    const rows: WorkRow[] = []
    steps.forEach((s, k) => {
      rows.push({ kind: 'digits', cells: placeDigits(s.product, s.col, n) })
      rows.push({ kind: 'line', from: s.col - String(s.product).length + 1, to: s.col })
      if (k < steps.length - 1) {
        rows.push({ kind: 'digits', cells: placeDigits(steps[k + 1].minuend, steps[k + 1].col, n) })
      } else {
        rows.push({ kind: 'digits', cells: placeDigits(s.diff, s.col, n) })
      }
    })
    return rows
  }, [steps, n])

  return (
    <div className={fill ? 'calc-workspace' : 'flex w-full flex-col gap-3'}>
      <div
        className={fill ? 'calc-problem flex overflow-auto' : 'flex overflow-x-auto'}
        style={fill ? { containerType: 'size' } : undefined}
      >
        <div className="m-auto flex w-max shrink-0 items-start py-1 font-black text-[#f2f4fb] tabular-nums">
          <div
            className="flex items-center pr-2.5 leading-none text-[#c5d2e6]"
            style={{ marginTop: divisorPad, height: workHeight, fontSize: workFont }}
          >
            {divisor}
          </div>

          <div>
            {/* Quotient cell centers align with the wider work columns below. */}
            <div className="mb-2 flex gap-1 pl-3">
              {quotient.map((digit, col) => {
                if (digit === null) return <div key={col} className="shrink-0" style={{ width: answerSize }} />
                const idx = quotientCols.indexOf(col)
                const isActive = !locked && idx === activeIdx
                const val = userQuotient[col]
                return (
                  <button
                    key={col}
                    type="button"
                    disabled={disabled || locked}
                    aria-label={`商，从左第 ${idx + 1} 格${val !== null ? `，已输入 ${val}` : ''}`}
                    aria-pressed={isActive}
                    onClick={() => setActiveIdx(idx)}
                    className={VERTICAL_ANSWER_CELL_CLASS}
                    style={{
                      width: answerSize,
                      height: answerSize,
                      fontSize: cellFont,
                      ...editableCellStyle({ isActive, graded: !immersive && (graded || (autoSubmitOnMatch && quotientComplete)), val, correctVal: digit }),
                    }}
                  >
                    {val}
                  </button>
                )
              })}
            </div>

            <div className="rounded-tl-lg border-t-2 border-l-2 pt-1 pl-2" style={{ borderColor: BORDER }}>
              <div className="flex">
                {digits.map((digit, col) => (
                  <div key={col} className={CELL_BASE} style={workSize}>{digit}</div>
                ))}
              </div>

              {locked && lastCorrect && workRows.map((row, index) =>
                row.kind === 'digits' ? (
                  <div key={index} className="flex text-[#c5d2e6]">
                    {row.cells.map((digit, col) => (
                      <div key={col} className={CELL_BASE} style={workSize}>{digit}</div>
                    ))}
                  </div>
                ) : (
                  <div key={index} className="flex">
                    {digits.map((_, col) => (
                      <div
                        key={col}
                        className="h-1 shrink-0"
                        style={{
                          width: columnWidth,
                          borderTop: col >= row.from && col <= row.to ? `2px solid ${BORDER}` : undefined,
                        }}
                      />
                    ))}
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      </div>

      <CalcKeypad
        onDigit={handleDigit}
        onDelete={handleDelete}
        onAction={handleAction}
        action={quotientComplete ? 'submit' : 'next'}
        disabled={locked || disabled}
      />
    </div>
  )
}

export default DivisionVertical
