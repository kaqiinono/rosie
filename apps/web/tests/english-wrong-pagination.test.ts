import { beforeEach, describe, expect, it, vi } from 'vitest'
import { englishWrongStore } from '@rosie/english/hooks/useEnglishWrong'

const from = vi.hoisted(() => vi.fn())
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(), supabase: { from },
}))

const query = {
  select: vi.fn().mockReturnThis(),
  eq: vi.fn().mockReturnThis(),
  order: vi.fn().mockReturnThis(),
  range: vi.fn(),
}
const addedAt = '2026-12-12T13:00:00Z'
const first = { word_key: '1::A::apple', added_at: addedAt }
const second = { word_key: '1::A::bee', added_at: addedAt }

describe('English wrong-word pages', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    from.mockReturnValue(query)
    query.range.mockReset()
  })

  it('advances by the actual server page size and orders tied timestamps by word key', async () => {
    query.range.mockResolvedValueOnce({ data: [first], count: 2, error: null })
      .mockResolvedValueOnce({ data: [{ ...second, resolved: true, resolved_at: addedAt }], count: null, error: null })
    await englishWrongStore.ensureLoaded('owner')
    expect(query.select).toHaveBeenNthCalledWith(1, 'word_key, added_at, resolved, resolved_at', { count: 'exact' })
    expect(query.eq.mock.calls).toEqual([['user_id', 'owner'], ['user_id', 'owner']])
    const order = [['added_at', { ascending: false }], ['word_key']]
    expect(query.order.mock.calls).toEqual([...order, ...order])
    expect(query.range.mock.calls).toEqual([[0, 499], [1, 500]])
    expect(englishWrongStore.getSessionData('owner')).toEqual([
      { wordKey: first.word_key, addedAt, resolved: false, resolvedAt: null },
      { wordKey: second.word_key, addedAt, resolved: true, resolvedAt: addedAt },
    ])
  })

  it.each(['42703', 'PGRST204'])('restarts legacy read for %s without mixing schema versions', async code => {
    query.range.mockResolvedValueOnce({ data: [{ ...first, resolved: true }], count: 2, error: null })
      .mockResolvedValueOnce({ data: null, error: { code } })
      .mockResolvedValueOnce({ data: [first], count: 2, error: null })
      .mockResolvedValueOnce({ data: [second], count: null, error: null })
    await englishWrongStore.ensureLoaded(code)
    expect(query.select).toHaveBeenNthCalledWith(3, 'word_key, added_at', { count: 'exact' })
    expect(query.range.mock.calls).toEqual([[0, 499], [1, 500], [0, 499], [1, 500]])
    expect(englishWrongStore.getSessionData(code)).toEqual([first, second].map(row => ({
      wordKey: row.word_key, addedAt, resolved: false, resolvedAt: null,
    })))
  })

  it.each(['offline', 'missing'])('never publishes a partial list when a later page is %s', async reason => {
    query.range.mockResolvedValueOnce({ data: [first], count: 2, error: null })
      .mockResolvedValueOnce(reason === 'offline' ? { data: null, error: new Error('offline') } : { data: [], error: null })
    await expect(englishWrongStore.ensureLoaded(reason)).rejects.toThrow(reason === 'offline' ? 'offline' : 'Incomplete')
    expect(query.range).toHaveBeenCalledTimes(2)
    expect(englishWrongStore.getSnapshot(reason)).toMatchObject({ data: [], status: 'error' })
  })
})
