import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createMasteryPersistence } from '../../../packages/core/src/masteryPersistence'

const { from } = vi.hoisted(() => ({ from: vi.fn() }))
vi.mock('../../../packages/core/src/supabase', () => ({ supabase: { from } }))

const row = {
  char_key: '红', track: 'write', correct: 14, incorrect: 1, stage: 3,
  last_seen: '2026-12-12', updated_at: '2099-01-01T00:00:00.123456',
  review_history: [{ date: '2026-12-12', correct: true }],
}
const answer = { fields: { char_key: '红', track: 'write' }, correct: true }
const ok = (data: unknown) => ({ data, error: null })
const query = {
  select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
  update: vi.fn().mockReturnThis(), match: vi.fn().mockReturnThis(), insert: vi.fn(),
  range: vi.fn(), in: vi.fn(), maybeSingle: vi.fn(),
}
function create() {
  return createMasteryPersistence({
    storeKey: 'test_mastery', table: 'chinese_char_mastery',
    keys: ['char_key', 'track'], keyOf: r => r.char_key + ':' + r.track, history: true,
  })
}

describe('mastery persistence', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    from.mockReturnValue(query)
    query.range.mockResolvedValue(ok([row]))
  })

  it('loads a stable composite order and never writes after a failed later page', async () => {
    query.range.mockResolvedValueOnce({ ...ok([row]), count: 2 })
      .mockResolvedValueOnce({ data: null, error: new Error('offline') })
    const mastery = create()
    await expect(mastery.record('owner', '2026-12-13', [answer])).rejects.toThrow('offline')
    expect(query.order.mock.calls).toEqual([['char_key'], ['track'], ['char_key'], ['track']])
    expect(query.range.mock.calls).toEqual([[0, 499], [1, 500]])
    expect(mastery.store.getSnapshot('owner').status).toBe('error')
    expect(query.insert).not.toHaveBeenCalled()
    expect(query.update).not.toHaveBeenCalled()
  })

  it('rebases a conflict, retaining history and using the exact timestamp for comparison', async () => {
    const latest = { ...row, correct: 16, updated_at: '2099-01-01T00:00:00.125+00:00' }
    query.in.mockResolvedValueOnce(ok([row])).mockResolvedValueOnce(ok([latest]))
    query.maybeSingle.mockResolvedValueOnce(ok(null)).mockResolvedValueOnce(ok({ ...latest, correct: 18 }))
    const mastery = create()
    await mastery.record('owner', '2026-12-13', [answer, answer])
    expect(query.eq).toHaveBeenCalledWith('updated_at', row.updated_at)
    expect(query.eq).toHaveBeenCalledWith('updated_at', latest.updated_at)
    expect(query.match).toHaveBeenCalledWith({ user_id: 'owner', ...answer.fields })
    expect(query.update).toHaveBeenLastCalledWith(expect.objectContaining({
      updated_at: '2099-01-01T00:00:00.126Z', correct: 18, stage: 4,
      review_history: [...row.review_history, ...Array(2).fill({ date: '2026-12-13', correct: true })],
    }))
    expect(mastery.store.getSessionData('owner')?.['红:write'].correct).toBe(18)
  })

  it('does not replay an ambiguous write or publish an unconfirmed change', async () => {
    query.in.mockResolvedValueOnce(ok([row]))
    query.maybeSingle.mockResolvedValueOnce({ data: null, error: new Error('response lost') })
    const mastery = create()
    await expect(mastery.record('owner', '2026-12-13', [answer])).rejects.toThrow('response lost')
    expect(query.update).toHaveBeenCalledTimes(1)
    expect(mastery.store.getSessionData('owner')?.['红:write'].correct).toBe(14)
  })

  it('keeps the original answer time through retries and omits it for undated reviews', async () => {
    const answeredAt = '2026-12-12T15:59:59.123Z'
    const timed = { ...answer, answeredAt, source: 'recall' as const }
    query.in.mockResolvedValueOnce(ok([row])).mockResolvedValueOnce(ok([{ ...row, updated_at: '2099-01-01T00:00:01Z' }]))
    query.maybeSingle.mockResolvedValueOnce(ok(null)).mockResolvedValueOnce(ok(row))
    const saved = create().record('owner', '2026-12-13', [timed, answer])
    timed.answeredAt = '2026-12-12T16:00:00.000Z'
    await saved
    expect(query.update).toHaveBeenCalledTimes(2)
    for (const [changes] of query.update.mock.calls) {
      expect(changes.review_history).toStrictEqual([
        ...row.review_history,
        { date: '2026-12-13', correct: true, source: 'recall', answeredAt },
        { date: '2026-12-13', correct: true },
      ])
    }
  })
})
