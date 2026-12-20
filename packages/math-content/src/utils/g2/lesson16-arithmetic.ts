import type { VerticalDigitPuzzleSpec, VerticalPuzzleCell } from '@rosie/core'

export type ArithmeticOp = '×' | '÷'
export type WorkLine = { digits: string; shift: number }
const line = (n: number | string, shift = 0): WorkLine => ({ digits: String(n), shift })

// For division a is the divisor, b is the quotient. A zero quotient digit has no subtraction row.
export function arithmeticLines(op: ArithmeticOp, a: number, b: number, remainder = 0) {
  if (op === '×') {
    const partials = b >= 10 ? [...String(b)].reverse()
      .flatMap((d, i) => d === '0' && i > 0 ? [] : [line(a * Number(d), i)]) : []
    return [line(a), line(b), ...partials, line(a * b)]
  }
  let rest = a * b + remainder
  const lines = [line(b), line(a + '/' + rest)]
  const digits = String(b)
  for (const [i, digit] of [...digits].entries()) {
    if (digit === '0') continue
    const shift = digits.length - 1 - i
    if (i > 0) lines.push(line(Math.floor(rest / 10 ** shift), shift))
    const part = a * Number(digit)
    lines.push(line(part, shift))
    rest -= part * 10 ** shift
  }
  return [...lines, line(rest)]
}

/** A question mark is an independent box. Other non-digit characters are named symbols.
 * A slash marks the division bracket. Neither the bracket nor trailing alignment occupies an answer slot. */
export function writtenPuzzle(
  op: ArithmeticOp, lines: WorkLine[], masks: string[], additionalSolutions: WorkLine[][] = [],
  mode: 'all' | 'any' = 'all',
): VerticalDigitPuzzleSpec {
  const solutionFills: Record<string, number> = {}
  let blank = 0
  const rows = lines.map(({ digits, shift }, i) => {
    const cells = [...masks[i]].map((c, j): VerticalPuzzleCell => {
      if (c === '/') return 'spacer'
      if (/\d/.test(c)) return Number(c)
      solutionFills['b' + blank++] = Number(digits[j])
      return c === '?' ? null : { sym: c }
    })
    return [...cells, ...Array<VerticalPuzzleCell>(shift).fill('spacer')]
  })
  for (const other of additionalSolutions) {
    masks.forEach((mask, i) => [...mask].forEach((c, j) => {
      if (!/[0-9/]/.test(c)) solutionFills['b' + blank++] = Number(other[i].digits[j])
    }))
  }
  return {
    op, operands: rows.slice(0, -1), result: rows[rows.length - 1], solutionFills,
    ...(op === '÷' && { dividendDigits: lines[1].digits.split('/')[1].length }),
    ...(additionalSolutions.length > 0 && (mode === 'any'
      ? { acceptedSolutionCount: 1 + additionalSolutions.length }
      : { requiredSolutionCount: 1 + additionalSolutions.length })),
  }
}
