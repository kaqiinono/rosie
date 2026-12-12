import { describe, expect, it } from 'vitest'
import type { QuestionLogEntry } from '@rosie/core'
import { defaultProblemState } from '../calc-apply-attempt'
import { mistakeFromProblemState } from '../calc-mistakes-store'
import { learningStatusFromEvidence } from '../calc-mastery'
import { foldCalcSettlement } from '../calc-settlement-fold'

function entry(overrides: Partial<QuestionLogEntry>): QuestionLogEntry {
  return {
    key: 'block:add:10',
    signature: 'add(1,1)',
    level: 1,
    ms: 1000,
    finalMs: 1000,
    ok: false,
    finallyOk: false,
    evidenceKind: 'independent',
    presentationKey: 'standard',
    answerJson: { kind: 'int', value: 2 },
    finalAnswer: '3',
    sourceBlockId: 'add:10',
    ...overrides,
  }
}

describe('calc settlement fold', () => {
  it('uses the ordered answer log for mastery and remediation once', () => {
    const states = foldCalcSettlement(
      [
        entry({}),
        entry({
          ok: true,
          finallyOk: true,
          evidenceKind: 'makeup',
          finalAnswer: '2',
          withinLimit: true,
        }),
      ],
      new Map([['add(1,1)', defaultProblemState('add(1,1)', 1)]]),
      7,
      '2026-10-18',
      true,
    )

    expect(states).toHaveLength(1)
    expect(states[0]).toMatchObject({
      attemptCount: 2,
      lastWrongSessionNo: 7,
      needsRemediation: true,
      remediationCorrectCount: 1,
      blockId: 'add:10',
    })
    expect(states[0].recentResults.map((attempt) => attempt.evidenceKind)).toEqual([
      'independent',
      'makeup',
    ])
  })

  it('keeps drill mistakes out of the carry-over queue', () => {
    const [state] = foldCalcSettlement([entry({})], new Map(), 1, '2026-10-18', false)
    expect(state.needsRemediation).toBe(false)
    expect(state.attemptCount).toBe(1)
  })

  it('counts the first answer for learning even when a retry corrects it', () => {
    const [state] = foldCalcSettlement(
      [entry({ finallyOk: true, finalMs: 2500 })], new Map(), 1, '2026-10-18', true,
    )
    expect(state.needsRemediation).toBe(false)
    expect(state.recentResults[0]).toMatchObject({ correct: false, withinLimit: false, timeMs: 1000 })
  })

  it('resolves a mistake without conferring mastery or crediting duplicate answers', () => {
    let [state] = foldCalcSettlement([entry({})], new Map(), 1, '2026-10-18', true)
    const correction = entry({ ok: true, finallyOk: true, withinLimit: true, evidenceKind: 'makeup' })
    for (let sessionNo = 2; sessionNo <= 4; sessionNo++) {
      ;[state] = foldCalcSettlement(
        [correction, correction], new Map([[state.signature, state]]), sessionNo, '2026-10-18', true,
      )
      expect(state.remediationCorrectCount).toBe(sessionNo - 1)
    }
    expect(state.needsRemediation).toBe(false)
    expect(state.proficiency).toBe(0)
    expect(state.consecutiveCorrect).toBe(0)
    expect(learningStatusFromEvidence(state)).toBe('learning')
  })

  it('treats a repeated independent entry as makeup even if its log was mislabeled', () => {
    const correct = entry({ ok: true, finallyOk: true, withinLimit: true })
    const [state] = foldCalcSettlement([correct, correct], new Map(), 1, '2026-10-18', true)
    expect(state.proficiency).toBe(1)
    expect(state.recentResults[1].evidenceKind).toBe('makeup')
  })

  it('restores a saved hidden operand, including equal operands and older unmarked answers', () => {
    const [state] = foldCalcSettlement([entry({
      display: '□ + 1 = 2', presentationKey: 'inverse-blank', answerJson: { kind: 'int', value: 1 },
    })], new Map(), 1, '2026-10-18', true)
    expect(mistakeFromProblemState(state)).toMatchObject({
      display: '□ + 1 = 2', answer: { kind: 'int', value: 1 }, sourceBlockId: 'add:10',
    })
    expect(mistakeFromProblemState({
      ...state, signature: 'add(3,5)', lastAnswerJson: { kind: 'int', value: 5 },
    })).toMatchObject({ display: '3 + □ = 8', answer: { kind: 'int', value: 5 } })
  })

  it('uses the saved answer format on legacy division signatures', () => {
    const base = {
      ...defaultProblemState('div(5,2)', 1), lastWrongAt: '2026-10-18', needsRemediation: true,
    }
    const decimal = { kind: 'decimal', value: 2.5, places: 1 } as const
    const remainder = { kind: 'remainder', quotient: 2, remainder: 1 } as const
    expect(mistakeFromProblemState({ ...base, blockId: 'div:rem', lastAnswerJson: decimal })?.answer)
      .toEqual(decimal)
    expect(mistakeFromProblemState({ ...base, blockId: 'dec:divInt', lastAnswerJson: remainder })?.answer)
      .toEqual(remainder)
    expect(mistakeFromProblemState({ ...base, signature: 'div(6,2)', blockId: 'div:25' }))
      .toMatchObject({ display: '6 ÷ 2 = ?', answer: { kind: 'int', value: 3 } })
  })

  it('rejects unfinished evidence before any server write', () => {
    expect(() => foldCalcSettlement([entry({ finallyOk: undefined })], new Map(), 1, '2026-10-18', true))
      .toThrow('incomplete calc settlement log')
  })
})
