import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
  ADAPTIVE_PENDING_KIND,
  ADAPTIVE_SESSION_SNAPSHOT_VERSION,
  clearAdaptiveSessionSnapshot,
  readAdaptiveSessionSnapshot,
  resolveAdaptiveSessionSnapshot,
  writeAdaptiveSessionSnapshot,
  type AdaptiveSessionSnapshot,
} from '../../../packages/english/src/utils/adaptivePlanSessionSnapshot'
import { practicePendingLocalKey, todayStr } from '../../../packages/core/src/index'

const resolvePending = vi.hoisted(() => vi.fn())
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(), resolvePending,
}))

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

  it('upgrades legacy passage slots and all outcome lists exactly once', () => {
    const key = 'U1::L1::cat'
    const outcomes = [{ wordKey: key, correct: true, quizType: 'D' }]
    const stash = { ...snapshot(), version: 1, quizSlots: [{ key, type: 'D' }],
      reviewOutcomes: outcomes, finalOutcomes: outcomes, bossFirstPassOutcomes: outcomes, bossSinkOutcomes: outcomes }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1, savedAt: new Date().toISOString(), date: TODAY, stash,
    }))
    const restored = readAdaptiveSessionSnapshot('user-1', PLAN_ID)!
    const expected = [{ wordKey: key, correct: true, quizType: 'E' }]
    expect(restored).toEqual({ ...stash, version: 2, quizSlots: [{ key, type: 'E' }],
      reviewOutcomes: expected, finalOutcomes: expected, bossFirstPassOutcomes: expected, bossSinkOutcomes: expected })
    writeAdaptiveSessionSnapshot('user-1', restored)
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toEqual(restored)
  })

  it('resumes an old cloud round without reinterpreting the synced cache', async () => {
    const key = 'U1::L1::cat'
    const savedAt = new Date().toISOString()
    const envelope = {
      version: 1, savedAt, syncedAt: savedAt, date: TODAY,
      stash: { ...snapshot(), version: 1, quizSlots: [{ key, type: 'D' }] },
    }
    resolvePending.mockResolvedValueOnce(envelope)
    const resumed = await resolveAdaptiveSessionSnapshot('user-1', PLAN_ID)
    expect(resumed?.quizSlots).toEqual([{ key, type: 'E' }])
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toEqual(envelope)
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toEqual(resumed)
  })

  it('resumes the exact generated materials and preserves advancement metadata in v2', () => {
    const key = 'U1::L1::tour'
    const saved = snapshot({
      quizSlots: [
        { key, type: 'D', answer: 'tour', mask: 't__r', options: ['au', 'ou'], spellingLevel: 2 },
        { key, type: 'E', passageSentence: 'We booked a tour.' },
        { key, type: 'F', prompt: 'Both ______ are fun.', options: ['ideas', 'tours'], answer: 'tours' },
        { key, type: 'C', spellingLevel: 4 },
      ],
      curQ: 2,
      reviewOutcomes: [
        { wordKey: key, correct: true, quizType: 'D', spellingLevel: 2 },
        { wordKey: key, correct: false, quizType: 'E', auxiliary: true },
      ],
      finalOutcomes: [{ wordKey: key, correct: true, quizType: 'C', plannedSpelling: true, spellingLevel: 4 }],
    })
    writeAdaptiveSessionSnapshot('user-1', saved)
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)).toMatchObject({ version: 1, stash: saved })
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toEqual(saved)
  })

  it.each([
    { type: 'D', answer: 'tour', options: ['ou', 'au'] },
    { type: 'D', mask: 'tour', answer: 'tour', options: ['ou', 'au'] },
    { type: 'F', prompt: 'A ______.', answer: 'tour', options: ['trip'] },
    { type: 'F', answer: 'tour', options: ['tour', 'trip'] },
    { type: 'unknown' },
  ])('discards an unanswerable slot %o', slot => {
    const stash = { ...snapshot(), quizSlots: [{ key: 'U1::L1::tour', ...slot }] }
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1, savedAt: new Date().toISOString(), date: TODAY, stash,
    }))
    expect(readAdaptiveSessionSnapshot('user-1', PLAN_ID)).toBeNull()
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
