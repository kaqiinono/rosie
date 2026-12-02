'use client'

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import QuestionFeedbackHint from './QuestionFeedbackHint'
import {
  editableCellStyle,
  VERTICAL_ANSWER_CELL_CLASS,
  VERTICAL_ANSWER_CELL_MIN,
  VERTICAL_KEYPAD_LOCKED_CLASS,
} from './vertical-cell-style'
import { type FeedbackKind } from './FeedbackOverlay'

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
  feedback?: FeedbackKind
  revealAnswer?: string | null
  immersive?: boolean
  /** Same as number-pad: when all answer cells are complete and correct, submit without tapping ✓. */
  autoSubmitOnMatch?: boolean
  /** Fill parent height: grid centered above, keypad pinned to the bottom (full width). */
  fill?: boolean
  modeSwitch?: ReactNode
}

type Geo = {
  cell: { width: string | number; height: string | number }
  carry: { width: string | number; height: string | number; fontSize: string | number }
  factorHeight: string | number
  lead: string | number
  digitFont: string | number
}
const FILL_GEO: Geo = {
  cell: {
    width: `clamp(${VERTICAL_ANSWER_CELL_MIN}, 10cqw, 54px)`,
    height: `clamp(${VERTICAL_ANSWER_CELL_MIN}, 14cqh, 54px)`,
  },
  carry: { width: 24, height: 14, fontSize: 10 },
  factorHeight: 'clamp(26px, 10cqh, 38px)',
  lead: 'clamp(26px, 7cqw, 40px)',
  digitFont: 'clamp(20px, 7.5cqh, 28px)',
}
const COMPACT_GEO: Geo = {
  cell: { width: 48, height: 56 },
  carry: { width: 28, height: 18, fontSize: 11 },
  factorHeight: 40,
  lead: 40,
  digitFont: 26,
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
  feedback = null,
  revealAnswer = null,
  immersive = false,
  autoSubmitOnMatch = false,
  fill = false,
  modeSwitch,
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
    return { totalCols, multiplierDigits: bRTL, numPartials, partials, resultRow }
  }, [a, b])

  const { totalCols, multiplierDigits, numPartials, partials, resultRow } = layout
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
  const scrollArea = useRef<HTMLDivElement>(null)
  const activeButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const area = scrollArea.current
    const button = activeButton.current
    if (!fill || !area || !button) return
    const viewport = area.getBoundingClientRect()
    const cell = button.getBoundingClientRect()
    area.scrollBy({
      top: cell.top < viewport.top ? cell.top - viewport.top : Math.max(0, cell.bottom - viewport.bottom),
      left: cell.left < viewport.left ? cell.left - viewport.left : Math.max(0, cell.right - viewport.right),
    })
  }, [active, fill])

  const getVal = (c: CellPosition): number | null =>
    c.row === resultRowIdx ? userResult[c.idx] : (userPartials[c.row]?.[c.idx] ?? null)

  const selectCell = (cell: CellPosition, kind: ActiveCell['kind'] = 'answer') => {
    if (cell.row < resultRowIdx) setPartialRow(cell.row)
    setActive({ ...cell, kind })
  }

  const carryColumns = (row: number) => {
    const endCol = row === resultRowIdx ? totalCols - 1 : totalCols - 1 - row
    return { first: row === resultRowIdx ? 0 : Math.max(0, endCol - getDigits(a).length), last: endCol - 1 }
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
      if (active.idx > carryColumns(active.row).first) selectCell({ row: active.row, idx: active.idx - 1 }, 'carry')
      return
    }
    const i = orderIndex(active)
    if (i >= 0 && i + 1 < cellOrder.length) selectCell(cellOrder[i + 1])
  }

  const handleDelete = () => {
    if (disabled || locked) return
    setVal(active, null)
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
    const nextEmpty = cellOrder.find((c) => getVal(c) === null)
    if (nextEmpty) selectCell(nextEmpty)
  }

  const aPad = placeDigits(a, totalCols - 1, totalCols)
  const bPad = placeDigits(b, totalCols - 1, totalCols)
  const geo = fill ? FILL_GEO : COMPACT_GEO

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
      graded: graded && !immersive,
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
    const { first, last } = carryColumns(row)
    const sum = row === resultRowIdx
    const label = sum ? '相加进位' : `第 ${row + 1} 行部分积的进位`

    return (
      <div className="mt-1 flex justify-end gap-1" role="group" aria-label={label}>
        <div className="flex shrink-0 items-center justify-center text-xs font-black text-violet-300" style={{ width: geo.lead }}>
          {sum ? '+' : `×${multiplierDigits[row]}`}
        </div>
        {userCarries[row].map((val, col) => {
          const isActive = active.kind === 'carry' && active.row === row && active.idx === col
          return (
            <div key={col} className="flex shrink-0 justify-center" style={{ width: geo.cell.width, height: geo.carry.height }}>
              {col >= first && col <= last && (
                <button
                  ref={isActive ? activeButton : undefined}
                  type="button"
                  disabled={disabled || locked}
                  aria-label={`${label}，从右第 ${totalCols - col} 格${val !== null ? `，已输入 ${val}` : ''}`}
                  aria-pressed={isActive}
                  onClick={() => selectCell({ row, idx: col }, 'carry')}
                  className={`flex touch-manipulation items-center justify-center rounded-t-[6px] border-x border-t leading-none font-black select-none ${isActive ? 'border-solid border-violet-400 bg-violet-400/25 text-violet-100' : 'border-dashed border-violet-300/50 bg-violet-400/10 text-violet-300'}`}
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
          color: 'rgba(196,181,253,0.6)',
        }}
      >
        {lead}
      </div>
      {digits.map((d, i) => (
        <div
          key={i}
          className="flex shrink-0 items-center justify-center font-black"
          style={{ width: geo.cell.width, height: geo.factorHeight, fontSize: geo.digitFont, color: '#f5f3ff' }}
        >
          {d !== null ? d : ''}
        </div>
      ))}
    </div>
  )

  return (
    <div className={fill ? 'flex h-full w-full flex-col' : 'flex w-full flex-col'}>
      <div
        ref={scrollArea}
        className={fill ? 'min-h-0 flex-1 overflow-auto' : 'overflow-x-auto'}
        style={fill ? { containerType: 'size' } : undefined}
      >
        <div className="flex min-h-full flex-wrap items-center justify-center-safe gap-2.5 py-1">
          <div
            className={`shrink-0 rounded-2xl ${fill ? 'p-3' : 'p-4'}`}
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            {/* Factors */}
            {fixedRow(aPad, '')}
            {fixedRow(bPad, '×')}

            {/* Divider above the partial products */}
            {renderCarryRow(partialRow)}
            <div className="border-t-2" style={{ borderColor: 'rgba(196,181,253,0.25)' }} />

            {/* Partial-product rows — '+' on the last one when there's a sum to do */}
            <div className="mt-2 flex flex-col gap-2">
              {partials.map((row, r) => (
                <div key={`p${r}`} className="flex justify-end gap-1">
                  <div
                    className="flex shrink-0 items-center justify-center font-black"
                    style={{
                      width: geo.lead,
                      height: geo.cell.height,
                      fontSize: geo.digitFont,
                      color: 'rgba(196,181,253,0.6)',
                    }}
                  >
                    {hasSumRow && r === numPartials - 1 ? '+' : ''}
                  </div>
                  {row.map((correctDigit, col) =>
                    renderCell(r, col, correctDigit, userPartials[r][col]),
                  )}
                </div>
              ))}
            </div>

            {/* Sum divider + final result row (only when there are ≥2 partials) */}
            {hasSumRow && (
              <>
                {renderCarryRow(resultRowIdx)}
                <div
                  className="border-t-2"
                  style={{ borderColor: 'rgba(196,181,253,0.25)' }}
                />
                <div className="mt-2 flex justify-end gap-1">
                  <div style={{ width: geo.lead }} />
                  {resultRow.map((correctDigit, col) =>
                    renderCell(resultRowIdx, col, correctDigit, userResult[col]),
                  )}
                </div>
              </>
            )}
          </div>
          {modeSwitch}
        </div>
      </div>

      <QuestionFeedbackHint feedback={immersive ? null : feedback} revealAnswer={revealAnswer} />

      {/* Number pad — keep slot when locked so the layout does not jump */}
      <div
        className={`mx-auto grid w-full max-w-[320px] touch-manipulation grid-cols-3 gap-2.5 ${fill ? 'shrink-0 pt-4' : 'mt-4'} ${locked ? VERTICAL_KEYPAD_LOCKED_CLASS : ''}`}
      >
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <button
            key={d}
            type="button"
            disabled={disabled}
            onClick={() => handleDigitInput(d)}
            className="h-14 rounded-2xl text-[24px] font-black transition-all select-none active:scale-[0.93]"
            style={{
              background: 'rgba(255,255,255,0.05)',
              color: disabled ? 'rgba(245,243,255,0.25)' : '#f5f3ff',
              border: '1px solid rgba(255,255,255,0.1)',
              boxShadow: '0 3px 0 rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,0.06)',
            }}
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={disabled}
          onClick={handleDelete}
          className="h-14 rounded-2xl text-[24px] font-black transition-all select-none active:scale-[0.93]"
          style={{
            background: 'rgba(239,68,68,0.1)',
            color: disabled ? 'rgba(252,165,165,0.3)' : '#fca5a5',
            border: '1px solid rgba(239,68,68,0.2)',
          }}
          aria-label="删除"
        >
          ⌫
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => handleDigitInput(0)}
          className="h-14 rounded-2xl text-[24px] font-black transition-all select-none active:scale-[0.93]"
          style={{
            background: 'rgba(255,255,255,0.05)',
            color: disabled ? 'rgba(245,243,255,0.25)' : '#f5f3ff',
            border: '1px solid rgba(255,255,255,0.1)',
            boxShadow: '0 3px 0 rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,0.06)',
          }}
        >
          0
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={handleAction}
          className={`h-14 rounded-2xl font-black transition-all select-none active:scale-[0.93] ${!allFilled ? 'text-[15px]' : 'text-[24px]'}`}
          style={
            !allFilled
              ? {
                  background: 'rgba(139,92,246,0.18)',
                  color: '#c4b5fd',
                  border: '1px solid rgba(139,92,246,0.4)',
                  boxShadow: '0 3px 0 rgba(0,0,0,.3), inset 0 1px 0 rgba(255,255,255,0.06)',
                }
              : {
                  background: '#059669',
                  color: '#ffffff',
                  boxShadow: '0 3px 0 rgba(16,185,129,0.35)',
                  border: '1px solid rgba(16,185,129,0.25)',
                }
          }
        >
          {!allFilled ? 'Enter' : '✓'}
        </button>
      </div>
    </div>
  )
}

export default MultiplicationVertical
