import type { CalcAnswer, CalcProblemState, CalcQuestion } from '@rosie/core'
import { arityOf, evalAst, makeQuestion, parseSignature, signatureToDisplay } from './calc-ast'
import { blockById } from './calc-blocks'
import { decimalAnswer, fractionAnswer, remainderAnswer } from './calc-answer'

function fractionResult(signature: string): CalcAnswer | null {
  const match = /^frac:(add|sub|mul|div)\((\d+)\/(\d+),(\d+)(?:\/(\d+))?\)$/.exec(signature)
  if (!match) return null
  const [, op, left, den, right, den2] = match
  const a = Number(left), b = Number(den), c = Number(right), d = Number(den2 ?? 1)
  if (!b || !d || (op === 'div' && !c)) return null
  if (op === 'mul') return fractionAnswer(a * c, b * d)
  if (op === 'div') return fractionAnswer(a * d, b * c)
  if (b === d) return fractionAnswer(op === 'add' ? a + c : a - c, b)
  return fractionAnswer(a * d + (op === 'add' ? b * c : -b * c), b * d)
}

/** Rebuild the forward question with the correct input pad, even when the last
 * mistake was an inverse blank. Carried mistakes retain their own presentation. */
export function replayQuestion(
  state: Pick<CalcProblemState, 'signature' | 'blockId' | 'mixedOpId' | 'level'>,
): CalcQuestion | null {
  const { signature, blockId, mixedOpId, level } = state
  const block = blockId ? blockById(blockId) : undefined
  const source = block ? { sourceBlockId: blockId } : { sourceMixedOpId: mixedOpId }
  const category = !block && mixedOpId ? 'mixed'
    : /^(frac:)?(add|sub)\(/.test(signature) ? 'addsub' : 'muldiv'
  if (signature.startsWith('frac:')) {
    const answer = fractionResult(signature)
    return answer && {
      ...source, signature, category, level, answer, display: signatureToDisplay(signature) + ' = ?',
      arity: 1, coinBase: 2, isChallenge: false,
    }
  }
  const ast = parseSignature(signature)
  if (typeof ast === 'number' || arityOf(ast) > 4) return null
  const value = evalAst(ast)
  if (!Number.isFinite(value) || value < 0) return null
  const question = {
    ...makeQuestion(ast, level, category, category === 'addsub' ? 1 : 2),
    ...source,
  }
  if (block?.group === 'decimal') {
    const places = block.id === 'dec:add2' ? 2 : 1
    return { ...question, answer: decimalAnswer(Number(value.toFixed(places)), places), coinBase: 2 }
  }
  if (blockId === 'div:rem' && ast.op === 'div' &&
      typeof ast.left === 'number' && typeof ast.right === 'number') {
    return { ...question, answer: remainderAnswer(Math.floor(value), ast.left % ast.right) }
  }
  return Number.isInteger(value) ? question : null
}
