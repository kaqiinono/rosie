import type { CalcSkeletonId, MixedOp, CalcQuestion } from '@rosie/core'
import { type AstNode, arityOf, makeQuestion, parseSignature, pickOne, randInt } from './calc-ast'
import { blockById, REMAINDER_BLOCK_IDS, type CalcBlock } from './calc-blocks'
import {
  buildReorderedProduct, buildReorderedSum, isReorderSkeleton, REORDER_LIMITS, reorderTerms,
  type ReorderSkeleton,
} from './calc-reorder'

export interface SkeletonMeta {
  id: CalcSkeletonId
  label: string
  needs: ('add' | 'sub' | 'mul' | 'div')[]
  paren: boolean
  coinBase: number
}

export const SKELETONS: SkeletonMeta[] = [
  { id: 'as',         label: '加减混合',         needs: ['add', 'sub'],              paren: false, coinBase: 2 },
  { id: 'md',         label: '乘除混合',         needs: ['mul', 'div'],              paren: false, coinBase: 2 },
  { id: 'as_reorder', label: '加减巧算',         needs: [],                          paren: false, coinBase: 2 },
  { id: 'md_reorder', label: '乘除巧算',         needs: [],                          paren: false, coinBase: 2 },
  { id: 'asm',        label: '加减与乘法',       needs: ['add', 'sub', 'mul'],       paren: false, coinBase: 3 },
  { id: 'asmd',       label: '加减乘除全混合',   needs: ['add', 'sub', 'mul', 'div'], paren: false, coinBase: 3 },
  { id: 'as_m_paren', label: '加减与乘法·带括号', needs: ['add', 'sub', 'mul'],       paren: true,  coinBase: 4 },
  { id: 'md_paren',   label: '乘除·带括号',       needs: ['mul', 'div'],              paren: true,  coinBase: 4 },
  { id: 'asmd_paren', label: '加减乘除·带括号',   needs: ['add', 'sub', 'mul', 'div'], paren: true,  coinBase: 4 },
]

export const skeletonMeta = (id: CalcSkeletonId): SkeletonMeta =>
  SKELETONS.find((s) => s.id === id)!

interface BlockBuckets {
  add: CalcBlock[]
  sub: CalcBlock[]
  mul: CalcBlock[]
  div: CalcBlock[]
}

function bucketize(op: MixedOp): BlockBuckets {
  const buckets: BlockBuckets = { add: [], sub: [], mul: [], div: [] }
  for (const id of new Set(op.blockIds)) {
    const block = blockById(id)
    if (!block || block.group === 'decimal' || block.group === 'fraction') continue
    // Mixed operations require exact integer sub-results at every step.
    if (REMAINDER_BLOCK_IDS.has(id)) continue
    buckets[block.group].push(block)
  }
  return buckets
}

function supports(meta: SkeletonMeta, b: BlockBuckets): boolean {
  return meta.needs.every((group) =>
    group === 'add' || group === 'sub' ? b.add.length + b.sub.length > 0 : b[group].length > 0,
  )
}

function term(blocks: CalcBlock[]) {
  const block = pickOne(blocks)
  const { ast, value } = block.sampleTerm()
  if (typeof ast === 'number' || typeof ast.left !== 'number' || typeof ast.right !== 'number') {
    throw new Error(`Invalid arithmetic pair for ${block.id}`)
  }
  return { ast, value, left: ast.left, right: ast.right }
}

function additiveTerm(b: BlockBuckets) {
  return term([...b.add, ...b.sub])
}

function factor(b: BlockBuckets): number {
  const block = pickOne(b.mul)
  if (block.sampleFactor) return block.sampleFactor()
  const { left, right } = term([block])
  if (block.id === 'mul:zeros' && right % 10 !== 0) return left
  return right
}

/** Two additive signs in every question. Keep both signs when both are selected. */
function buildAs(b: BlockBuckets): AstNode {
  if (b.add.length && b.sub.length) {
    const add = term(b.add)
    const sub = term(b.sub)
    if (add.value >= sub.right && Math.random() < 0.5) {
      return { op: 'sub', left: add.ast, right: sub.right }
    }
    return { op: 'add', left: sub.ast, right: add.right }
  }
  const first = additiveTerm(b)
  const second = additiveTerm(b)
  if (first.ast.op === 'add') return { op: 'add', left: first.ast, right: second.right }
  // With subtraction only, draw from the remaining amount instead of flipping the sign.
  const right = second.right <= first.value ? second.right : randInt(1, first.value)
  return { op: 'sub', left: first.ast, right }
}

/** Start with a selected exact quotient, then use a selected factor. */
function buildMd(b: BlockBuckets): AstNode {
  const division = term(b.div)
  const k = factor(b)
  const product: AstNode = { op: 'mul', left: division.ast, right: k }
  if (Math.random() < 0.5) return product
  const value = division.value * k
  const divisor = term(b.div).right
  if (value % divisor === 0) return { op: 'div', left: product, right: divisor }
  const extraFactor = factor(b)
  if (value * extraFactor <= 9999) return { op: 'mul', left: product, right: extraFactor }
  return product
}

/** Compose a selected additive operand with a complete product or quotient. */
function combine(b: BlockBuckets, other: ReturnType<typeof term>): AstNode {
  const { ast, left } = additiveTerm(b)
  if (ast.op === 'add') return { op: 'add', left, right: other.ast }
  return left >= other.value
    ? { op: 'sub', left, right: other.ast }
    : { op: 'sub', left: other.ast, right: left }
}

function buildAsmd(b: BlockBuckets): AstNode {
  const product = term(b.mul)
  const quotient = term(b.div)
  const [big, small] = product.value >= quotient.value ? [product, quotient] : [quotient, product]
  if (!b.sub.length) {
    const left = { op: 'add' as const, left: term(b.add).left, right: product.ast }
    return { op: 'add', left, right: quotient.ast }
  }
  if (!b.add.length) {
    const operand = term(b.sub).left
    if (operand <= big.value - small.value) {
      return { op: 'sub', left: { op: 'sub', left: big.ast, right: small.ast }, right: operand }
    }
    // When the sampled minuend is too small, construct it from the desired difference.
    const sum = big.value + small.value
    const start = operand >= sum ? operand : sum + operand
    return { op: 'sub', left: { op: 'sub', left: start, right: big.ast }, right: small.ast }
  }
  const a = additiveTerm(b).left
  const [plus, minus] = a + product.value >= quotient.value ? [product, quotient] : [quotient, product]
  return { op: 'sub', left: { op: 'add', left: a, right: plus.ast }, right: minus.ast }
}

function buildAsmdParen(b: BlockBuckets): AstNode {
  const inner = additiveTerm(b)
  const k = factor(b)
  const division = term(b.div)
  if ((inner.value * k) % division.right === 0) {
    return {
      op: 'div',
      left: { op: 'mul', left: inner.ast, right: k },
      right: division.right,
    }
  }
  // Some table combinations cannot divide (a ± b) × k exactly.
  // k × (a ± c ÷ d) retains the configured divisor and a depth of three.
  return { op: 'mul', left: k, right: combine(b, division) }
}

const BUILDERS: Record<Exclude<CalcSkeletonId, ReorderSkeleton>, (b: BlockBuckets) => AstNode> = {
  as: buildAs,
  md: buildMd,
  asm: (b) => combine(b, term(b.mul)),
  asmd: buildAsmd,
  as_m_paren: (b) => ({ op: 'mul', left: additiveTerm(b).ast, right: factor(b) }),
  // k × (c ÷ d) also works for prime divisors, unlike c ÷ (a × b).
  md_paren: (b) => ({ op: 'mul', left: factor(b), right: term(b.div).ast }),
  asmd_paren: buildAsmdParen,
}

export function assembleMixed(op: MixedOp, used?: ReadonlySet<string>): CalcQuestion {
  const meta = skeletonMeta(op.skeleton)
  if (isReorderSkeleton(op.skeleton)) {
    const ast = op.skeleton === 'as_reorder'
      ? buildReorderedSum(op.reorderLimit ?? 100, used)
      : buildReorderedProduct(used)
    return makeQuestion(ast, 'C', 'mixed', meta.coinBase)
  }
  const buckets = bucketize(op)
  if (!supports(meta, buckets)) throw new Error(`Incomplete mixed operation: ${op.id}`)
  return makeQuestion(BUILDERS[op.skeleton](buckets), 'C', 'mixed', meta.coinBase)
}

export function isMixedOpValid(op: MixedOp): boolean {
  if (op.skeleton === 'as_reorder') return REORDER_LIMITS.includes(op.reorderLimit ?? 100)
  if (op.skeleton === 'md_reorder') return true
  const meta = skeletonMeta(op.skeleton)
  return !!meta && supports(meta, bucketize(op))
}

/** Old mixed rows may contain a single-operation fallback, or a previous
 * skeleton saved under the same id. Never replay those as the current mix. */
export function matchesMixed(op: MixedOp, signature: string): boolean {
  const ast = parseSignature(signature)
  if (typeof ast === 'number' || arityOf(ast) < 2) return false
  if (isReorderSkeleton(op.skeleton)) {
    return reorderTerms(ast, op.reorderLimit ?? 100)?.kind === op.skeleton
  }
  if (reorderTerms(ast)) return false
  const allowed = bucketize(op)
  const meta = skeletonMeta(op.skeleton)
  const operations = new Set<string>()
  function visit(node: AstNode): boolean {
    if (typeof node === 'number') return Number.isInteger(node)
    operations.add(node.op)
    return meta.needs.includes(node.op) && allowed[node.op].length > 0 &&
      visit(node.left) && visit(node.right)
  }
  if (!visit(ast)) return false
  const additive = ast.op === 'add' || ast.op === 'sub'
  if (additive !== (op.skeleton === 'as' || op.skeleton === 'asm' || op.skeleton === 'asmd')) return false
  if (meta.needs.includes('add') && !operations.has('add') && !operations.has('sub')) return false
  if (op.skeleton === 'md_paren' && typeof ast.right === 'number') return false
  if (op.skeleton === 'asmd' && arityOf(ast) !== 4) return false
  return (!meta.needs.includes('mul') || operations.has('mul')) &&
    (!meta.needs.includes('div') || operations.has('div'))
}
