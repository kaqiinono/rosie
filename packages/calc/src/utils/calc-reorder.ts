import type { CalcSkeletonId } from '@rosie/core'
import { type AstNode, randInt, signatureOf } from './calc-ast'

export type ReorderSkeleton = 'as_reorder' | 'md_reorder'
export const REORDER_LIMITS = [20, 100, 1000] as const

export function isReorderSkeleton(id: CalcSkeletonId): id is ReorderSkeleton {
  return id === 'as_reorder' || id === 'md_reorder'
}

/** Match the displayed order, including when replaying a saved mistake.
 * Exclude immediate cancellations such as 3 ÷ 4 × 4. */
export function reorderTerms(ast: AstNode, limit = 1000): {
  kind: ReorderSkeleton; a: number; b: number; c: number
} | null {
  if (typeof ast === 'number' || typeof ast.left === 'number') return null
  const { left: a, right: b } = ast.left
  const c = ast.right
  if (typeof a !== 'number' || typeof b !== 'number' || typeof c !== 'number' ||
      ![a, b, c].every(n => Number.isSafeInteger(n) && n > 0) || b === c) return null
  if (ast.op === 'add' && ast.left.op === 'sub' && a < b && a + c >= b && a + c <= limit) {
    return { kind: 'as_reorder', a, b, c }
  }
  if (ast.op === 'mul' && ast.left.op === 'div' && a <= 50 && b <= 9 &&
      (c <= 9 || c === 2 * b) && a % b !== 0 && (a * c) % b === 0 && a * c <= 100 * b) {
    return { kind: 'md_reorder', a, b, c }
  }
  return null
}

function differenceThenSum(a: number, b: number, c: number): AstNode {
  return { op: 'add', left: { op: 'sub', left: a, right: b }, right: c }
}

/** Choose the positive sum first, then an amount that only the sum can cover.
 * On a collision walk the same range lazily, even if the RNG repeats forever. */
export function buildReorderedSum(limit: typeof REORDER_LIMITS[number], used?: ReadonlySet<string>): AstNode {
  const sum = Math.max(randInt(3, limit), randInt(3, limit))
  const a = randInt(1, sum - 2)
  const c = sum - a
  const b = randInt(a + 1, sum)
  const first = differenceThenSum(a, b === c ? b + 1 : b, c)
  if (!used?.has(signatureOf(first))) return first
  for (let total = limit; total >= 3; total--) {
    for (let left = 1; left <= total - 2; left++) {
      for (let minus = left + 1; minus <= total; minus++) {
        if (minus === total - left) continue
        const next = differenceThenSum(left, minus, total - left)
        if (!used.has(signatureOf(next))) return next
      }
    }
  }
  return first
}

// A one-digit divisor and a table multiplier or twice the divisor. The latter
// includes 5 and 7 without reducing the exercise to cancelling identical terms.
function divisionPool(): AstNode[] {
  const pool: AstNode[] = []
  for (let b = 2; b <= 9; b++) {
    for (let c = 2; c <= Math.max(9, 2 * b); c++) {
      for (let a = 1; a <= 50; a++) {
        const ast: AstNode = { op: 'mul', left: { op: 'div', left: a, right: b }, right: c }
        if (reorderTerms(ast)) pool.push(ast)
      }
    }
  }
  return pool
}

let divisions: AstNode[] | undefined

export function buildReorderedProduct(used?: ReadonlySet<string>): AstNode {
  const pool = (divisions ??= divisionPool())
  const start = randInt(0, pool.length - 1)
  for (let i = 0; i < pool.length; i++) {
    const ast = pool[(start + i) % pool.length]
    if (!used?.has(signatureOf(ast))) return ast
  }
  return pool[start]
}
