import {
  AstNode, CalcOp, makeQuestion, OP_SYMBOL, parseSignature, randInt, pickOne, signatureOf,
} from './calc-ast'
import type { CalcCategory, CalcQuestion } from '@rosie/core'
import { decimalAnswer, fractionAnswer, remainderAnswer } from './calc-answer'
import { coverageUniverse } from './calc-coverage'
import {
  addHasCarry,
  genAdd100Comp,
  genSubRound,
  genMul2d1d,
  genMul3d1d,
  genZerosMul,
  genZerosDiv,
  divBorrow,
  mul2NoCarry,
  mul3NoCarry,
  pairSampler,
  subHasBorrow,
} from './calc-block-gens'

export interface CalcBlock {
  id: string
  op: CalcOp
  label: string
  group: 'add' | 'sub' | 'mul' | 'div' | 'decimal' | 'fraction'
  generateSingle(): CalcQuestion
  /** Small constrained pools can rank every fact without changing report coverage. */
  candidatePairs?(): readonly [number, number][]
  sampleTerm(): { ast: AstNode; value: number }
  /** Preserve a selected table when the skeleton only has room for one factor. */
  sampleFactor?(): number
}

function addBlock(id: string, label: string, gen: () => [number, number]): CalcBlock {
  return {
    id, op: 'add', label, group: 'add',
    generateSingle() {
      const [a, b] = gen()
      return makeQuestion({ op: 'add', left: a, right: b }, 0, 'addsub', 1)
    },
    sampleTerm() {
      const [a, b] = gen()
      return { ast: { op: 'add', left: a, right: b }, value: a + b }
    },
  }
}
function subBlock(id: string, label: string, gen: () => [number, number]): CalcBlock {
  return {
    id, op: 'sub', label, group: 'sub',
    generateSingle() {
      const [a, b] = gen()
      return makeQuestion({ op: 'sub', left: a, right: b }, 0, 'addsub', 1)
    },
    sampleTerm() {
      const [a, b] = gen()
      return { ast: { op: 'sub', left: a, right: b }, value: a - b }
    },
  }
}
type PairGenerator = (() => [number, number]) & { pairs?: CalcBlock['candidatePairs'] }

function mulBlock(id: string, label: string, gen: PairGenerator): CalcBlock {
  return {
    id, op: 'mul', label, group: 'mul',
    candidatePairs: gen.pairs,
    generateSingle() {
      const [a, b] = gen()
      return makeQuestion({ op: 'mul', left: a, right: b }, 0, 'muldiv', 2)
    },
    sampleTerm() {
      const [a, b] = gen()
      return { ast: { op: 'mul', left: a, right: b }, value: a * b }
    },
  }
}
function divisionQuestion([left, right]: [number, number]) {
  return makeQuestion({ op: 'div', left, right }, 0, 'muldiv', 2)
}

function divBlock(id: string, label: string, gen: PairGenerator): CalcBlock {
  return {
    id, op: 'div', label, group: 'div',
    candidatePairs: gen.pairs,
    generateSingle() {
      return divisionQuestion(gen())
    },
    sampleTerm() {
      const [a, b] = gen()
      return { ast: { op: 'div', left: a, right: b }, value: a / b }
    },
  }
}
function remainderBlock(id: string, label: string): CalcBlock {
  const gen = pairSampler([5, 89], [2, 9], (a, d) => a >= 2 * d && a < 10 * d && a % d !== 0)
  return {
    id,
    op: 'div',
    label,
    group: 'div',
    candidatePairs: gen.pairs,
    generateSingle(): CalcQuestion {
      const [dividend, divisor] = gen()
      return {
        display: `${dividend} ÷ ${divisor} = ?`,
        signature: `div(${dividend},${divisor})`,
        arity: 1,
        level: 0,
        answer: remainderAnswer(Math.floor(dividend / divisor), dividend % divisor),
        isChallenge: false,
        category: 'muldiv',
        coinBase: 2,
      }
    },
    sampleTerm() {
      // Remainder blocks shouldn't compose into mixed ops; provide a benign exact-div term.
      const d = randInt(2, 9)
      const q = randInt(2, 9)
      return { ast: { op: 'div', left: d * q, right: d }, value: q }
    },
  }
}

function decimalBlock(
  id: string,
  label: string,
  gen: () => { left: number; right: number; op: CalcOp; value: number; places: number },
): CalcBlock {
  return {
    id,
    op: 'add',
    label,
    group: 'decimal',
    generateSingle(): CalcQuestion {
      const { left, right, op, value, places } = gen()
      const category: CalcCategory = op === 'add' || op === 'sub' ? 'addsub' : 'muldiv'
      return {
        display: `${String(left)} ${OP_SYMBOL[op]} ${String(right)} = ?`,
        signature: `${op}(${left},${right})`,
        arity: 1,
        level: 0,
        answer: decimalAnswer(value, places),
        isChallenge: false,
        category,
        coinBase: 2,
      }
    },
    sampleTerm() {
      const a = randInt(2, 9)
      return { ast: a, value: a }
    },
  }
}

type Frac = { num: number; den: number }

function fractionBlock(
  id: string,
  label: string,
  gen: () => { left: Frac; right: Frac | number; op: CalcOp; value: Frac },
): CalcBlock {
  const fmt = (x: Frac | number): string => (typeof x === 'number' ? String(x) : `${x.num}/${x.den}`)
  return {
    id,
    op: 'add',
    label,
    group: 'fraction',
    generateSingle(): CalcQuestion {
      const { left, right, op, value } = gen()
      const category: CalcCategory = op === 'add' || op === 'sub' ? 'addsub' : 'muldiv'
      return {
        display: `${fmt(left)} ${OP_SYMBOL[op]} ${fmt(right)} = ?`,
        signature: `frac:${op}(${fmt(left)},${fmt(right)})`,
        arity: 1,
        level: 0,
        answer: fractionAnswer(value.num, value.den),
        isChallenge: false,
        category,
        coinBase: 2,
      }
    },
    sampleTerm() {
      const a = randInt(2, 9)
      return { ast: a, value: a }
    },
  }
}

/** Direct drills and random fills share the same ordered facts as daily coverage. */
function corePair(id: string): () => [number, number] {
  return () => {
    const universe = coverageUniverse(id)
    if (!universe) throw new Error(`Missing calc universe: ${id}`)
    const ast = parseSignature(universe.signatureAt(randInt(0, universe.size - 1)))
    if (typeof ast === 'number' || typeof ast.left !== 'number' || typeof ast.right !== 'number') {
      throw new Error(`Expected a number pair in ${id}`)
    }
    return [ast.left, ast.right]
  }
}

const addGen = {
  r10: corePair('add:10'),
  r20a: corePair('add:20a'),
  r20b: corePair('add:20b'),
  r100a: pairSampler([1, 99], [1, 99], (a, b) =>
    Math.max(a, b) >= 10 && a + b < 100 && !addHasCarry(a, b)),
  r100b: pairSampler([1, 99], [1, 99], (a, b) =>
    Math.max(a, b) >= 10 && a + b <= 100 && addHasCarry(a, b)),
  r1000: (): [number, number] => { const a = randInt(100, 899); return [a, randInt(50, Math.min(999 - a, 500))] },
  r10000: (): [number, number] => { const a = randInt(1000, 8000); return [a, randInt(500, Math.min(9999 - a, 3000))] },
}
const subGen = {
  r10: corePair('sub:10'),
  r20a: corePair('sub:20a'),
  r20b: corePair('sub:20b'),
  r100a: pairSampler([20, 99], [1, 98], (a, b) => b < a && !subHasBorrow(a, b)),
  r100b: pairSampler([20, 100], [1, 99], (a, b) => b < a && subHasBorrow(a, b)),
  r1000: (): [number, number] => { const a = randInt(100, 999); return [a, randInt(50, a - 1)] },
  r10000: (): [number, number] => { const a = randInt(1000, 9999); return [a, randInt(100, a - 1)] },
}
function mulKeyBlock(id: string, label: string, keys: readonly number[], max: number): CalcBlock {
  const sampleFactor = () => pickOne(keys)
  return {
    ...mulBlock(id, label, () => {
      const k = sampleFactor(), o = randInt(2, max)
      return Math.random() < 0.5 ? [k, o] : [o, k]
    }),
    sampleFactor,
  }
}
function mulBoth(min: number, max: number) {
  return (): [number, number] => [randInt(min, max), randInt(min, max)]
}
function divKey(divisors: readonly number[], qMin: number, qMax: number) {
  return (): [number, number] => { const d = pickOne(divisors), q = randInt(qMin, qMax); return [d * q, d] }
}
function divRange(dMin: number, dMax: number, qMin: number, qMax: number) {
  return (): [number, number] => { const d = randInt(dMin, dMax), q = randInt(qMin, qMax); return [d * q, d] }
}

// A two-digit quotient has no intermediate remainder iff its ones digit
// times the divisor fits in one digit. The dividend can then have 2 or 3 digits.
const multiDivisionGroups: [number, number][][] = []
for (let quotient = 10; quotient <= 99; quotient++) {
  const pairs: [number, number][] = []
  for (let d = 2; d <= 9 && (quotient % 10) * d < 10; d++) {
    pairs.push([quotient * d, d])
  }
  if (pairs.length) multiDivisionGroups.push(pairs)
}

export function constrainedSignatures(block: CalcBlock) {
  const pairs = block.id === 'div:multi' ? multiDivisionGroups.flat() : block.candidatePairs?.()
  return pairs?.map(([left, right]) => signatureOf({ op: block.op, left, right }))
}

/** Sample quotients equally, even when 10 or 11 has more compatible divisors. */
export function multiDivisionSampler(used: ReadonlySet<string>) {
  let fewest = Infinity
  const choices: [number, number][][] = []
  for (const group of multiDivisionGroups) {
    const available = group.filter(([left, right]) => !used.has(signatureOf({ op: 'div', left, right })))
    if (!available.length) continue
    const hits = group.length - available.length
    if (hits < fewest) {
      fewest = hits
      choices.length = 0
    }
    if (hits === fewest) choices.push(available)
  }
  return choices.length ? () => divisionQuestion(pickOne(pickOne(choices))) : undefined
}

// Keep a fractional dividend so e.g. 5 ÷ 2 belongs only to remainder practice.
const decimalDivision = pairSampler([11, 89], [2, 9], (q, d) => (q * d) % 10 !== 0)

export const BLOCKS: CalcBlock[] = [
  addBlock('add:10', '10 以内', addGen.r10),
  addBlock('add:20a', '20 以内不进位', addGen.r20a),
  addBlock('add:20b', '20 以内进位', addGen.r20b),
  addBlock('add:100a', '100 以内不进位', addGen.r100a),
  addBlock('add:100b', '100 以内进位', addGen.r100b),
  addBlock('add:100-comp', '100 以内凑整', genAdd100Comp),
  addBlock('add:1000', '1000 以内', addGen.r1000),
  addBlock('add:10000', '万以内', addGen.r10000),
  subBlock('sub:10', '10 以内', subGen.r10),
  subBlock('sub:20a', '20 以内不退位', subGen.r20a),
  subBlock('sub:20b', '20 以内退位', subGen.r20b),
  subBlock('sub:100a', '100 以内不退位', subGen.r100a),
  subBlock('sub:100b', '100 以内退位', subGen.r100b),
  subBlock('sub:round', '整百/整千减多位数', genSubRound),
  subBlock('sub:1000', '1000 以内', subGen.r1000),
  subBlock('sub:10000', '万以内', subGen.r10000),
  mulKeyBlock('mul:25', '×2、5', [2, 5], 9),
  mulKeyBlock('mul:34', '×3、4', [3, 4], 9),
  mulKeyBlock('mul:67', '×6、7', [6, 7], 9),
  mulKeyBlock('mul:89', '×8、9', [8, 9], 9),
  mulBlock('mul:29', '2-9 综合', mulBoth(2, 9)),
  mulKeyBlock('mul:1012', '×10-12', [10, 11, 12], 12),
  mulKeyBlock('mul:1319', '×13-19', [13, 14, 15, 16, 17, 18, 19], 19),
  mulBlock('mul:219', '2-19 综合', mulBoth(2, 19)),
  mulBlock('mul:2d1d-nc', '两位数×一位数（不进位）', mul2NoCarry),
  mulBlock('mul:2d1d-c', '两位数×一位数（进位）', () => genMul2d1d(true)),
  mulBlock('mul:3d1d-nc', '三位数×一位数（不进位）', mul3NoCarry),
  mulBlock('mul:3d1d-c', '三位数×一位数（进位）', () => genMul3d1d(true, 1)),
  mulBlock('mul:zeros', '整十/整百乘法', genZerosMul),
  mulBlock('mul:2d', '两位数×两位数', mulBoth(10, 99)),
  divBlock('div:25', '÷2、5', divKey([2, 5], 2, 9)),
  divBlock('div:34', '÷3、4', divKey([3, 4], 2, 9)),
  divBlock('div:69', '÷6-9', divKey([6, 7, 8, 9], 2, 9)),
  divBlock('div:29', '÷2-9 综合', divRange(2, 9, 2, 9)),
  divBlock('div:1012', '÷10-12', pairSampler([20, 144], [10, 12], (a, d) =>
    a % d === 0 && a / d >= 2 && a / d <= 12)),
  divBlock('div:1319', '÷13-19', divKey([13, 14, 15, 16, 17, 18, 19], 2, 19)),
  divBlock('div:219', '÷2-19 综合', divRange(2, 19, 2, 19)),
  divBlock('div:multi', '多位数÷一位数', () => pickOne(pickOne(multiDivisionGroups))),
  divBlock('div:2d1d-borrow', '两位数÷一位数（满十）', divBorrow),
  divBlock('div:zeros', '整十/整百除法', genZerosDiv),
  remainderBlock('div:rem', '有余数除法'),
  decimalBlock('dec:add1', '一位小数加减', () => {
    const isAdd = Math.random() < 0.5
    const a = randInt(1, 8) * 10 + randInt(1, 9)
    const b = randInt(1, 8) * 10 + randInt(1, 9)
    if (isAdd) return { left: a / 10, right: b / 10, op: 'add', value: (a + b) / 10, places: 1 }
    const hi = Math.max(a, b)
    const lo = Math.min(a, b)
    return { left: hi / 10, right: lo / 10, op: 'sub', value: (hi - lo) / 10, places: 1 }
  }),
  decimalBlock('dec:add2', '两位小数加减', () => {
    const isAdd = Math.random() < 0.5
    const a = randInt(1, 8) * 100 + randInt(1, 9) * 10 + randInt(1, 9)
    const b = randInt(1, 8) * 100 + randInt(1, 9) * 10 + randInt(1, 9)
    if (isAdd) return { left: a / 100, right: b / 100, op: 'add', value: (a + b) / 100, places: 2 }
    const hi = Math.max(a, b)
    const lo = Math.min(a, b)
    return { left: hi / 100, right: lo / 100, op: 'sub', value: (hi - lo) / 100, places: 2 }
  }),
  decimalBlock('dec:mulInt', '小数×整数', () => {
    const a = randInt(1, 8) * 10 + randInt(1, 9)
    const k = randInt(2, 9)
    return { left: a / 10, right: k, op: 'mul', value: (a * k) / 10, places: 1 }
  }),
  decimalBlock('dec:divInt', '小数÷整数', () => {
    const [q, d] = decimalDivision()
    return { left: (q * d) / 10, right: d, op: 'div', value: q / 10, places: 1 }
  }),
  fractionBlock('frac:add-same', '同分母加减', () => {
    const den = randInt(3, 9)
    if (Math.random() < 0.5) {
      const a = randInt(1, den - 1)
      const b = randInt(1, den - 1)
      return { left: { num: a, den }, right: { num: b, den }, op: 'add', value: { num: a + b, den } }
    }
    const a = randInt(2, den - 1)
    const b = randInt(1, a - 1)
    return { left: { num: a, den }, right: { num: b, den }, op: 'sub', value: { num: a - b, den } }
  }),
  fractionBlock('frac:add-diff', '异分母加减', () => {
    for (let t = 0; t < 12; t++) {
      const d1 = randInt(2, 6)
      const d2 = pickOne([2, 3, 4, 5, 6].filter((x) => x !== d1))
      const a = randInt(1, d1 - 1)
      const b = randInt(1, d2 - 1)
      const isAdd = Math.random() < 0.5
      let L = { num: a, den: d1 }
      let R = { num: b, den: d2 }
      if (!isAdd && L.num * R.den < R.num * L.den) [L, R] = [R, L]
      const num = isAdd ? L.num * R.den + R.num * L.den : L.num * R.den - R.num * L.den
      if (num > 0) return { left: L, right: R, op: isAdd ? 'add' : 'sub', value: { num, den: L.den * R.den } }
    }
    return { left: { num: 1, den: 2 }, right: { num: 1, den: 3 }, op: 'add', value: { num: 5, den: 6 } }
  }),
  fractionBlock('frac:mul-int', '分数×整数', () => {
    const den = randInt(2, 9)
    const a = randInt(1, den - 1)
    const k = randInt(2, 9)
    return { left: { num: a, den }, right: k, op: 'mul', value: { num: a * k, den } }
  }),
  fractionBlock('frac:mul-frac', '分数×分数', () => {
    const d1 = randInt(2, 6)
    const d2 = randInt(2, 6)
    const a = randInt(1, d1 - 1)
    const b = randInt(1, d2 - 1)
    return { left: { num: a, den: d1 }, right: { num: b, den: d2 }, op: 'mul', value: { num: a * b, den: d1 * d2 } }
  }),
  fractionBlock('frac:div-int', '分数÷整数', () => {
    const den = randInt(2, 9)
    const a = randInt(1, den - 1)
    const k = randInt(2, 9)
    return { left: { num: a, den }, right: k, op: 'div', value: { num: a, den: den * k } }
  }),
  fractionBlock('frac:div-frac', '分数÷分数', () => {
    const d1 = randInt(2, 6)
    const d2 = randInt(2, 6)
    const a = randInt(1, d1 - 1)
    const b = randInt(1, d2 - 1)
    return { left: { num: a, den: d1 }, right: { num: b, den: d2 }, op: 'div', value: { num: a * d2, den: d1 * b } }
  }),
]

const BLOCK_MAP = new Map(BLOCKS.map((b) => [b.id, b]))
export function blockById(id: string): CalcBlock | undefined { return BLOCK_MAP.get(id) }
export function blocksByGroup(group: CalcBlock['group']): CalcBlock[] {
  return BLOCKS.filter((b) => b.group === group)
}
export const BLOCK_GROUPS: { group: CalcBlock['group']; label: string }[] = [
  { group: 'add', label: '加法' },
  { group: 'sub', label: '减法' },
  { group: 'mul', label: '乘法' },
  { group: 'div', label: '除法' },
  { group: 'decimal', label: '小数' },
  { group: 'fraction', label: '分数' },
]

/** Block ids eligible for 竖式 when `verticalForBigNumbers` is on.
 *  Excludes within-100 add/sub and strategy blocks. `add:1000` / `sub:1000`
 *  are further filtered per-question (only carry/borrow → vertical). */
export const VERTICAL_BLOCK_IDS = new Set<string>([
  'add:1000', 'add:10000',
  'sub:1000', 'sub:10000',
  // 2d×1d / 3d×1d: carry only — no-carry stays on the number pad.
  'mul:2d1d-c', 'mul:3d1d-c', 'mul:2d',
  'div:multi', 'div:2d1d-borrow',
])

/** Blocks whose answers need the商/余 RemainderPad — excluded from the number-pad-only modal. */
export const REMAINDER_BLOCK_IDS = new Set<string>(['div:rem'])
