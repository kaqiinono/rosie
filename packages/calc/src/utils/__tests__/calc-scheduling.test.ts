import { describe, expect, it } from 'vitest'
import type { CalcMistake, CalcProblemState, CalcSettings } from '@rosie/core'
import { DEFAULT_CALC_SETTINGS } from '../../hooks/useCalcSettings'
import { defaultProblemState } from '../calc-apply-attempt'
import { enumerateFinite } from '../calc-finite'
import { buildDrillSession, buildMistakeSession, buildSession, strategyMistakes } from '../calc-helpers'
import { calcPreviewQuestionCount } from '../calc-planned-question-count'
import { replayQuestion } from '../calc-question-replay'
import { classifyRuleSignature } from '../calc-rule-coverage'
import { practiceQuotas, recentPractice } from '../calc-scheduling'
import { createVariety } from '../calc-variety'

function settings(...ids: string[]): CalcSettings {
  return {
    ...DEFAULT_CALC_SETTINGS,
    countMode: 'manual',
    selectedBlocks: ids.map((id) => ({ id, count: 1, seconds: 0 })),
  }
}

function seen(signatures: string[]): Map<string, CalcProblemState> {
  return new Map(signatures.map((signature) => [signature, {
    ...defaultProblemState(signature, 0), appearanceCount: 1, attemptCount: 1, proficiency: 1,
    recentResults: [{ correct: true, timeMs: 1200, withinLimit: true, sessionNo: 1, date: '2026-10-12' }],
  }]))
}

function mistake(signature: string, updatedAt: string): CalcMistake {
  const q = replayQuestion({ signature, level: 0 })!
  return {
    ...q, lastWrongAt: '2026-09-10', consecutiveCorrect: 0, resolved: false,
    sessionNo: 1, updatedAt,
  }
}

describe('新题均衡', () => {
  it.each([
    ['mul:2d1d-nc', 48], ['mul:3d1d-nc', 186], ['div:2d1d-borrow', 58],
    ['div:1012', 33], ['div:rem', 288],
  ] as const)('%s 题库较小时仍能用完全部不同算式', (id, size) => {
    const round = buildSession(settings(id), { problemStates: new Map() }, [], size + 1)
    expect(round).toHaveLength(size)
    expect(new Set(round.map(q => q.signature)).size).toBe(size)
    expect(calcPreviewQuestionCount(settings(id), 200)).toBe(Math.min(200, size))
  })

  it.each([['div:1012', 11], ['div:29', 8], ['div:2d1d-borrow', 10]] as const)(
    '%s 在有足够候选时优先选不同的商', (id, count) => {
      const round = buildSession(settings(id), { problemStates: new Map() }, [], count)
      expect(new Set(round.map(q => q.answer.kind === 'int' && q.answer.value)).size).toBe(count)
    },
  )

  it('满十除法只剩少数商没有近期记录时，仍优先错开本轮的商', () => {
    const options = settings('div:2d1d-borrow')
    const all = buildSession(options, { problemStates: new Map() }, [], 58)
    const recent = all.filter(q => q.answer.kind === 'int' && q.answer.value > 16)
    const recentRounds = [{ questionLog: recent.slice(0, 20) }, { questionLog: recent.slice(20) }]
    const round = buildSession(options, { problemStates: new Map(), recentRounds }, [], 20)
    const quotients = round.map(q => q.answer.kind === 'int' && q.answer.value)
    expect(new Set(quotients).size).toBe(20)
  })

  it('同轮优先换被乘数、被除数和余数，分数按等值结果统计', () => {
    const { penalty } = createVariety([], [
      'mul(11,6)', 'div(84,4)', 'div(13,3)', 'frac:add(1/4,1/4)', 'frac:div(1/2,2/4)',
    ])
    expect(penalty('mul(11,8)')).toBeGreaterThan(penalty('mul(12,3)'))
    expect(penalty('div(84,2)')).toBeGreaterThan(penalty('div(86,2)'))
    expect(penalty('div(16,5)')).toBeGreaterThan(penalty('div(17,5)'))
    expect(penalty('frac:sub(5/6,2/6)')).toBeGreaterThan(penalty('frac:sub(5/6,1/6)'))
    expect(penalty('frac:div(1/3,2/6)')).toBeGreaterThan(penalty('frac:div(1/3,1/6)'))
    const complements = createVariety(['add(31,69)'], ['add(45,55)'])
    expect(complements.penalty('add(24,76)', 'add:100-comp')).toBe(0)
  })

  it('近三轮按答案降权，单轮重试只算一次，混合题也参与', () => {
    const round = { questionLog: [{ signature: 'add(3,4)' }, { signature: 'add(3,4)' }] }
    const recent = recentPractice([round, round, round, { questionLog: [{ signature: 'add(4,5)' }] }])
    expect(recent.recentFacts).toHaveLength(3)
    const { penalty } = createVariety(recent.recentFacts, [])
    expect(penalty('sub(add(5,6),4)')).toBeGreaterThan(penalty('sub(add(5,6),2)'))
  })

  it('即使答案重复，也保留带入错题和凑整专项', () => {
    const carried = [mistake('div(44,4)', '2026-10-05'), mistake('div(88,8)', '2026-10-06')]
    const round = buildSession(settings('add:100-comp'), { problemStates: new Map() }, carried, 10)
    expect(round.filter(q => q.selectionReason === 'carried-mistake')).toHaveLength(2)
    expect(round.filter(q => q.answer.kind === 'int' && q.answer.value === 100)).toHaveLength(10)
  })
})

describe('日常选题', () => {
  it('按阶段保留四类题的配额，小题量取整后仍符合总数', () => {
    expect(practiceQuotas(20, 'initial')).toEqual([12, 5, 2, 1])
    expect(practiceQuotas(20, 'stabilized')).toEqual([7, 7, 4, 2])
    expect(practiceQuotas(20, 'graduated')).toEqual([2, 6, 6, 6])
    for (let count = 1; count <= 20; count++) {
      expect(practiceQuotas(count, 'graduated').reduce((a, b) => a + b, 0)).toEqual(count)
    }
  })

  it('题量超过容量时缩短，手动不挪题量，自动向其他已选题型补足', () => {
    const manual = settings('div:25', 'add:10')
    const ctx = { problemStates: new Map() }
    const limited = buildSession(manual, ctx, [], 40)
    expect(calcPreviewQuestionCount(manual, 40)).toBe(36)
    expect(limited).toHaveLength(36)
    expect(limited.filter((q) => q.sourceBlockId === 'div:25')).toHaveLength(16)
    const auto = buildSession({ ...manual, countMode: 'auto' }, ctx, [], 40)
    expect(auto).toHaveLength(40)
    expect(new Set(auto.map((q) => q.signature)).size).toBe(40)
  })

  it('不把带入错题重新放回基础题或用重复题补满超额需求', () => {
    const all = enumerateFinite('div:25')
    const carried = [mistake(all[0], '2026-10-05')]
    const questions = buildSession(settings('div:25'), { problemStates: seen(all) }, carried, 30)
    expect(questions).toHaveLength(all.length)
    expect(new Set(questions.map((q) => q.signature))).toEqual(new Set(all))
    expect(questions.find((q) => q.signature === all[0])?.selectionReason).toBe('carried-mistake')
  })

  it('多位数除法先轮换不同的商，并给带入的错题保留商 11', () => {
    const options = { ...settings('div:multi'), includeInverse: false }
    const carried = [mistake('div(88,8)', '2026-10-05')]
    const round = buildSession(options, { problemStates: new Map() }, carried, 44)
    expect(round).toHaveLength(45)
    const quotients = round.map(q => q.answer.kind === 'int' ? q.answer.value : null)
    expect(new Set(quotients).size).toBe(45)
    expect(round.find(q => q.signature === 'div(88,8)')?.selectionReason).toBe('carried-mistake')
  })

  it('多位数除法覆盖两、三位被除数，商为两位且中间没有余数', () => {
    const options = { ...settings('div:multi'), includeInverse: false }
    const round = buildSession(options, { problemStates: new Map() }, [], 200)
    const expected = new Set<string>()
    for (let d = 2; d <= 9; d++) {
      for (let a = 10 * d; a < 100 * d; a += d) {
        if (Math.floor(a / 10) % d === 0) expected.add(`div(${a},${d})`)
      }
    }
    expect(round).toHaveLength(198)
    expect(new Set(round.map(q => q.signature))).toEqual(expected)
  })

  it('近期三轮的普通题有足够新题替代时不会挤占新题', () => {
    const all = enumerateFinite('add:10')
    const rounds = all.slice(0, 4).map((signature) => ({ questionLog: [{ signature }] }))
    expect(recentPractice(rounds).recentSignatures).toEqual(new Set(all.slice(0, 3)))
    const round = buildSession(settings('add:10'), {
      problemStates: seen(all.slice(0, 3)), recentRounds: rounds,
    })
    expect(round.every((q) => !all.slice(0, 3).includes(q.signature))).toBe(true)
  })

  it('连续三轮独立首答覆盖全部 45 道十以内加法，不在卷内重复', () => {
    const history = new Set<string>()
    const recentRounds: { questionLog: { signature: string }[] }[] = []
    for (const expected of [20, 40, 45]) {
      const session = buildSession(settings('add:10'), {
        problemStates: seen([...history]), recentRounds,
      })
      expect(new Set(session.map((q) => q.signature)).size).toBe(20)
      for (const q of session) history.add(q.signature)
      recentRounds.unshift({ questionLog: session })
      expect(history.size).toBe(expected)
    }
    expect(history).toEqual(new Set(enumerateFinite('add:10')))
  })

  it('熟练但未掌握的算式从次日开始可被抽查，即使上一轮才练过', () => {
    const signature = 'add(1,2)'
    const state = {
      ...defaultProblemState(signature, 0),
      proficiency: 3, attemptCount: 3, appearanceCount: 3,
      recentResults: [1, 2, 3].map((sessionNo) => ({
        sessionNo, date: '2026-10-12', timeMs: 1000, correct: true, withinLimit: true,
      })),
    }
    const ctx = {
      problemStates: new Map([[signature, state]]),
      recentRounds: [{ questionLog: [{ signature }] }],
    }
    const run = (today: string) => buildSession(settings('add:10'), { ...ctx, today })
      .filter((q) => q.selectionReason === 'mastered-recall').map((q) => q.signature)
    expect(run('2026-10-12')).toEqual([])
    expect(run('2026-10-13')).toEqual([signature])
  })
})

describe('日常逆运算挖空', () => {
  const ids = ['add:10', 'sub:10', 'mul:29', 'div:29']
  const config = { ...settings(...ids), includeInverse: true }

  it('按四则运算分配挖空，整轮和每组左右均衡', () => {
    const round = buildSession(config, { problemStates: new Map() }, [], 40)
    const blanks = round.filter((q) => q.display.includes('□'))
    expect(blanks).toHaveLength(12)
    expect(blanks.filter((q) => q.display.startsWith('□'))).toHaveLength(6)
    for (const id of ids) {
      const group = blanks.filter((q) => q.sourceBlockId === id)
      expect(group).toHaveLength(3)
      expect([1, 2]).toContain(group.filter((q) => q.display.startsWith('□')).length)
    }
  })

  it('挖空名额少于运算种类时不超额', () => {
    const small = buildSession(config, { problemStates: new Map() }, [], 5)
    const blanks = small.filter((q) => q.display.includes('□'))
    expect(blanks).toHaveLength(2)
    expect(new Set(blanks.map((q) => q.sourceBlockId)).size).toBe(2)
  })

  it('同轮多位数乘除法先挖空，剩余题仍用竖式', () => {
    const options = { ...settings('mul:2d1d-c', 'div:multi'), includeInverse: true, verticalForBigNumbers: true }
    const round = buildSession(options, { problemStates: new Map() }, [], 2)
    expect(round.filter((q) => q.display.includes('□'))).toHaveLength(1)
    expect(round.filter((q) => q.answerMode === 'vertical' && !q.display.includes('□'))).toHaveLength(1)
  })

  it.each(['mul:2d1d-c', 'div:multi'])('%s 单题保底挖空，关闭时保留竖式', (id) => {
    const options = { ...settings(id), includeInverse: true, verticalForBigNumbers: true }
    const ctx = { problemStates: new Map() }
    const [single] = buildSession(options, ctx, [], 1)
    expect(single.display).toContain('□')
    expect(single.answerMode).not.toBe('vertical')
    const [normal] = buildSession({ ...options, includeInverse: false }, ctx, [], 1)
    expect(normal.answerMode).toBe('vertical')
  })

  it('非整数题和带入的错题不占挖空名额', () => {
    const ctx = { problemStates: new Map() }
    const mixed = settings('mul:29', 'div:rem', 'dec:add1', 'frac:add-same')
    const carried = [mistake('mul(6,7)', '2026-10-12')]
    const round = buildSession({ ...mixed, includeInverse: true }, ctx, carried, 16)
    const blanks = round.filter((q) => q.display.includes('□'))
    expect(blanks).toHaveLength(1)
    expect(blanks[0].sourceBlockId).toBe('mul:29')
    expect(round.find((q) => q.signature === 'mul(6,7)')?.display).toBe('6 × 7 = ?')
  })
})

describe('专项入口', () => {
  it('补齐只抽未独立练过的算式，补完即止，突破练习也受题库容量约束', () => {
    const pool = enumerateFinite('div:25')
    const params = { type: 'coverage' as const, blockId: 'div:25' }
    expect(buildDrillSession(params, seen(pool.slice(1))).map((q) => q.signature)).toEqual([pool[0]])
    expect(buildDrillSession(params, seen(pool))).toEqual([])
    const drill = buildDrillSession({ ...params, type: 'breakthrough' }, new Map())
    expect(drill.length).toBe(16)
    expect(new Set(drill.map((q) => q.signature))).toEqual(new Set(pool))
  })

  it('错题专项轮换未订正题，日常带入只取当前范围及重合的子表', () => {
    const recent = mistake('div(10,2)', '2026-10-12')
    const old = mistake('add(1,2)', '2026-10-01')
    const resolved = { ...mistake('add(1,3)', '2026-09-10'), resolved: true }
    const list = [recent, old, resolved]
    expect(buildMistakeSession(list, new Map(), 1, false).map((q) => q.signature)).toEqual([old.signature])
    expect(strategyMistakes(settings('div:25'), list)).toEqual([{ ...recent, sourceBlockId: 'div:25' }])
  })

  it('零和一单独练，八个规则各有三个例子', () => {
    const rules = buildDrillSession({ type: 'rules' }, new Map(), 24)
    const keys = rules.map((q) => classifyRuleSignature(q.signature))
    expect(new Set(rules.map((q) => q.signature)).size).toBe(24)
    expect(new Set(keys).size).toBe(8)
    for (const key of new Set(keys)) expect(keys.filter((item) => item === key)).toHaveLength(3)
  })

  it('薄弱练习还原各类答案和完整四步混合算式', () => {
    expect(replayQuestion({ signature: 'frac:add(1/2,1/3)', level: 0, blockId: 'frac:add-diff' })?.answer)
      .toEqual({ kind: 'fraction', num: 5, den: 6 })
    expect(replayQuestion({ signature: 'div(5,2)', level: 0, blockId: 'div:rem' })?.answer)
      .toEqual({ kind: 'remainder', quotient: 2, remainder: 1 })
    expect(replayQuestion({ signature: 'div(5.2,2)', level: 0, blockId: 'dec:divInt' })?.answer)
      .toEqual({ kind: 'decimal', value: 2.6, places: 1 })
    expect(replayQuestion({ signature: 'sub(add(3,mul(4,2)),div(6,3))', level: 'C', mixedOpId: 'm' }))
      .toMatchObject({ arity: 4, answer: { kind: 'int', value: 9 } })
  })
})
