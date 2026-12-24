import { act, renderHook, waitFor } from '@testing-library/react'
import type { User } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StarHudProvider, useStarHud } from '../../../packages/rewards/src/StarHudProvider'
import { calcWalletStore, useCalcWallet } from '../../../packages/rewards/src/useCalcWallet'
import { useCalcVouchers } from '../../../packages/rewards/src/useCalcVouchers'
import { createRoundStars } from '../../../packages/english/src/utils/roundStars'

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), owner: { id: 'owner' } }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(),
  supabase: db,
  useAuth: () => ({ user: db.owner }),
}))

function query(data: unknown[]) {
  return {
    insert: vi.fn(), update: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    range: vi.fn().mockResolvedValue({ data, error: null }),
    maybeSingle: vi.fn(),
  }
}

describe('reward write receipts', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    db.rpc.mockResolvedValue({ data: null, error: new Error('RPC unavailable') })
    calcWalletStore.invalidateAll()
  })
  afterEach(() => { vi.restoreAllMocks() })

  it('counts only successfully persisted awards', async () => {
    db.from.mockReturnValue(query([]))
    const credits = vi.fn()
      .mockRejectedValueOnce(new Error('network'))
      .mockResolvedValueOnce({ data: true, error: null })
      .mockResolvedValueOnce({ data: false, error: null })
    db.rpc.mockImplementation((name, params) => name === 'earn_practice_elements'
      ? credits(params) : Promise.resolve({ data: null, error: new Error('RPC unavailable') }))
    const { result } = renderHook(() => useStarHud(), { wrapper: StarHudProvider })
    await act(async () => {
      expect(await result.current.awardStars('red', 3)).toBe(false)
    })
    expect(result.current.session.red).toBe(0)
    expect(result.current.bursts).toHaveLength(0)
    await act(async () => {
      expect(await result.current.awardStars('red', 1, { operationId: 'review:round:1' })).toBe(true)
    })
    expect(credits).toHaveBeenLastCalledWith({ p_source: 'english', p_amount: 1, p_operation: 'review:round:1' })
    await act(async () => {
      expect(await result.current.awardStars('red', 1, { operationId: 'review:round:1' })).toBe(false)
    })
    expect(result.current.session.red).toBe(1)
    expect(result.current.bursts).toHaveLength(1)
  })

  it('settles late receipts only in the originating round', async () => {
    const round = createRoundStars(3)
    round.track(2, Promise.resolve(false))
    round.track(1, Promise.resolve(true))
    round.track(2, Promise.reject(new Error('offline')))
    expect(await round.settled()).toBe(4)
  })

  it('keeps the draft ID when an emergency-mode calc settlement needs retry', async () => {
    db.from.mockReturnValue(query([]))
    const { result, unmount } = renderHook(() => useCalcWallet(db.owner as User))
    await waitFor(() => expect(calcWalletStore.getSnapshot('owner').status).toBe('ready'))
    const record = {
      date: '2026-12-13', startedAt: '2026-12-13T01:00:00Z', finishedAt: '2026-12-13T01:01:00Z',
      count: 0, correctCount: 0, retryCount: 0, wrongCount: 0, challengeCorrect: 0,
      timeSpentSec: 60, coinsEarned: 0, mode: 'daily' as const, maxStreak: 0, topLevel: 1 as const,
    }
    const id = 'dc9954d9-5882-4dbe-b279-8f278f29bc4d'
    db.rpc.mockResolvedValueOnce({ error: new Error('response lost') }).mockResolvedValueOnce({ error: null })
    await expect(result.current.recordSession(record, id)).rejects.toThrow('response lost')
    await act(async () => { await result.current.recordSession(record, id) })
    const writes = db.rpc.mock.calls.filter(([name]) => name === 'record_calc_session_reward')
    expect(writes).toHaveLength(2)
    expect(writes[0][1]).toMatchObject({ p_session: { id, user_id: 'owner' }, p_coins: 0 })
    expect(writes[1][1]).toEqual(writes[0][1])
    unmount()
  })

  it('uses frozen prices, skips free vouchers and rejects a partial ledger', async () => {
    const vouchers = query([
      { free: null, price_yellow: 2, price_red: 1, price_blue: null, price_cloud: 3 },
      { free: true, price_yellow: 99, price_red: 99, price_blue: 99, price_cloud: 99 },
    ])
    const stars = query([{ source: 'calc', coins_earned: 10 }])
    const transactions = query([
      { kind: 'feed', star: 5, moon: 0, sun: 0, cloud: 1 },
      { kind: 'exchange', star: 0, moon: 0, sun: 1, cloud: 0 },
      { kind: 'voucher', star: 2, moon: 1, sun: 0, cloud: 3 },
    ])
    db.from.mockImplementation(table => table === 'calc_vouchers' ? vouchers :
      table === 'reward_transactions' ? transactions : stars)
    await calcWalletStore.ensureLoaded('payer')
    expect(calcWalletStore.getSessionData('payer')?.spent).toEqual({ yellow: 7, red: 1, blue: 1, cloud: 4 })
    stars.range.mockResolvedValueOnce({ data: [{ source: 'calc', coins_earned: 42 }], count: 2 })
      .mockResolvedValueOnce({ data: null, error: new Error('page failed') })
    await expect(calcWalletStore.refreshInBackground('payer')).rejects.toThrow('page failed')
    expect(calcWalletStore.getSessionData('payer')?.earned.yellow).toBe(10)
  })

  it('keeps the voucher unused until an update returns the saved timestamp', async () => {
    const vouchers = query([{ id: 'v', used_at: null }])
    vouchers.maybeSingle.mockResolvedValueOnce({ data: null, error: new Error('offline') })
      .mockResolvedValueOnce({ data: null, error: null })
      .mockResolvedValueOnce({ data: { id: 'v', used_at: '2026-12-13T00:00:00Z' }, error: null })
    db.from.mockReturnValue(vouchers)
    const { result } = renderHook(() => useCalcVouchers(db.owner as User))
    await waitFor(() => expect(result.current.vouchers).toHaveLength(1))
    await act(async () => {
      expect(await result.current.markUsed('v')).toBe(false)
      expect(await result.current.markUsed('v')).toBe(false)
    })
    expect(result.current.vouchers[0].usedAt).toBeNull()
    await act(async () => {
      expect(await result.current.markUsed('v')).toBe(true)
    })
    expect(vouchers.is).toHaveBeenCalledWith('used_at', null)
    expect(result.current.vouchers[0].usedAt).toBe('2026-12-13T00:00:00Z')
  })
})
