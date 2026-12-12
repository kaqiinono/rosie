import { describe, it, expect } from 'vitest'
import type { CalcMistake, CalcProblemState } from '../../../packages/core/src/type'
import {
  applyMasterySideEffects,
  pullBackFromMastered,
  unresolvedMistakes,
  reconcileMistakesAndStates,
  foldAttempts,
} from '../../../packages/calc/src/utils/calc-mastery-sync'
import { applyAttempt, defaultProblemState } from '../../../packages/calc/src/utils/calc-apply-attempt'
import { calcProblemStateStore } from '../../../packages/calc/src/utils/calc-problem-state-store'
import { calcMistakesStore } from '../../../packages/calc/src/utils/calc-mistakes-store'

const LEVEL = 20

function state(overrides: Partial<CalcProblemState> = {}): CalcProblemState {
  return {
    ...defaultProblemState('3+4', LEVEL),
    ...overrides,
  }
}

function mistake(overrides: Partial<CalcMistake> = {}): CalcMistake {
  return {
    signature: '3+4',
    display: '3 + 4',
    answer: { kind: 'int', value: 7 },
    level: LEVEL,
    category: 'addsub',
    lastWrongAt: '2026-07-09T00:00:00Z',
    consecutiveCorrect: 0,
    resolved: false,
    ...overrides,
  }
}

describe('pullBackFromMastered (in-session wrong)', () => {
  it('resets streak and status but leaves proficiency untouched', () => {
    const prev = state({ proficiency: 5, consecutiveCorrect: 3, status: 'mastered' })
    const next = pullBackFromMastered(prev)
    expect(next.proficiency).toBe(5)
    expect(next.consecutiveCorrect).toBe(0)
    expect(next.status).toBe('active')
  })

  it('single wrong answer costs exactly -2 after the session fold (no double penalty)', () => {
    const prev = state({ proficiency: 5, consecutiveCorrect: 3, status: 'mastered' })
    // What settleQuestion does at answer time…
    const pulled = pullBackFromMastered(prev)
    // …and what the finish fold does with the attempt.
    const folded = applyAttempt(pulled, { correct: false, timeMs: 3000, withinLimit: true }, true, 1, '2026-07-09')
    expect(folded.proficiency).toBe(3)
  })
})

describe('unresolvedMistakes', () => {
  it('drops resolved and mastered-state mistakes', () => {
    const states = { '3+4': state({ status: 'mastered' }) }
    const list = [
      mistake(),
      mistake({ signature: '5+6', display: '5 + 6' }),
      mistake({ signature: '7+8', display: '7 + 8', resolved: true }),
    ]
    const out = unresolvedMistakes(list, states)
    expect(out.map((m) => m.signature)).toEqual(['5+6'])
  })
})

describe('reconcileMistakesAndStates', () => {
  it('demotes mastered with -2 when a newer wrong exists (cross-session repair)', () => {
    const states = {
      '3+4': state({ status: 'mastered', proficiency: 5, updatedAt: '2026-07-08T00:00:00Z' }),
    }
    const out = reconcileMistakesAndStates([mistake({ lastWrongAt: '2026-07-09T00:00:00Z' })], states)
    expect(out.states['3+4'].status).toBe('active')
    expect(out.states['3+4'].proficiency).toBe(3)
    expect(out.dirtySignatures).toEqual(['3+4'])
  })

  it('resolves hanging mistakes when the state is already mastered and newer', () => {
    const states = {
      '3+4': state({ status: 'mastered', proficiency: 5, updatedAt: '2026-07-10T00:00:00Z' }),
    }
    const out = reconcileMistakesAndStates([mistake({ lastWrongAt: '2026-07-09T00:00:00Z' })], states)
    expect(out.mistakes[0].resolved).toBe(true)
    expect(out.states['3+4'].proficiency).toBe(5)
  })
})

describe('foldAttempts', () => {
  it('credits one independent success for 3 same-session corrects', () => {
    const attempts = Array.from({ length: 3 }, () => ({ correct: true, timeMs: 2000, withinLimit: true }))
    const out = foldAttempts(state(), attempts, 1, '2026-07-09')
    expect(out.status).toBe('active')
    expect(out.consecutiveCorrect).toBe(1)
    expect(out.proficiency).toBe(1)
  })

  it('correct-but-slow marks lagging and costs -1', () => {
    const out = foldAttempts(
      state({ proficiency: 3 }),
      [{ correct: true, timeMs: 20000, withinLimit: false }],
      1,
      '2026-07-09',
    )
    expect(out.status).toBe('lagging')
    expect(out.proficiency).toBe(2)
  })
})

describe('partial settlement cache updates', () => {
  it('does not turn a bounded set of touched formulas into a complete cached history', async () => {
    const owner = 'calc-test-unloaded'
    await applyMasterySideEffects(owner, { kind: 'main_path_states', states: [state()], sessionNo: 1 })
    expect(calcProblemStateStore.getSnapshot(owner).status).toBe('idle')
    expect(calcMistakesStore.getSnapshot(owner).status).toBe('idle')
  })

  it('patches already-loaded history without losing unrelated formulas', async () => {
    const owner = 'calc-test-loaded'
    const other = defaultProblemState('add(1,1)', LEVEL)
    calcProblemStateStore.replaceSessionData(owner, { [other.signature]: other })
    const touched = state({ proficiency: 3 })
    await applyMasterySideEffects(owner, { kind: 'main_path_states', states: [touched], sessionNo: 1 })
    expect(calcProblemStateStore.getSessionData(owner)).toEqual({
      [other.signature]: other,
      [touched.signature]: touched,
    })
  })
})
