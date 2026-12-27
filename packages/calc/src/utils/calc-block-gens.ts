// packages/calc/src/utils/calc-block-gens.ts
import { randInt, pickOne } from './calc-ast'

/** Ones-first digit list. */
export function digitsOf(n: number): number[] {
  const d: number[] = []
  let x = Math.abs(Math.trunc(n))
  if (x === 0) return [0]
  while (x > 0) {
    d.push(x % 10)
    x = Math.floor(x / 10)
  }
  return d
}

export function mulCarryMask(a: number, k: number): boolean[] {
  let carry = 0
  return digitsOf(a).map((digit) => {
    carry = Math.floor((digit * k + carry) / 10)
    return carry > 0
  })
}

export function hasAnyCarry(a: number, k: number): boolean {
  return mulCarryMask(a, k).some(Boolean)
}

/** Column addition: any digit sum (with incoming carry) ≥ 10. */
export function addHasCarry(a: number, b: number): boolean {
  let x = Math.abs(Math.trunc(a))
  let y = Math.abs(Math.trunc(b))
  let carry = 0
  while (x > 0 || y > 0) {
    const s = (x % 10) + (y % 10) + carry
    if (s >= 10) return true
    carry = 0
    x = Math.floor(x / 10)
    y = Math.floor(y / 10)
  }
  return false
}

/** Column subtraction a − b (a ≥ b): any digit needs a borrow. */
export function subHasBorrow(a: number, b: number): boolean {
  let x = Math.abs(Math.trunc(a))
  let y = Math.abs(Math.trunc(b))
  let borrow = 0
  while (x > 0 || y > 0) {
    const da = (x % 10) - borrow
    const db = y % 10
    if (da < db) return true
    borrow = 0
    x = Math.floor(x / 10)
    y = Math.floor(y / 10)
  }
  return false
}

/** Adjacent run of carries of length >= minRun (default 2). Zero digits never carry. */
export function hasConsecutiveCarries(a: number, k: number, minRun = 2): boolean {
  const mask = mulCarryMask(a, k)
  let run = 0
  for (const c of mask) {
    run = c ? run + 1 : 0
    if (run >= minRun) return true
  }
  return false
}

/** 2-digit dividend: tens digit not divisible by divisor → mid-step remainder. */
export function needsDivMidRemainder(dividend: number, divisor: number): boolean {
  if (dividend < 10 || dividend > 99 || divisor < 2) return false
  return Math.floor(dividend / 10) % divisor !== 0
}

export function enumerateComplementsTo100(): Array<[number, number]> {
  const out: Array<[number, number]> = []
  for (let a = 10; a <= 90; a++) {
    const b = 100 - a
    if (b < 10 || b > 90) continue
    out.push([a, b])
  }
  return out
}

/** Small constrained ranges are cheap to index once, including sparse no-carry blocks. */
export function pairSampler(
  left: [number, number],
  right: [number, number],
  accepts: (a: number, b: number) => boolean,
) {
  let pool: [number, number][] | undefined
  function pairs() {
    if (!pool) {
      pool = []
      for (let a = left[0]; a <= left[1]; a++) {
        for (let b = right[0]; b <= right[1]; b++) {
          if (accepts(a, b)) pool.push([a, b])
        }
      }
    }
    return pool
  }
  function sample(): [number, number] {
    const [a, b] = pickOne(pairs())
    return [a, b]
  }
  return Object.assign(sample, { pairs })
}

export function genAdd100Comp(): [number, number] {
  return pickOne(enumerateComplementsTo100())
}

export function genSubRound(): [number, number] {
  return Math.random() < 0.5 ? [100, randInt(10, 99)] : [1000, randInt(100, 999)]
}

export const mul2NoCarry = pairSampler([10, 99], [2, 9], (a, k) => !hasAnyCarry(a, k))
const mul2Carry = pairSampler([10, 99], [2, 9], hasAnyCarry)
export const mul3NoCarry = pairSampler([100, 999], [2, 9], (a, k) => !hasAnyCarry(a, k))
const mul3Carry = pairSampler([100, 999], [2, 9], hasAnyCarry)
const mul3Consecutive = pairSampler([100, 999], [2, 9], (a, k) => hasConsecutiveCarries(a, k))

export function genMul2d1d(carry: boolean): [number, number] {
  return carry ? mul2Carry() : mul2NoCarry()
}

/** Preserve the public consecutive-carry drill. The general carry block requests one or more. */
export function genMul3d1d(carry: boolean, minRun: 1 | 2 = 2): [number, number] {
  if (!carry) return mul3NoCarry()
  return minRun === 1 ? mul3Carry() : mul3Consecutive()
}

function exactDivision(borrow: boolean) {
  return pairSampler([20, 99], [2, 9], (a, d) =>
    a % d === 0 && a / d >= 10 && needsDivMidRemainder(a, d) === borrow,
  )
}

const divNoBorrow = exactDivision(false)
export const divBorrow = exactDivision(true)

export function genDiv2d1d(borrow: boolean): [number, number] {
  return borrow ? divBorrow() : divNoBorrow()
}

// At most two trailing zeros across both factors, so the product is at most 8100.
const ZERO_POWERS = [[1, 0], [2, 0], [0, 1], [1, 1], [0, 2]] as const

export function genZerosMul(): [number, number] {
  const [zA, zB] = pickOne(ZERO_POWERS)
  return [randInt(2, 9) * 10 ** zA, randInt(2, 9) * 10 ** zB]
}

export function genZerosDiv(): [number, number] {
  const [quotient, divisor] = genZerosMul()
  return [quotient * divisor, divisor]
}
