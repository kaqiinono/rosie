'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useVerticalFocus } from '../hooks/useVerticalFocus'
import { incomingCarries } from '../utils/calc-vertical-carries'
import CarryAssistToggle from './CarryAssistToggle'
import CalcKeypad from './CalcKeypad'
import {
  editableCellStyle,
  VERTICAL_ANSWER_CELL_CLASS,
  VERTICAL_CARRY_CLASS,
  verticalAnswerSize,
} from './vertical-cell-style'

type MultiplicationVerticalProps = {
  /** Top factor (multiplicand). */
  a: number
  /** Bottom factor (multiplier) — drives the number of partial-product rows. */
  b: number
  onSubmit: (result: {
    correct: boolean
    resultCorrect: boolean
    partialsCorrect: boolean
    userResult: number[]
  }) => void
  disabled?: boolean
  attempt?: number
  immersive?: boolean
  /** Same as number-pad: when all answer cells are complete and correct, submit without tapping ✓. */
  autoSubmitOnMatch?: boolean
  carryAssistEnabled?: boolean
  fill?: boolean
}

function getDigits(n: number): number[] {
  if (n === 0) return [0]
  const d: number[] = []
  let v = Math.abs(n)
  while (v > 0) {
    d.unshift(v % 10)
    v = Math.floor(v / 10)
  }
  return d
}

/** Place a value's digits right-aligned so its last digit lands in column `endCol`. */
function placeDigits(value: number, endCol: number, totalCols: number): (number | null)[] {
  const ds = getDigits(value)
  const cells: (number | null)[] = new Array(totalCols).fill(null)
  for (let k = 0; k < ds.length; k++) {
    const col = endCol - (ds.length - 1 - k)
    if (col >= 0 && col < totalCols) cells[col] = ds[k]
  }
  return cells
}

type CellPosition = { row: number; idx: number }
type ActiveCell = CellPosition & { kind: 'answer' | 'carry' }

function MultiplicationVertical({
  a,
  b,
  onSubmit,
  disabled = false,
  attempt = 0,
  immersive = false,
  autoSubmitOnMatch = false,
  carryAssistEnabled = true,
  fill = false,
}: MultiplicationVerticalProps) {
  // ── Correct layout (memoised) ────────────────────────────────────────────
  const layout = useMemo(() => {
    const result = a * b
    const totalCols = Math.max(getDigits(result).length, getDigits(a).length, getDigits(b).length)
    const bRTL = getDigits(b).slice().reverse() // [units, tens, …]
    const numPartials = bRTL.length
    // Each partial = a × (one digit of b), right-aligned shifted left by its place.
    const partials = bRTL.map((digit, i) => {
      const value = a * digit
      return placeDigits(value, totalCols - 1 - i, totalCols)
    })
    const resultRow = placeDigits(result, totalCols - 1, totalCols)
    // 部分积的进位随乘数位数左移，相加时按对齐后的各列重新算进位。
    const carries = bRTL.map((digit, row) => {
      const shifted = placeDigits(a, totalCols - 1 - row, totalCols)
      return incomingCarries(shifted.map(value => value === null ? null : value * digit))
    })
    carries.push(incomingCarries(resultRow.map((_, col) => {
      if (partials.every(row => row[col] === null)) return null
      return partials.reduce((sum, row) => sum + (row[col] ?? 0), 0)
    })))
    return { totalCols, multiplierDigits: bRTL, numPartials, partials, resultRow, carries }
  }, [a, b])

  const { totalCols, multiplierDigits, numPartials, partials, resultRow, carries } = layout
  const resultRowIdx = numPartials // result row sits after the partial rows
  // A single partial that already equals the result needs no separate sum row.
  const hasSumRow = numPartials > 1

  // Ordered list of editable (row, col) cells, input order = top→bottom, right→left.
  const cellOrder = useMemo(() => {
    const cells: CellPosition[] = []
    for (let row = 0; row < numPartials; row++) {
      for (let col = totalCols - 1; col >= 0; col--) {
        if (partials[row][col] !== null) cells.push({ row, idx: col })
      }
    }
    if (hasSumRow) {
      for (let col = totalCols - 1; col >= 0; col--) {
        if (resultRow[col] !== null) cells.push({ row: resultRowIdx, idx: col })
      }
    }
    return cells
  }, [numPartials, totalCols, partials, resultRow, hasSumRow, resultRowIdx])

  // ── User input state ─────────────────────────────────────────────────────
  const [userPartials, setUserPartials] = useState<(number | null)[][]>(() =>
    Array.from({ length: numPartials }, () => Array<number | null>(totalCols).fill(null)),
  )
  const [userResult, setUserResult] = useState<(number | null)[]>(() =>
    Array<number | null>(totalCols).fill(null),
  )
  const [userCarries, setUserCarries] = useState<(number | null)[][]>(() =>
    Array.from({ length: numPartials + 1 }, () => Array<number | null>(totalCols).fill(null)),
  )
  const [partialRow, setPartialRow] = useState(0)
  const [active, setActive] = useState<ActiveCell>(() => ({
    ...(cellOrder[0] ?? { row: 0, idx: totalCols - 1 }), kind: 'answer',
  }))
  const [graded, setGraded] = useState(false)
  const [locked, setLocked] = useState(false)
  const autoSubmittedRef = useRef(false)
  const [showCarry, setShowCarry] = useState(carryAssistEnabled)
  const { scrollArea, activeButton } = useVerticalFocus(active)

  const getVal = (c: CellPosition): number | null =>
    c.row === resultRowIdx ? userResult[c.idx] : (userPartials[c.row]?.[c.idx] ?? null)

  const selectCell = (cell: CellPosition, kind: ActiveCell['kind'] = 'answer') => {
    if (cell.row < resultRowIdx) setPartialRow(cell.row)
    setActive({ ...cell, kind })
  }

  const toggleCarry = () => {
    setShowCarry(!showCarry)
    if (active.kind === 'carry') selectCell(active)
  }

  const setVal = (c: ActiveCell, digit: number | null) => {
    if (c.kind === 'carry') {
      setUserCarries(prev => prev.map((row, index) => index === c.row
        ? row.map((value, col) => col === c.idx ? digit : value)
        : row))
    } else if (c.row === resultRowIdx) {
      setUserResult((prev) => {
        const next = [...prev]
        next[c.idx] = digit
        return next
      })
    } else {
      setUserPartials((prev) => {
        const next = prev.map((r) => [...r])
        next[c.row][c.idx] = digit
        return next
      })
    }
  }

  const orderIndex = (c: CellPosition) =>
    cellOrder.findIndex((o) => o.row === c.row && o.idx === c.idx)

  const handleDigitInput = (digit: number) => {
    if (disabled || locked) return
    setVal(active, digit)
    if (active.kind === 'carry') {
      selectCell(active)
      return
    }
    const next = cellOrder[orderIndex(active) + 1]
    if (!next) return
    const needsCarry = showCarry && next.row === active.row &&
      carries[next.row][next.idx] && userCarries[next.row][next.idx] === null
    selectCell(next, needsCarry ? 'carry' : 'answer')
  }

  const handleDelete = () => {
    if (disabled || locked) return
    const value = active.kind === 'carry' ? userCarries[active.row][active.idx] : getVal(active)
    if (value !== null) {
      setVal(active, null)
      return
    }
    if (active.kind === 'answer' && showCarry && userCarries[active.row][active.idx] !== null) {
      setVal({ ...active, kind: 'carry' }, null)
      selectCell(active, 'carry')
      return
    }
    const prev = cellOrder[orderIndex(active) - 1]
    if (prev) {
      setVal({ ...prev, kind: 'answer' }, null)
      selectCell(prev)
    }
  }

  const allFilled = cellOrder.every((c) => getVal(c) !== null)

  useEffect(() => {
    if (!autoSubmitOnMatch || locked || disabled || autoSubmittedRef.current) return
    if (!allFilled) return
    const partialsCorrect = partials.every((row, r) =>
      row.every((d, col) => (d === null ? true : userPartials[r][col] === d)),
    )
    const resultCorrect = hasSumRow
      ? resultRow.every((d, col) => (d === null ? true : userResult[col] === d))
      : partialsCorrect
    if (!(resultCorrect && partialsCorrect)) return
    autoSubmittedRef.current = true
    handleCheck()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    autoSubmitOnMatch,
    locked,
    disabled,
    allFilled,
    userPartials,
    userResult,
    partials,
    resultRow,
    hasSumRow,
  ])

  const handleCheck = () => {
    if (locked) return
    const partialsCorrect = partials.every((row, r) =>
      row.every((d, col) => (d === null ? true : userPartials[r][col] === d)),
    )
    const resultCorrect = hasSumRow
      ? resultRow.every((d, col) => (d === null ? true : userResult[col] === d))
      : partialsCorrect // single-partial: the lone row IS the answer
    const finalDigits = (hasSumRow ? userResult : userPartials[0]).map((v) => v ?? 0)
    const allCorrect = resultCorrect && partialsCorrect
    onSubmit({
      correct: allCorrect,
      resultCorrect,
      partialsCorrect,
      userResult: finalDigits,
    })
    if (immersive) {
      setLocked(true)
      return
    }
    setGraded(true)
    if (allCorrect || attempt >= 1) setLocked(true)
    if (!allCorrect) {
      const wrong = cellOrder.find((c) => {
        const correctDigit =
          c.row === resultRowIdx ? resultRow[c.idx] : (partials[c.row]?.[c.idx] ?? null)
        if (correctDigit === null) return false
        return getVal(c) !== correctDigit
      })
      if (wrong) selectCell(wrong)
    }
  }

  const handleAction = () => {
    if (allFilled) {
      handleCheck()
      return
    }
    if (active.kind === 'carry') {
      selectCell(active)
      return
    }
    const nextEmpty = cellOrder.find((c) => getVal(c) === null)
    if (nextEmpty) selectCell(nextEmpty)
  }

  const aPad = placeDigits(a, totalCols - 1, totalCols)
  const bPad = placeDigits(b, totalCols - 1, totalCols)
  const lead = fill ? 'clamp(26px, 10cqw, 40px)' : '40px'
  const factorHeight = fill ? 'clamp(22px, 9.5cqh, 48px)' : '40px'
  const carryHeight = fill ? 'clamp(16px, 5.5cqh, 26px)' : '18px'
  const answerRows = numPartials + (hasSumRow ? 1 : 0)
  const rules = hasSumRow ? 2 : 1
  // Reserve the toggle (44px + gap), 8px padding and a 2px rule below each carry row.
  const ruleHeight = showCarry ? `(${carryHeight} + 4px)` : '4px'
  const rowHeight = `(100cqh - 56px - 2 * ${factorHeight} - ${rules} * ${ruleHeight}) / ${answerRows} - 4px`
  const size = fill ? verticalAnswerSize(totalCols, lead, rowHeight) : '48px'
  const geo = {
    cell: { width: size, height: fill ? size : 56 },
    carry: { width: fill ? 'clamp(30px, 10cqw, 42px)' : 28, height: carryHeight, fontSize: fill ? 'clamp(11px, 4cqh, 15px)' : 11 },
    lead,
    factorHeight,
    digitFont: fill ? `clamp(19px, min(8.5cqh, ${size} * 0.6), 36px)` : 26,
  }

  // ── Cell renderers ───────────────────────────────────────────────────────
  const renderCell = (
    rowIdx: number,
    col: number,
    correctDigit: number | null,
    val: number | null,
  ) => {
    if (correctDigit === null) return <div key={col} className="shrink-0" style={geo.cell} />
    const isActive = active.kind === 'answer' && active.row === rowIdx && active.idx === col
    const rowLabel = rowIdx === resultRowIdx ? '得数' : `第 ${rowIdx + 1} 行部分积`
    const cellStyle = editableCellStyle({
      isActive,
      graded: !immersive && (graded || (autoSubmitOnMatch && allFilled)),
      val,
      correctVal: correctDigit,
    })
    return (
      <button
        key={col}
        ref={isActive ? activeButton : undefined}
        type="button"
        disabled={disabled || locked}
        aria-label={`${rowLabel}，从右第 ${totalCols - col} 格${val !== null ? `，已输入 ${val}` : ''}`}
        aria-pressed={isActive}
        onClick={() => selectCell({ row: rowIdx, idx: col })}
        className={VERTICAL_ANSWER_CELL_CLASS}
        style={{
          ...geo.cell,
          fontSize: geo.digitFont,
          ...cellStyle,
        }}
      >
        {val !== null ? val : ''}
      </button>
    )
  }

  const renderCarryRow = (row: number) => {
    const sum = row === resultRowIdx
    const answers = sum ? resultRow : partials[row]
    const label = sum ? '相加进位' : `第 ${row + 1} 行部分积的进位`

    return (
      <div className="mt-0.5 flex justify-end gap-1" role="group" aria-label={label}>
        <div className="flex shrink-0 items-center justify-center text-xs font-black text-[#c5d2e6]" style={{ width: geo.lead }}>
          {sum ? '+' : `×${multiplierDigits[row]}`}
        </div>
        {userCarries[row].map((val, col) => {
          const isActive = active.kind === 'carry' && active.row === row && active.idx === col
          return (
            <div key={col} className="flex shrink-0 justify-center" style={{ width: geo.cell.width, height: geo.carry.height }}>
              {answers[col] !== null && carries[row][col] !== null && (
                <button
                  ref={isActive ? activeButton : undefined}
                  type="button"
                  disabled={disabled || locked}
                  aria-label={`${label}，从右第 ${totalCols - col} 格${val !== null ? `，已输入 ${val}` : ''}`}
                  aria-pressed={isActive}
                  onClick={() => selectCell({ row, idx: col }, 'carry')}
                  className={VERTICAL_CARRY_CLASS}
                  style={geo.carry}
                >
                  {val ?? '·'}
                </button>
              )}
            </div>
          )
        })}
      </div>
    )
  }

  const fixedRow = (digits: (number | null)[], lead: string) => (
    <div className="flex justify-end gap-1">
      <div
        className="flex shrink-0 items-center justify-center font-black"
        style={{
          width: geo.lead,
          height: geo.factorHeight,
          fontSize: geo.digitFont,
          color: '#bbc9de',
        }}
      >
        {lead}
      </div>
      {digits.map((d, i) => (
        <div
          key={i}
          className="flex shrink-0 items-center justify-center font-black"
          style={{ width: geo.cell.width, height: geo.factorHeight, fontSize: geo.digitFont, color: '#f2f4fb' }}
        >
          {d !== null ? d : ''}
        </div>
      ))}
    </div>
  )

  return (
    <div className={fill ? 'calc-workspace' : 'flex w-full flex-col gap-3'}>
      <div
        ref={scrollArea}
        className={fill ? 'calc-problem flex overflow-auto' : 'flex overflow-x-auto'}
        style={fill ? { containerType: 'size' } : undefined}
      >
        <div className="m-auto w-max shrink-0 py-1 leading-none tabular-nums">
          <CarryAssistToggle
            enabled={showCarry}
            onToggle={toggleCarry}
            disabled={locked || disabled}
          />
          {fixedRow(aPad, '')}
          {fixedRow(bPad, '×')}
          {showCarry && renderCarryRow(partialRow)}
          <div className={`border-t-2 border-[#8799b4] ${showCarry ? '' : 'mt-0.5'}`} />

          <div className="mt-1 flex flex-col gap-1">
            {partials.map((row, r) => (
              <div key={r} className="flex justify-end gap-1">
                <div
                  className="flex shrink-0 items-center justify-center font-black text-[#bbc9de]"
                  style={{ width: geo.lead, height: geo.cell.height, fontSize: geo.digitFont }}
                >
                  {hasSumRow && r === numPartials - 1 ? '+' : ''}
                </div>
                {row.map((correctDigit, col) => renderCell(r, col, correctDigit, userPartials[r][col]))}
              </div>
            ))}
          </div>

          {hasSumRow && (
            <>
              {showCarry && renderCarryRow(resultRowIdx)}
              <div className={`border-t-2 border-[#8799b4] ${showCarry ? '' : 'mt-0.5'}`} />
              <div className="mt-1 flex justify-end gap-1">
                <div style={{ width: geo.lead }} />
                {resultRow.map((correctDigit, col) =>
                  renderCell(resultRowIdx, col, correctDigit, userResult[col]),
                )}
              </div>
            </>
          )}
        </div>
      </div>

      <CalcKeypad
        onDigit={handleDigitInput}
        onDelete={handleDelete}
        onAction={handleAction}
        action={allFilled ? 'submit' : 'next'}
        disabled={locked || disabled}
      />
    </div>
  )
}

export default MultiplicationVertical
