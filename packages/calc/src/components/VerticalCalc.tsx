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

type Op = '+' | '-' | '×'

type VerticalCalcProps = {
  a: number
  b: number
  op: Op
  onSubmit: (result: {
    correct: boolean
    carryCorrect: boolean
    resultCorrect: boolean
    userCarries: number[]
    userResult: number[]
  }) => void
  disabled?: boolean
  /** 0 = first try, 1 = second try — wrong on first try keeps the pad unlocked. */
  attempt?: number
  feedback?: FeedbackKind
  revealAnswer?: string | null
  immersive?: boolean
  /** Same as number-pad: when result row is complete and correct, submit without tapping ✓. */
  autoSubmitOnMatch?: boolean
  /** Fill parent height: grid centered above, keypad pinned to the bottom (full width). */
  fill?: boolean
  modeSwitch?: ReactNode
}

// Operand digits, carry marks and answers share column centers.
type Geo = {
  answer: { width: string; height: string | number }
  operandHeight: string | number
  lead: string
  digitFont: string | number
  carryW: string | number
  carryH: string | number
  carryFont: string | number
}
const FILL_GEO: Geo = {
  answer: {
    width: `clamp(${VERTICAL_ANSWER_CELL_MIN}, 15cqh, 58px)`,
    height: `clamp(${VERTICAL_ANSWER_CELL_MIN}, 18cqh, 66px)`,
  },
  operandHeight: 'clamp(34px, 18cqh, 66px)',
  lead: 'clamp(25px, 12.5cqh, 50px)',
  digitFont: 'clamp(20px, 8.5cqh, 34px)',
  carryW: 'clamp(30px, 15cqh, 58px)',
  carryH: 'clamp(14px, 5cqh, 22px)',
  carryFont: 'clamp(9px, 3cqh, 12px)',
}
const COMPACT_GEO: Geo = {
  answer: { width: '56px', height: 64 },
  operandHeight: 64,
  lead: '48px',
  digitFont: 30,
  carryW: 56,
  carryH: 24,
  carryFont: 12,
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

/** Right-align `arr` into a `len`-wide row, padding the left with nulls (blanks). */
function padLeft<T>(arr: readonly T[], len: number): (T | null)[] {
  const pad = Math.max(0, len - arr.length)
  return Array<T | null>(pad)
    .fill(null)
    .concat(arr as T[])
}

function computeAddition(a: number, b: number) {
  const result = a + b
  const aDigits = getDigits(a)
  const bDigits = getDigits(b)
  const maxLen = Math.max(aDigits.length, bDigits.length)
  const aPad = Array(maxLen - aDigits.length)
    .fill(0)
    .concat(aDigits)
  const bPad = Array(maxLen - bDigits.length)
    .fill(0)
    .concat(bDigits)

  const carries: number[] = Array(maxLen).fill(0)
  let carry = 0
  for (let i = maxLen - 1; i >= 0; i--) {
    const sum = aPad[i] + bPad[i] + carry
    carry = Math.floor(sum / 10)
    carries[i] = carry
  }

  return { result, carries, resultDigits: getDigits(result) }
}

function computeSubtraction(a: number, b: number) {
  const result = a - b
  const aDigits = getDigits(a)
  const bDigits = getDigits(b)
  const maxLen = aDigits.length
  const bPad = Array(maxLen - bDigits.length)
    .fill(0)
    .concat(bDigits)

  const borrows: number[] = Array(maxLen).fill(0)
  let borrow = 0
  for (let i = maxLen - 1; i >= 0; i--) {
    const sub = aDigits[i] - bPad[i] - borrow
    if (sub < 0) {
      borrows[i] = 1
      borrow = 1
    } else {
      borrow = 0
    }
  }

  return { result, carries: borrows, resultDigits: getDigits(Math.abs(result)) }
}

function computeMultiplication(a: number, b: number) {
  const result = a * b
  const aDigits = getDigits(a)

  const carries: number[] = Array(aDigits.length).fill(0)
  let carry = 0
  for (let i = aDigits.length - 1; i >= 0; i--) {
    const prod = aDigits[i] * b + carry
    carry = Math.floor(prod / 10)
    carries[i] = carry
  }

  return { result, carries, resultDigits: getDigits(result) }
}

function VerticalCalc({
  a,
  b,
  op,
  onSubmit,
  disabled = false,
  attempt = 0,
  feedback = null,
  revealAnswer = null,
  immersive = false,
  autoSubmitOnMatch = false,
  fill = false,
  modeSwitch,
}: VerticalCalcProps) {
  const { carries: correctCarries, resultDigits: correctResult } = useMemo(() => {
    if (op === '+') return computeAddition(a, b)
    if (op === '-') return computeSubtraction(a, b)
    return computeMultiplication(a, b)
  }, [a, b, op])

  const resultLen = correctResult.length
  const aDigits = getDigits(a)
  const bDigits = getDigits(b)
  // The minuend can have more digits than the difference (1000 − 348 = 652),
  // so the column count must span the widest of both operands AND the result.
  const totalCols = Math.max(aDigits.length, bDigits.length, resultLen)

  const leftmostResult = totalCols - resultLen

  const [userCarries, setUserCarries] = useState<(number | null)[]>(() =>
    Array(totalCols).fill(null),
  )
  const [userResult, setUserResult] = useState<(number | null)[]>(() => Array(totalCols).fill(null))
  // Start on the rightmost result cell so typing works immediately (right→left).
  const [activeCell, setActiveCell] = useState<{ type: 'carry' | 'result'; idx: number }>(() => ({
    type: 'result',
    idx: totalCols - 1,
  }))
  const [graded, setGraded] = useState(false)
  const [locked, setLocked] = useState(false)
  // 进位/退位 row is optional scaffolding (never graded); shown by default.
  const [showCarry, setShowCarry] = useState(true)
  const autoSubmittedRef = useRef(false)

  // Plain handlers — React Compiler memoizes these; hand-tuned useCallback deps
  // here disagreed with its inference and forced it to skip the whole component.
  const handleDigitInput = (digit: number) => {
    if (disabled || locked) return
    if (activeCell.type === 'carry') {
      setUserCarries((prev) => {
        const next = [...prev]
        next[activeCell.idx] = digit
        return next
      })
      // Auto-advance to the next carry cell on the left.
      if (activeCell.idx > 0) {
        setActiveCell({ type: 'carry', idx: activeCell.idx - 1 })
      }
    } else {
      setUserResult((prev) => {
        const next = [...prev]
        next[activeCell.idx] = digit
        return next
      })
      // Auto-advance to the next result cell on the left.
      if (activeCell.idx > leftmostResult) {
        setActiveCell({ type: 'result', idx: activeCell.idx - 1 })
      }
    }
  }

  const handleDelete = () => {
    if (disabled || locked) return
    if (activeCell.type === 'carry') {
      setUserCarries((prev) => {
        const next = [...prev]
        next[activeCell.idx] = null
        return next
      })
    } else {
      setUserResult((prev) => {
        const next = [...prev]
        next[activeCell.idx] = null
        return next
      })
    }
  }

  const handleCheck = () => {
    if (locked) return

    const correctCarryFull = padLeft(correctCarries, totalCols)
    const correctResultFull = padLeft(correctResult, totalCols)
    const uc = userCarries.map((v) => v ?? 0)
    const ur = userResult.map((v) => v ?? 0)
    const carryCorrect = uc.every((v, i) => v === (correctCarryFull[i] ?? 0))
    const resultCorrect = ur.every((v, i) => v === (correctResultFull[i] ?? 0))

    onSubmit({
      // 进位行只做辅助，不参与判分：只看结果是否正确。
      correct: resultCorrect,
      carryCorrect,
      resultCorrect,
      userCarries: uc,
      userResult: ur,
    })
    if (immersive) {
      setLocked(true)
      return
    }
    setGraded(true)
    if (resultCorrect || attempt >= 1) {
      setLocked(true)
    }
    if (!resultCorrect) {
      const wrongCol = resultCols.find((c) => ur[c] !== (correctResultPad[c] ?? 0))
      if (wrongCol !== undefined) setActiveCell({ type: 'result', idx: wrongCol })
    }
  }

  // Editable result columns, right→left (个位 first). The answer is complete once
  // every one is filled — carry cells are optional scaffolding and never required.
  const resultCols: number[] = []
  for (let i = totalCols - 1; i >= leftmostResult; i--) resultCols.push(i)
  const resultComplete = resultCols.every((c) => userResult[c] !== null)

  // Mirror number-pad「答对即过」: full correct result row → submit without tapping ✓.
  useEffect(() => {
    if (!autoSubmitOnMatch || locked || disabled || autoSubmittedRef.current) return
    if (!resultComplete) return
    const correctResultFull = padLeft(correctResult, totalCols)
    const ur = userResult.map((v) => v ?? 0)
    const resultCorrect = ur.every((v, i) => v === (correctResultFull[i] ?? 0))
    if (!resultCorrect) return
    autoSubmittedRef.current = true
    handleCheck()
    // handleCheck closes over latest state; intentional once-per-complete trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSubmitOnMatch, locked, disabled, resultComplete, userResult, correctResult, totalCols])

  // Action key is value-based: 'Enter' jumps to the next empty cell (advancing left
  // through carry cells too) and only becomes '✓' once the result row is complete —
  // so tapping a cell out of order never surfaces ✓ with blanks still open.
  const handleAction = () => {
    if (resultComplete) {
      handleCheck()
      return
    }
    if (activeCell.type === 'carry' && activeCell.idx > 0) {
      setActiveCell({ type: 'carry', idx: activeCell.idx - 1 })
      return
    }
    const nextEmpty = resultCols.find((c) => userResult[c] === null)
    if (nextEmpty !== undefined) setActiveCell({ type: 'result', idx: nextEmpty })
  }

  const aPad = padLeft(aDigits, totalCols)
  const bPad = padLeft(bDigits, totalCols)
  const correctResultPad = padLeft(correctResult, totalCols)

  const geo = fill ? FILL_GEO : COMPACT_GEO
  const operandSize = { width: geo.answer.width, height: geo.operandHeight }

  // 加/乘是「进位」(carry, +)，减是「退位」(borrow, −)。符号只是固定的视觉提示，
  // 不参与输入、不可点选——孩子只在格子里填数字。
  const isSub = op === '-'
  const carryLabel = isSub ? '退位格' : '进位格'
  const carrySign = isSub ? '−' : '+'

  return (
    <div className={fill ? 'flex h-full w-full flex-col' : 'flex w-full flex-col'}>
      {/* Answer area — grows to fill, vertically centered above the keypad. In fill
          mode it's a size container so the 竖式 below can scale to its height. */}
      <div
        className={
          fill
            ? 'flex min-h-0 flex-1 flex-col items-center justify-center-safe gap-3 overflow-auto py-1'
            : 'flex flex-col items-center gap-4 overflow-x-auto'
        }
        style={fill ? { containerType: 'size' } : undefined}
      >
        {/* 进位格 toggle — auxiliary scaffolding, on by default, never graded */}
        <button
          type="button"
          onClick={() => setShowCarry((v) => !v)}
          disabled={locked}
          className="rounded-full px-3 py-1 text-[11px] font-extrabold transition-all select-none"
          style={{
            background: showCarry ? 'rgba(139,92,246,0.18)' : 'rgba(255,255,255,0.04)',
            border: `1px solid ${showCarry ? 'rgba(139,92,246,0.4)' : 'rgba(255,255,255,0.1)'}`,
            color: showCarry ? '#c4b5fd' : 'rgba(196,181,253,0.55)',
          }}
        >
          {showCarry ? `✓ ${carryLabel}` : `＋ ${carryLabel}`}
        </button>

        {/* Vertical layout + nearby answer-mode switch */}
        <div className="flex max-w-full shrink-0 flex-wrap items-center justify-center-safe gap-2.5">
          <div
            className={`shrink-0 rounded-2xl ${fill ? 'p-3' : 'p-4'}`}
            style={{
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            {/* First operand row */}
            <div className="flex justify-end gap-1">
              <div style={{ width: geo.lead }} />
              {aPad.map((d, i) => (
                <div
                  key={`a${i}`}
                  className="flex items-center justify-center font-black"
                  style={{ ...operandSize, fontSize: geo.digitFont, color: '#f5f3ff' }}
                >
                  {d !== null ? d : ''}
                </div>
              ))}
            </div>

            {/* Operator + second operand */}
            <div className="flex justify-end gap-1">
              <div
                className="flex items-center justify-center font-black"
                style={{
                  width: geo.lead,
                  height: geo.operandHeight,
                  fontSize: geo.digitFont,
                  color: 'rgba(196,181,253,0.6)',
                }}
              >
                {op}
              </div>
              {bPad.map((d, i) => (
                <div
                  key={`b${i}`}
                  className="flex items-center justify-center font-black"
                  style={{ ...operandSize, fontSize: geo.digitFont, color: '#f5f3ff' }}
                >
                  {d !== null ? d : ''}
                </div>
              ))}
            </div>

            {/* 进位/退位 — sit flush on the divider (paper habit: above the line, not in it) */}
            {showCarry && (
              <div
                className="mt-0.5 mb-0 grid justify-end gap-1"
                style={{ gridTemplateColumns: `${geo.lead} repeat(${totalCols}, ${geo.answer.width})` }}
              >
                <div />
                {userCarries.map((val, i) => {
                  const isActive = activeCell.type === 'carry' && activeCell.idx === i
                  return (
                    <button
                      key={`c${i}`}
                      type="button"
                      onClick={() =>
                        !disabled && !locked && setActiveCell({ type: 'carry', idx: i })
                      }
                      className="flex items-center justify-center justify-self-center rounded-t leading-none font-black transition-all select-none active:scale-[0.93]"
                      style={{
                        width: geo.carryW,
                        height: geo.carryH,
                        fontSize: geo.carryFont,
                        borderTop: isActive
                          ? '1px solid rgba(139,92,246,0.6)'
                          : '1px dashed rgba(196,181,253,0.4)',
                        borderLeft: isActive
                          ? '1px solid rgba(139,92,246,0.6)'
                          : '1px dashed rgba(196,181,253,0.4)',
                        borderRight: isActive
                          ? '1px solid rgba(139,92,246,0.6)'
                          : '1px dashed rgba(196,181,253,0.4)',
                        borderBottom: 'none',
                        borderRadius: '6px 6px 0 0',
                        background: isActive ? 'rgba(139,92,246,0.25)' : 'rgba(139,92,246,0.08)',
                        color: isActive
                          ? '#c4b5fd'
                          : val !== null
                            ? '#c4b5fd'
                            : 'rgba(196,181,253,0.4)',
                      }}
                    >
                      {val !== null ? (
                        <>
                          <span style={{ opacity: 0.5, marginRight: '2px', marginBottom: '2px' }}>
                            {carrySign}
                          </span>
                          {val}
                        </>
                      ) : (
                        '·'
                      )}
                    </button>
                  )
                })}
              </div>
            )}

            {/* Divider — flush under carry cells when shown */}
            <div
              className={`mb-2 border-t-2 ${showCarry ? '' : 'mt-1'}`}
              style={{ borderColor: 'rgba(196,181,253,0.25)' }}
            />

            {/* Result row */}
            <div className="flex justify-end gap-1">
              <div style={{ width: geo.lead }} />
              {userResult.map((val, i) => {
                // The result occupies only the rightmost `resultLen` columns; leading
                // columns (e.g. above the minuend's extra digit) are blank spacers.
                const editable = i >= totalCols - resultLen
                if (!editable) {
                  return <div key={`r${i}`} style={geo.answer} />
                }
                const correctVal = correctResultPad[i] ?? 0
                const isActive = activeCell?.type === 'result' && activeCell.idx === i
                const cellStyle = editableCellStyle({
                  isActive,
                  graded: graded && !immersive,
                  val,
                  correctVal,
                })

                return (
                  <button
                    key={`r${i}`}
                    type="button"
                    onClick={() =>
                      !disabled && !locked && setActiveCell({ type: 'result', idx: i })
                    }
                    className={`${VERTICAL_ANSWER_CELL_CLASS} transition-colors`}
                    style={{
                      ...geo.answer,
                      fontSize: geo.digitFont,
                      ...cellStyle,
                    }}
                  >
                    {val !== null ? val : ''}
                  </button>
                )
              })}
            </div>
          </div>
          {modeSwitch}
        </div>
      </div>

      <QuestionFeedbackHint feedback={immersive ? null : feedback} revealAnswer={revealAnswer} />

      {/* Number pad — keep slot when locked so the layout does not jump */}
      <div
        className={`mx-auto grid w-full max-w-[320px] grid-cols-3 gap-2.5 ${fill ? 'shrink-0 pt-4' : 'mt-4'} ${locked ? VERTICAL_KEYPAD_LOCKED_CLASS : ''}`}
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
          className={`h-14 rounded-2xl font-black transition-all select-none active:scale-[0.93] ${!resultComplete ? 'text-[15px]' : 'text-[24px]'}`}
          style={
            !resultComplete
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
          {!resultComplete ? 'Enter' : '✓'}
        </button>
      </div>
    </div>
  )
}

export default VerticalCalc
