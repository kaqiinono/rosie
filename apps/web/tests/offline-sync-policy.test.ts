import { describe, expect, it } from 'vitest'
import { operationGroup, relatedStores } from '@/lib/offline/syncPolicy'
import type { OfflineOperation } from '@/lib/offline/store'

describe('offline synchronization boundaries', () => {
  it('blocks dependent assignments without blocking unrelated plans or dates', () => {
    const question: OfflineOperation = {
      kind: 'math', id: 'a', day: '2026-12-12', planId: 'regular',
      questionId: 'one', section: 'lesson', answer: '1', correct: true,
    }
    const group = operationGroup(question)
    expect(operationGroup({ ...question, id: 'b', questionId: 'two' })).toBe(group)
    expect(operationGroup({ ...question, planId: 'random' })).not.toBe(group)
    expect(operationGroup({ ...question, day: '2026-12-13' })).not.toBe(group)
    expect(relatedStores.math).toContain('math_wrong')
    expect(relatedStores.math).toContain('math_practice_attempts_today')
  })
})
