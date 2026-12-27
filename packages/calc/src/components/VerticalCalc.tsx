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
  immersive?: boolean
  /** Same as number-pad: when result row is complete and correct, submit without tapping ✓. */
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

/** Right-align `arr` into a `len`-wide row, padding the left with nulls (blanks). */
function padLeft<T>(arr: readonly T[], len: number): (T | null)[] {
  const pad = Math.max(0, len - arr.length)
  return Array<T | null>(pad)
    .fill(null)
    .concat(arr as T[])
}

function VerticalCalc({
  a,
  b,
  op,
  onSubmit,
  disabled = false,
  attempt = 0,
  immersive = false,
  autoSubmitOnMatch = false,
  carryAssistEnabled = true,
  fill = false,
}: VerticalCalcProps) {
  const { correctResult, totalCols, aPad, bPad, correctCarries } = useMemo(() => {
    const correctResult = getDigits(op === '+' ? a + b : op === '-' ? a - b : a * b)
    const aDigits = getDigits(a)
    const bDigits = getDigits(b)
    // 1000 − 348 的得数比被减数短，484 × 6 的得数比被乘数长。
    const totalCols = Math.max(aDigits.length, bDigits.length, correctResult.length)
    const aPad = padLeft(aDigits, totalCols)
    const bPad = padLeft(bDigits, totalCols)
    const correctCarries = incomingCarries(aPad.map((digit, col) => {
      const other = bPad[col]
      if (digit === null && other === null) return null
      if (op === '×') return (digit ?? 0) * b
      return (digit ?? 0) + (op === '+' ? 1 : -1) * (other ?? 0)
    }))
    return { correctResult, totalCols, aPad, bPad, correctCarries }
  }, [a, b, op])

  const leftmostResult = totalCols - correctResult.length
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
  const [showCarry, setShowCarry] = useState(carryAssistEnabled)
  const autoSubmittedRef = useRef(false)
  const { scrollArea, activeButton } = useVerticalFocus(activeCell)

  const toggleCarry = () => {
    setShowCarry(!showCarry)
    if (activeCell.type === 'carry') setActiveCell({ type: 'result', idx: activeCell.idx })
  }

  const handleDigitInput = (digit: number) => {
    if (disabled || locked) return
    const { type, idx } = activeCell
    if (type === 'carry') {
      setUserCarries(prev => prev.map((value, col) => col === idx ? digit : value))
      setActiveCell({ type: 'result', idx })
      return
    }
    setUserResult(prev => prev.map((value, col) => col === idx ? digit : value))
    if (idx > leftmostResult) {
      const next = idx - 1
      const needsCarry = showCarry && correctCarries[next] && userCarries[next] === null
      setActiveCell({ type: needsCarry ? 'carry' : 'result', idx: next })
    }
  }

  const handleDelete = () => {
    if (disabled || locked) return
    let { type, idx } = activeCell
    // 自动跳到了空格时，退格应能修改上一次输入。
    const current = type === 'carry' ? userCarries[idx] : userResult[idx]
    if (current === null) {
      if (type === 'result' && showCarry && userCarries[idx] !== null) {
        type = 'carry'
      } else if (idx < totalCols - 1) {
        type = 'result'
        idx++
      }
      setActiveCell({ type, idx })
    }
    const setValue = type === 'carry' ? setUserCarries : setUserResult
    setValue(prev => prev.map((value, col) => col === idx ? null : value))
  }

  const handleCheck = () => {
    if (locked) return

    const correctResultFull = padLeft(correctResult, totalCols)
    const uc = userCarries.map((v) => v ?? 0)
    const ur = userResult.map((v) => v ?? 0)
    const carryCorrect = uc.every((v, i) => v === (correctCarries[i] ?? 0))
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

  // 「下一格」允许跳过辅助格，得数填满后才变成确认。
  const handleAction = () => {
    if (resultComplete) {
      handleCheck()
      return
    }
    if (activeCell.type === 'carry') {
      setActiveCell({ type: 'result', idx: activeCell.idx })
      return
    }
    const nextEmpty = resultCols.find((c) => userResult[c] === null)
    if (nextEmpty !== undefined) setActiveCell({ type: 'result', idx: nextEmpty })
  }

  const correctResultPad = padLeft(correctResult, totalCols)

  // Operand digits, carry marks and answers share column centers.
  const lead = fill ? 'clamp(24px, 10cqw, 44px)' : '48px'
  const size = fill ? verticalAnswerSize(totalCols, lead, '23cqh') : '56px'
  const answerSize = { width: size, height: fill ? size : 64 }
  const digitFont = fill ? `clamp(20px, min(13cqh, ${size} * 0.6), 40px)` : 30
  const operandSize = {
    width: size,
    height: fill ? `clamp(24px, 20cqh, ${size})` : 64,
    fontSize: digitFont,
  }

  // 加/乘是「进位」(carry, +)，减是「退位」(borrow, −)。符号只是固定的视觉提示，
  // 不参与输入、不可点选——孩子只在格子里填数字。
  const isSub = op === '-'
  const carryLabel = isSub ? '退位格' : '进位格'
  const carrySign = isSub ? '−' : '+'

  return (
    <div className={fill ? 'calc-workspace' : 'flex w-full flex-col gap-3'}>
      <div
        ref={scrollArea}
        className={fill ? 'calc-problem flex overflow-auto' : 'flex overflow-x-auto'}
        style={fill ? { containerType: 'size' } : undefined}
      >
        <div className="m-auto w-max shrink-0 py-1 font-black text-[#f2f4fb] tabular-nums">
          <CarryAssistToggle
            label={carryLabel}
            enabled={showCarry}
            onToggle={toggleCarry}
            disabled={locked || disabled}
          />

          {[aPad, bPad].map((digits, row) => (
            <div key={row} className="flex items-center justify-end gap-1 leading-none">
              <div className="text-center text-[#bbc9de]" style={{ width: lead, fontSize: digitFont }}>
                {row === 1 && op}
              </div>
              {digits.map((digit, i) => (
                <div key={i} className="flex items-center justify-center" style={operandSize}>
                  {digit}
                </div>
              ))}
            </div>
          ))}

          {showCarry && (
            <div
              className="mt-0.5 grid justify-end gap-1"
              style={{ gridTemplateColumns: `${lead} repeat(${totalCols}, ${size})` }}
            >
              <div />
              {userCarries.map((val, i) => {
                if (i < leftmostResult || correctCarries[i] === null) return <div key={i} />
                const isActive = activeCell.type === 'carry' && activeCell.idx === i
                return (
                  <button
                    key={i}
                    ref={isActive ? activeButton : undefined}
                    type="button"
                    disabled={disabled || locked}
                    aria-label={`${carryLabel}，从右第 ${totalCols - i} 格${val !== null ? `，已输入 ${val}` : ''}`}
                    aria-pressed={isActive}
                    onClick={() => setActiveCell({ type: 'carry', idx: i })}
                    className={VERTICAL_CARRY_CLASS}
                    style={{
                      width: fill ? `min(${size}, 46px)` : 56,
                      height: fill ? 'clamp(16px, 8cqh, 28px)' : 24,
                      fontSize: fill ? 'clamp(11px, 4.5cqh, 16px)' : 12,
                    }}
                  >
                    {val !== null ? `${carrySign}${val}` : '·'}
                  </button>
                )
              })}
            </div>
          )}

          <div className={`mb-1.5 border-t-2 border-[#8799b4] ${showCarry ? '' : 'mt-1'}`} />
          <div className="flex justify-end gap-1">
            <div style={{ width: lead }} />
            {userResult.map((val, i) => {
              if (i < leftmostResult) return <div key={i} style={answerSize} />
              const isActive = activeCell.type === 'result' && activeCell.idx === i
              return (
                <button
                  key={i}
                  ref={isActive ? activeButton : undefined}
                  type="button"
                  disabled={disabled || locked}
                  aria-label={`得数，从右第 ${totalCols - i} 格${val !== null ? `，已输入 ${val}` : ''}`}
                  aria-pressed={isActive}
                  onClick={() => setActiveCell({ type: 'result', idx: i })}
                  className={VERTICAL_ANSWER_CELL_CLASS}
                  style={{
                    ...answerSize,
                    fontSize: digitFont,
                    ...editableCellStyle({
                      isActive,
                      graded: !immersive && (graded || (autoSubmitOnMatch && resultComplete)),
                      val,
                      correctVal: correctResultPad[i] ?? 0,
                    }),
                  }}
                >
                  {val}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <CalcKeypad
        onDigit={handleDigitInput}
        onDelete={handleDelete}
        onAction={handleAction}
        action={resultComplete ? 'submit' : 'next'}
        disabled={locked || disabled}
      />
    </div>
  )
}

export default VerticalCalc
