import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MixedOp } from '@rosie/core'
import { evalAst, parseSignature, type AstNode } from '../calc-ast'
import { blockById } from '../calc-blocks'
import { addHasCarry, hasConsecutiveCarries, subHasBorrow } from '../calc-block-gens'
import { coverageUniverse } from '../calc-coverage'
import { assembleMixed, isMixedOpValid } from '../calc-mixed'
import { structureCoverageModels } from '../calc-structure-coverage'

afterEach(() => {
  vi.restoreAllMocks()
})

/** Drive every possible pool index without depending on random luck. */
function sweep(id: string, steps: number): Set<string> {
  const block = blockById(id)!
  const random = vi.spyOn(Math, 'random')
  const seen = new Set<string>()
  for (let i = 0; i < steps; i++) {
    random.mockReturnValue((i + 0.5) / steps)
    seen.add(block.generateSingle().signature)
  }
  return seen
}

describe('单题抽样', () => {
  it.each(['add:10', 'add:20a', 'add:20b', 'sub:10', 'sub:20a', 'sub:20b'])(
    '%s 的直接出题和覆盖分母一致',
    (id) => {
      const universe = coverageUniverse(id)!
      const all = Array.from({ length: universe.size }, (_, i) => universe.signatureAt(i))
      expect(sweep(id, universe.size)).toEqual(new Set(all))
    },
  )

  it('百以内进退位包含一位数，所有样本都满足进退位约束', () => {
    const add = sweep('add:100b', 99 * 99)
    const sub = sweep('sub:100b', 81 * 99)
    expect(add.has('add(28,7)')).toBe(true)
    expect(add.has('add(7,28)')).toBe(true)
    expect(sub.has('sub(32,7)')).toBe(true)
    for (const signature of [...add, ...sub]) {
      const ast = parseSignature(signature)
      if (typeof ast === 'number') throw new Error(signature)
      const a = evalAst(ast.left), b = evalAst(ast.right)
      const valid = ast.op === 'add'
        ? a + b <= 100 && addHasCarry(a, b)
        : a > b && a <= 100 && subHasBorrow(a, b)
      if (!valid) throw new Error(signature)
    }
  })

  it('三位数乘法包括单次进位、传递进位和全部不进位组合', () => {
    const carry = sweep('mul:3d1d-c', 900 * 8)
    expect(carry.has('mul(125,2)')).toBe(true)
    expect(carry.has('mul(139,3)')).toBe(true)
    expect(hasConsecutiveCarries(139, 3)).toBe(true)
    expect(carry.size).toBe(900 * 8 - 186)
    expect(sweep('mul:3d1d-nc', 186).size).toBe(186)
  })

  it('个位进位引发的十位进位也计入结构覆盖', () => {
    const model = structureCoverageModels().find((item) => item.id === 'add:1000')!
    expect(model.classify('add(149,51)')).toContain('carry-place:tens')
  })

  it('小数除法不会与有余数除法共用整数被除数', () => {
    for (const signature of sweep('dec:divInt', 79 * 8)) {
      const ast = parseSignature(signature)
      if (typeof ast === 'number' || Number.isInteger(evalAst(ast.left))) throw new Error(signature)
    }
  })
})

function mixed(skeleton: MixedOp['skeleton'], blockIds: string[]): MixedOp {
  return { id: 'm', skeleton, blockIds, enabled: true, count: 10, seconds: null }
}

function operations(ast: AstNode): string[] {
  if (typeof ast === 'number') return []
  if (!Number.isSafeInteger(evalAst(ast)) || evalAst(ast) < 0) throw new Error('非法中间结果')
  return [...operations(ast.left), ast.op, ...operations(ast.right)]
}

describe('混合运算遵循选项', () => {
  it('加减混合至少两步，单选减法不跳到加法', () => {
    const sub = mixed('as', ['sub:1000'])
    const both = mixed('as', ['sub:1000', 'add:10'])
    expect(operations(parseSignature(assembleMixed(sub).signature))).toEqual(['sub', 'sub'])
    expect(operations(parseSignature(assembleMixed(both).signature)).sort()).toEqual(['add', 'sub'])
  })

  it('带括号的乘除保留指定乘数和除数，不能用余数题伪造整除', () => {
    expect(isMixedOpValid(mixed('md_paren', ['mul:25', 'div:rem']))).toBe(false)
    const op = mixed('md_paren', ['mul:25', 'div:34'])
    const question = assembleMixed(op)
    expect(question.display).toMatch(/^[25] × \(\d+ ÷ [34]\)/)
    expect(operations(parseSignature(question.signature))).toEqual(['mul', 'div'])
  })

  it('括号内凑整后无法整除时，仍使用指定乘除表且各步均为整数', () => {
    const op = mixed('asmd_paren', ['add:100-comp', 'mul:25', 'div:1319'])
    const question = assembleMixed(op)
    expect(question.display).toMatch(/^[25] × \(\d+ \+ \d+ ÷ 1[3-9]\)/)
    expect(operations(parseSignature(question.signature))).toEqual(['mul', 'add', 'div'])
  })
})
