import { evalAst, parseSignature, OP_SYMBOL } from './calc-ast'
import type { CalcQuestion, CalcAnswer } from '@rosie/core'

/** Glyph used for the hidden operand. Matches the blank form QuestionDisplay already supports. */
const BLANK = '□'

// Keep the answer discriminant intact for old clients reading last_answer_json.
type StoredInteger = Extract<CalcAnswer, { kind: 'int' }> & { inverseSide?: 'left' | 'right' }

export function mistakeAnswer(answer?: CalcAnswer, display?: string): CalcAnswer | null {
  if (!answer) return null
  if (answer.kind !== 'int' || !display?.includes(BLANK)) return answer
  const stored: StoredInteger = {
    ...answer,
    inverseSide: display.trimStart().startsWith(BLANK) ? 'left' : 'right',
  }
  return stored
}

function blankDisplay(left: number, symbol: string, right: number, result: number, hideRight: boolean) {
  return hideRight
    ? `${left} ${symbol} ${BLANK} = ${result}`
    : `${BLANK} ${symbol} ${right} = ${result}`
}

/** Legacy inverse mistakes saved only the hidden operand and the original signature. */
export function restoreInverseDisplay(signature: string, answer: StoredInteger): string | null {
  if (!/^(add|sub|mul|div)\(\d+,\d+\)$/.test(signature)) return null
  const ast = parseSignature(signature)
  if (typeof ast === 'number') return null
  const { op, left, right } = ast
  if (typeof left !== 'number' || typeof right !== 'number' || !OP_SYMBOL[op]) return null
  const result = evalAst(ast)
  if (!Number.isInteger(result)) return null
  if (!answer.inverseSide && answer.value === result) return null
  const hideRight = answer.inverseSide ? answer.inverseSide === 'right' : answer.value === right
  if ((hideRight ? right : left) !== answer.value) return null
  return blankDisplay(left, OP_SYMBOL[op], right, result, hideRight)
}

/**
 * Convert a single-op question into an inverse "blank" form, hiding one operand:
 *   add(48,57)=105  →  "48 + □ = 105" (answer 57)   or   "□ + 57 = 105" (answer 48)
 *
 * Returns null for anything that isn't a single binary op over two number leaves
 * (arity !== 1, or a parsed signature that isn't `{op, left:number, right:number}`).
 * Keeps signature / level / category / coinBase / isChallenge / source* so proficiency
 * and attribution continue tracking the same underlying fact.
 */
export function toInverseQuestion(q: CalcQuestion, hideRight = Math.random() < 0.5): CalcQuestion | null {
  if (q.arity !== 1) return null
  const ast = parseSignature(q.signature)
  if (typeof ast === 'number') return null
  const { op, left, right } = ast
  if (typeof left !== 'number' || typeof right !== 'number') return null

  if (q.answer.kind !== 'int') return null
  const c = q.answer.value

  const display = blankDisplay(left, OP_SYMBOL[op], right, c, hideRight)
  const answer: CalcAnswer = { kind: 'int', value: hideRight ? right : left }

  return { ...q, display, answer }
}
