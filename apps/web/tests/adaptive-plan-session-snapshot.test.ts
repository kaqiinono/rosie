import { describe, it, expect, beforeEach } from 'vitest'
import {
  ADAPTIVE_PENDING_KIND,
  ADAPTIVE_SESSION_SNAPSHOT_VERSION,
  clearAdaptiveSessionSnapshot,
  readAdaptiveSessionSnapshot,
  writeAdaptiveSessionSnapshot,
  type AdaptiveSessionSnapshot,
} from '../../../packages/english/src/utils/adaptivePlanSessionSnapshot'
import { practicePendingLocalKey, todayStr } from '../../../packages/core/src/index'

const PLAN_ID = 'plan-1'
const TODAY = todayStr()
const STORAGE_KEY = practicePendingLocalKey('user-1', ADAPTIVE_PENDING_KIND, PLAN_ID)

function snapshot(overrides: Partial<AdaptiveSessionSnapshot> = {}): AdaptiveSessionSnapshot {
  return {
    version: ADAPTIVE_SESSION_SNAPSHOT_VERSION,
    planId: PLAN_ID,
    date: TODAY,
    phase: 'review',
    quizSlots: [{ key: 'U1::L1::cat', type: 'A' }],
    curQ: 0,
    score: 0,
    reviewCursor: 1,
    reviewDoneKeys: [],
    studyIdx: 0,
    activationApplied: false,
    newStudyDone: 0,
    starsAwarded: 0,
    roundActivateKeys: ['U1::L1::dog'],
    roundReviewKeys: ['U1::L1::cat'],
    reviewOutcomes: [{ wordKey: 'U1::L1::cat', correct: true }],
    finalOutcomes: [],
    bossFirstPassOutcomes: [],
    bossSinkOutcomes: [],
    finalPassWrongKeys: [],
    bossPassWrongKeys: [],
    bossSinkWrongKeys: [],
    ...overrides,
  }
}

beforeEach(() => {
  localStorage.clear()
})

describe('adaptive plan session snapshot', () => {
  it('round-trips write → read', () => {
    writeAdaptiveSessionSnapshot('user-1', snapshot())
    const restored = readAdaptiveSessionSnapshot('user-1', PLAN_ID)
    expect(restored).not.toBeNull()
    expect(restored!.phase).toBe('review')
    expect(restored!.roundActivateKeys).toEqual(['U1::L1::dog'])
    expect(restored!.reviewOutcomes).toEqual([{ wordKey: 'U1::L1::cat', correct: true }])
  })

  it('restores unfinished snapshots across calendar days', () => {
    writeAdaptiveSessionSnapshot('user-1', snapshot({ date: '2026-07-09' }))
    const restored = readAdaptiveSessionSnapshot('user-1', PLAN_ID)
    expect(restored?.date).toBe('2026-07-09')
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('discards version mismatches', () => {
    writeAdaptiveSessionSnapshot('user-1', snapshot({ version: 999 }))
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toBeNull()
  })

  it('discards invalid phases and corrupt JSON', () => {
    writeAdaptiveSessionSnapshot(
      'user-1',
      snapshot({ phase: 'done' as unknown as AdaptiveSessionSnapshot['phase'] }),
    )
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toBeNull()

    localStorage.setItem(STORAGE_KEY, '{not json')
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toBeNull()
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('returns null for missing snapshots and clears cleanly', () => {
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toBeNull()
    writeAdaptiveSessionSnapshot('user-1', snapshot())
    clearAdaptiveSessionSnapshot('user-1', PLAN_ID)
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toBeNull()
  })

  it('does not resurrect a snapshot for a different plan', () => {
    writeAdaptiveSessionSnapshot('user-1', snapshot())
    expect(readAdaptiveSessionSnapshot('user-1', 'plan-2')).toBeNull()
  })
})
