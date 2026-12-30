import { describe, expect, it } from 'vitest'
import { withAdaptiveLevel, adaptiveLevel } from '@rosie/english/utils/adaptivePlanInit'
import { activateWord, isUnfinishedSameDayActivation } from '@rosie/english/utils/adaptivePlanBoxes'
import type { AdaptivePlanWordProgress } from '@rosie/english/utils/adaptivePlanTypes'

const row: AdaptivePlanWordProgress = {
  planId: 'p', userId: 'u', wordKey: 'U1::L1::city', status: 'NOT_STARTED',
  boxIndex: null, targetBox: null, streakWrong: 0, nextReviewDate: null, introducedOn: null,
}
const level = { ...adaptiveLevel(), level: 4 as const }
const today = '2026-12-27'

describe('adaptive shared levels', () => {
  it('starts at Lv0 without evidence, including legacy landing boxes', () => {
    expect(withAdaptiveLevel({ ...row, status: 'LEARNING', boxIndex: 4 }).boxIndex).toBe(1)
    const pending = withAdaptiveLevel({ ...row, status: 'LEARNING_PENDING', targetBox: 3 })
    expect(adaptiveLevel(pending).level).toBe(0)
    expect(activateWord(pending, today).boxIndex).toBe(1)
  })

  it('keeps the plan intake independent and can activate directly at any current level', () => {
    for (const value of [0, 1, 2, 3, 4] as const) {
      const queued = withAdaptiveLevel(row, { ...level, level: value })
      expect(queued.status).toBe('NOT_STARTED')
      const active = activateWord(queued, today)
      expect(active.boxIndex).toBe(value + 1)
      expect(isUnfinishedSameDayActivation(active, today)).toBe(true)
      expect(isUnfinishedSameDayActivation({ ...active, activationPending: false }, today)).toBe(false)
    }
  })

  it('shares qualification, keeps the frozen cohort, and never revokes graduation', () => {
    const waiting = withAdaptiveLevel(row, { ...level, level: 5, mastered: true })
    expect(waiting).toMatchObject({ status: 'LEARNING_PENDING', boxIndex: 5, targetBox: null })
    expect(activateWord(waiting, today)).toBe(waiting)
    expect(withAdaptiveLevel(waiting, level)).toMatchObject({ status: 'LEARNING', boxIndex: 5 })
    expect(withAdaptiveLevel(waiting, level, true).status).toBe('LEARNING_PENDING')
    const graduate = { ...row, status: 'MASTERED' as const }
    expect(withAdaptiveLevel(graduate, level)).toBe(graduate)
    const archived = { ...row, archivedAt: today }
    expect(withAdaptiveLevel(archived, level)).toBe(archived)
  })
})
