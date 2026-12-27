import { answerToNumeric } from './calc-answer'
import { evalAst, parseSignature, type AstNode } from './calc-ast'
import { replayQuestion } from './calc-question-replay'

interface Features {
  answer: string
  operands: string[]
  simple: boolean
}

const patterns = new Set([10, 11, 100, 101, 110, 111])

// History may contain only signatures. Use the forward fact consistently,
// before the optional blank or vertical presentation is assigned.
function features(signature: string): Features | undefined {
  if (signature.startsWith('frac:')) {
    const question = replayQuestion({ signature, level: 0 })
    if (!question) return
    const value = answerToNumeric(question.answer)
    return { answer: String(value), operands: [], simple: value === 1 }
  }
  const ast = parseSignature(signature)
  if (typeof ast === 'number') return
  const value = evalAst(ast)
  if (!Number.isFinite(value)) return
  const operands: string[] = []
  let simple = false
  function visit(node: AstNode) {
    if (typeof node === 'number') return
    const { op, left, right } = node
    if (typeof left === 'number' && typeof right === 'number') {
      if (op === 'mul' || op === 'div') {
        operands.push(`${op}:${left}`)
        if (patterns.has(op === 'mul' ? left : left / right)) simple = true
      }
      return
    }
    visit(left)
    visit(right)
  }
  visit(ast)
  if (ast.op === 'div' && typeof ast.left === 'number' && typeof ast.right === 'number' &&
      Number.isInteger(ast.left) && Number.isInteger(ast.right) && !Number.isInteger(value)) {
    const quotient = Math.floor(value)
    const remainder = ast.left % ast.right
    operands.push(`quotient:${quotient}`, `remainder:${remainder}`)
    return { answer: `${quotient}…${remainder}`, operands, simple }
  }
  return { answer: String(Number(value.toFixed(2))), operands, simple }
}

/** Secondary ranking only. Never remove a fact or displace a scheduled review. */
export function createVariety(recent: Iterable<string>, reserved: Iterable<string>) {
  const cache = new Map<string, Features | undefined>()
  const history = new Map<string, number>()
  const answers = new Map<string, number>()
  const operands = new Map<string, number>()
  function get(signature: string) {
    if (!cache.has(signature)) cache.set(signature, features(signature))
    return cache.get(signature)
  }
  function increment(counts: Map<string, number>, key: string) {
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  function remember(signature: string) {
    const item = get(signature)
    if (!item) return
    increment(answers, item.answer)
    for (const key of item.operands) increment(operands, key)
  }
  for (const signature of recent) {
    const item = get(signature)
    if (item) increment(history, item.answer)
  }
  for (const signature of reserved) remember(signature)

  function penalty(signature: string, blockId?: string) {
    if (blockId === 'add:100-comp') return 0
    const item = get(signature)
    if (!item) return 0
    const count = answers.get(item.answer) ?? 0
    // Bound each cost so a narrow table can still fill its quota.
    let cost = count ? 12 + Math.min(6, count - 1) : 0
    for (const key of item.operands) {
      const n = operands.get(key) ?? 0
      if (n) cost += 4 + Math.min(3, n - 1)
    }
    return cost + (item.simple ? 0.75 : 0) + Math.min(4, history.get(item.answer) ?? 0) * 0.5
  }
  function draw(pool: string[], blockId?: string) {
    if (!pool.length) return undefined
    let best = pool.length - 1
    let cost = penalty(pool[best], blockId)
    for (let i = best - 1; i >= 0 && cost > 0; i--) {
      const next = penalty(pool[i], blockId)
      if (next < cost) {
        best = i
        cost = next
      }
    }
    return pool.splice(best, 1)[0]
  }
  return { remember, penalty, draw }
}
