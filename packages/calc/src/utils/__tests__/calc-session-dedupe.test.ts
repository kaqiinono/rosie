import { describe, expect, it } from 'vitest'
import type { CalcQuestion } from '@rosie/core'
import { defaultProblemState } from '../calc-apply-attempt'
import { makeQuestion, parseSignature } from '../calc-ast'
import { conceptKeyOf } from '../calc-concept-key'
import { coverageUniverse, finiteCoverageUniverses } from '../calc-coverage'
import type { CurriculumSnapshot } from '../calc-curriculum-snapshot'
import { enumerateFinite, isFiniteBlock, unseenSignatures } from '../calc-finite'
import { dedupeSessionQuestions } from '../calc-session-dedupe'

function question(blockId: string, signature: string): CalcQuestion {
  const addSub = /^(add|sub):/.test(blockId)
  return {
    ...makeQuestion(parseSignature(signature), 0, addSub ? 'addsub' : 'muldiv', addSub ? 1 : 2),
    sourceBlockId: blockId,
    selectionReason: 'coverage',
  }
}

function sheet(blockId: string, signatures = enumerateFinite(blockId)) {
  return signatures.map((signature) => question(blockId, signature))
}

const cold = { problemStates: new Map() }

describe('finite curriculum', () => {
  it('uses the same 16 v1 universes for generation and reports', () => {
    expect(finiteCoverageUniverses()).toHaveLength(16)
    for (const universe of finiteCoverageUniverses()) {
      expect(isFiniteBlock(universe.blockId)).toBe(true)
      const signatures = enumerateFinite(universe.blockId)
      expect(new Set(signatures).size).toBe(universe.size)
      signatures.forEach((signature, index) => expect(universe.indexOf(signature)).toBe(index))
    }
    expect(enumerateFinite('add:10')).toHaveLength(45)
    expect(enumerateFinite('sub:20b')).toHaveLength(36)
    expect(enumerateFinite('mul:25').slice(14, 17)).toEqual(['mul(9,2)', 'mul(5,3)', 'mul(3,5)'])
    expect(enumerateFinite('div:25')[8]).toBe('div(10,5)')
    expect(enumerateFinite('add:100-comp')).toHaveLength(81)
  })

  it('does not count a make-up attempt as independent exposure', () => {
    const signature = 'add(2,9)'
    const unseen = unseenSignatures('add:20b', [
      {
        ...defaultProblemState(signature, 0),
        appearanceCount: 1,
        recentResults: [{ correct: true, timeMs: 1200, evidenceKind: 'makeup' }],
      },
    ])
    expect(unseen).toContain(signature)
  })
})

describe('whole-session selection', () => {
  it('keeps all 16 narrow division facts even if the combined table initially took four', () => {
    const narrow = sheet('div:25')
    const broad = sheet('div:29', enumerateFinite('div:25').slice(0, 4))
    for (const draft of [[...broad, ...narrow], [...narrow, ...broad]]) {
      const output = dedupeSessionQuestions(draft, cold)
      expect(new Set(output.map((q) => q.signature)).size).toBe(20)
      expect(output.filter((q) => q.sourceBlockId === 'div:25')).toHaveLength(16)
      expect(output.some((q) => q.selectionReason === 'fallback')).toBe(false)
    }
  })

  it('reassigns partially overlapping multiplication tables up to their union capacity', () => {
    const draft = [...sheet('mul:25').slice(0, 20), ...sheet('mul:34')]
    const output = dedupeSessionQuestions(draft, cold)
    expect(new Set(output.map((q) => q.signature)).size).toBe(48)
    for (const q of output) {
      expect(coverageUniverse(q.sourceBlockId!)!.indexOf(q.signature)).not.toBeNull()
    }
  })

  it('keeps recall evidence on the original fact when ownership moves to a narrower block', () => {
    const signature = 'div(10,2)'
    const recall = question('div:29', signature)
    recall.selectionReason = 'mastered-recall'
    const narrow = enumerateFinite('div:25').filter((s) => s !== signature)
    const output = dedupeSessionQuestions([recall, ...sheet('div:25', [...narrow, signature])], {
      problemStates: new Map([
        [signature, { ...defaultProblemState(signature, 0), appearanceCount: 3 }],
      ]),
    })
    expect(output.filter((q) => q.selectionReason === 'mastered-recall')).toMatchObject([
      { signature, sourceBlockId: 'div:25' },
    ])
    expect(new Set(output.map((q) => q.signature)).size).toBe(17)
  })

  it('protects the carried facts and marks only unavoidable duplicate slots', () => {
    const carried = 'div(4,2)'
    const draft = [...sheet('div:25'), ...sheet('div:25').slice(0, 4)]
    const output = dedupeSessionQuestions(draft, { ...cold, carriedSignatures: [carried] })
    const signatures = output.map((q) => q.signature)
    expect(signatures).not.toContain(carried)
    expect(new Set(signatures).size).toBe(15)
    expect(output.filter((q) => q.selectionReason === 'fallback')).toHaveLength(5)
    expect(output).toHaveLength(20)
  })

  it('uses the combined-table bitmap to find the last unseen fact in a subset', () => {
    const missing = 'div(10,2)'
    const universe = coverageUniverse('div:29')!
    const snapshot: CurriculumSnapshot = {
      blockId: universe.blockId,
      version: universe.version,
      universeSize: universe.size,
      covered: new Set(
        enumerateFinite('div:25').filter((s) => s !== missing).map((s) => universe.indexOf(s)!),
      ),
      withinTarget: new Set(),
      fluent: new Set(),
      mastered: new Set(),
      updatedAt: '2026-01-01',
    }
    const [picked] = dedupeSessionQuestions([question('div:25', 'div(4,2)')], {
      ...cold,
      curriculumSnapshots: new Map([[universe.blockId, snapshot]]),
      recentSignatures: new Set([missing]),
    })
    expect(picked.signature).toBe(missing)
  })

  it('preserves extra rule examples and separates interchangeable facts when possible', () => {
    const draft = sheet('add:10', ['add(0,7)', 'add(2,3)', 'add(3,2)'])
    const output = dedupeSessionQuestions(draft, cold)
    expect(output[0].signature).toBe('add(0,7)')
    expect(new Set(output.map((q) => conceptKeyOf(q.signature))).size).toBe(3)
  })

  it('rotates maintenance facts after coverage without replacing deliberate weak reviews', () => {
    const [review, maintenance] = sheet('div:25')
    review.selectionReason = 'weak'
    maintenance.selectionReason = 'maintenance'
    const recent = new Set([review.signature, maintenance.signature])
    const output = dedupeSessionQuestions([review, maintenance], {
      recentSignatures: recent,
      problemStates: new Map(enumerateFinite('div:25').map((signature) => [
        signature, { ...defaultProblemState(signature, 0), appearanceCount: 1 },
      ])),
    })
    expect(output[0]).toEqual(review)
    expect(recent.has(output[1].signature)).toBe(false)
    expect(output[1].selectionReason).toBe('maintenance')
  })
})
