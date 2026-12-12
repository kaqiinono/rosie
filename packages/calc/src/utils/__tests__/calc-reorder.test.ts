import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MixedOp } from '@rosie/core'
import { DEFAULT_CALC_SETTINGS } from '../../hooks/useCalcSettings'
import { buildSession, strategyMistakes } from '../calc-helpers'
import { assembleMixed, isMixedOpValid, matchesMixed } from '../calc-mixed'
import { MAX_SESSION_QUESTION_COUNT } from '../calc-planned-question-count'
import { replayQuestion } from '../calc-question-replay'
import { calcSessionSourceScope } from '../calc-session-source-scope'

const add: MixedOp = {
  id: 'a', skeleton: 'as_reorder', blockIds: [], enabled: true, count: 10, seconds: 0,
}
const mul: MixedOp = { ...add, id: 'm', skeleton: 'md_reorder' }
const settings = { ...DEFAULT_CALC_SETTINGS, selectedBlocks: [], mixedOps: [add, mul] }

afterEach(() => {
  vi.restoreAllMocks()
})

describe('巧算题型', () => {
  it.each([20, 100, 1000] as const)('加减巧算先减不够减，先加不超过 %i', (reorderLimit) => {
    const op = { ...add, reorderLimit }
    expect(isMixedOpValid(op)).toBe(true)
    for (let i = 0; i < 30; i++) {
      const q = assembleMixed(op)
      const [, a, b, c] = /^add\(sub\((\d+),(\d+)\),(\d+)\)$/.exec(q.signature)!.map(Number)
      expect(a > 0 && a < b && b !== c && b <= a + c && a + c <= reorderLimit).toBe(true)
      expect(q.answer).toEqual({ kind: 'int', value: a + c - b })
      expect(matchesMixed(op, q.signature)).toBe(true)
    }
  })

  it('乘除巧算先除有余数，先乘后除得到正整数', () => {
    expect(isMixedOpValid(mul)).toBe(true)
    for (let i = 0; i < 60; i++) {
      const q = assembleMixed(mul)
      const [, a, b, c] = /^mul\(div\((\d+),(\d+)\),(\d+)\)$/.exec(q.signature)!.map(Number)
      expect(a > 0 && b > 0 && c > 0 && b !== c && a % b !== 0 && (a * c) % b === 0).toBe(true)
      expect((a * c) / b).toBeLessThanOrEqual(100)
      expect(q.answer).toEqual({ kind: 'int', value: (a * c) / b })
      expect(matchesMixed(mul, q.signature)).toBe(true)
    }
  })

  it.each([
    { op: add, signature: 'add(sub(2,20),36)', display: '2 − 20 + 36 = ?', value: 18 },
    { op: mul, signature: 'mul(div(6,8),4)', display: '6 ÷ 8 × 4 = ?', value: 3 },
    { op: mul, signature: 'mul(div(15,6),4)', display: '15 ÷ 6 × 4 = ?', value: 10 },
    { op: mul, signature: 'mul(div(29,7),14)', display: '29 ÷ 7 × 14 = ?', value: 58 },
  ])('复习保留原题和精确答案 $display', ({ op, signature, display, value }) => {
    expect(matchesMixed(op, signature)).toBe(true)
    expect(replayQuestion({ signature, mixedOpId: op.id, level: 'C' })).toMatchObject({
      display, sourceMixedOpId: op.id, answer: { kind: 'int', value },
    })
  })

  it('普通混合与巧算不能互相替代，错题带入也遵守当前范围', () => {
    const as: MixedOp = { ...add, skeleton: 'as', blockIds: ['add:100a', 'sub:100a'] }
    const md: MixedOp = { ...mul, skeleton: 'md', blockIds: ['mul:29', 'div:29'] }
    expect(matchesMixed(as, 'add(sub(8,3),6)')).toBe(true)
    expect(matchesMixed(md, 'mul(div(12,3),4)')).toBe(true)
    expect(matchesMixed(add, 'add(sub(8,3),6)')).toBe(false)
    expect(matchesMixed(mul, 'mul(div(12,3),4)')).toBe(false)
    expect(matchesMixed(as, 'add(sub(2,20),36)')).toBe(false)
    expect(matchesMixed(md, 'mul(div(6,8),4)')).toBe(false)
    const mistake = {
      ...replayQuestion({ signature: 'add(sub(2,20),36)', mixedOpId: add.id, level: 'C' })!,
      lastWrongAt: '2026-12-01', consecutiveCorrect: 0, resolved: false,
    }
    expect(strategyMistakes(settings, [mistake])).toEqual([mistake])
    expect(strategyMistakes({ ...settings, mixedOps: [{ ...add, reorderLimit: 20 }] }, [mistake])).toEqual([])
  })

  it('仅启用巧算时按混合题型读取历史，自动模式每类至少一题', () => {
    expect(calcSessionSourceScope(settings)).toEqual({ blockIds: [], mixedOpIds: ['a', 'm'] })
    const questions = buildSession(settings, { problemStates: new Map() }, [], 1)
    expect(questions.map((q) => q.sourceMixedOpId).sort()).toEqual(['a', 'm'])
  })

  it.each([{ ...add, reorderLimit: 20 as const }, mul])(
    '$skeleton 在相同题型重复配置且有带入错题时仍能补满最大题量',
    (op) => {
      vi.spyOn(Math, 'random').mockReturnValue(0)
      const mistake = {
        ...assembleMixed(op), sourceMixedOpId: op.id,
        lastWrongAt: '2026-12-01', consecutiveCorrect: 0, resolved: false,
      }
      const questions = buildSession({
        ...settings, mixedOps: [op, { ...op, id: 'other' }], lastCount: MAX_SESSION_QUESTION_COUNT,
      }, { problemStates: new Map() }, [mistake])
      expect(questions).toHaveLength(MAX_SESSION_QUESTION_COUNT + 1)
      expect(new Set(questions.map(q => q.signature)).size).toBe(questions.length)
      expect(questions.filter(q => q.sourceMixedOpId === 'other')).toHaveLength(MAX_SESSION_QUESTION_COUNT / 2)
      expect(questions.every(q => matchesMixed(op, q.signature))).toBe(true)
    },
  )

  it('精准模式即使随机抽样持续撞题也能按同类补足份额', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    const questions = buildSession({
      ...settings, countMode: 'manual', lastCount: 40,
      selectedBlocks: ['add:10', 'mul:29'].map((id) => ({ id, count: 40, seconds: 0 })),
    }, { problemStates: new Map() })
    expect(questions).toHaveLength(40)
    expect(new Set(questions.map((q) => q.signature)).size).toBe(40)
    for (const op of [add, mul]) {
      const group = questions.filter((q) => q.sourceMixedOpId === op.id)
      expect(group).toHaveLength(4)
      expect(group.every((q) => matchesMixed(op, q.signature))).toBe(true)
    }
  })
})
