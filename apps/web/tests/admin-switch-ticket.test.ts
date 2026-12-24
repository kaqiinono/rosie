// @vitest-environment node
import { beforeEach, expect, it, vi } from 'vitest'
import { consumeAdminTicket, createAdminTicket } from '@/lib/admin-switch-ticket'
import { DEFAULT_PARENT_PIN, hashParentPin } from '@/lib/parent-pin'

const { read, insert, consume } = vi.hoisted(() => ({
  read: vi.fn(), insert: vi.fn(), consume: vi.fn(),
}))
vi.mock('@/lib/api-auth', () => ({
  createAdminSupabase: () => ({
    from: () => ({
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), maybeSingle: read,
      insert, delete: () => ({ lte: vi.fn() }),
    }),
    rpc: (name: string, args: unknown) => ({ maybeSingle: () => consume(name, args) }),
  }),
}))

async function storePin(pin: string) {
  const { hash, salt } = await hashParentPin(pin)
  read.mockResolvedValue({ data: { pin_hash: hash, pin_salt: salt, updated_at: '2026-12-01T00:00:00Z' } })
}

beforeEach(() => {
  vi.clearAllMocks()
  insert.mockResolvedValue({ error: null })
})

it('rejects both a missing PIN and an explicitly saved default PIN', async () => {
  read.mockResolvedValueOnce({ data: null })
  expect(await createAdminTicket('parent', 'refresh-token')).toBeNull()
  await storePin(DEFAULT_PARENT_PIN)
  expect(await createAdminTicket('parent', 'refresh-token')).toBeNull()
  expect(insert).not.toHaveBeenCalled()
})

it('binds the encrypted refresh token to the browser key and administrator', async () => {
  await storePin('012345')
  const cookie = await createAdminTicket('parent', 'private-refresh-token')
  expect(cookie).toMatch(/^pin\./)
  const row = insert.mock.calls[0][0]
  expect(JSON.stringify(row)).not.toContain('private-refresh-token')
  expect(JSON.stringify(row)).not.toContain(cookie!.slice(4))
  consume.mockResolvedValue({ data: { encrypted_refresh: row.encrypted_refresh, remaining_attempts: null } })
  expect(await consumeAdminTicket('parent', cookie!, '012345')).toEqual({
    kind: 'verified', refreshToken: 'private-refresh-token',
  })
  expect(consume).toHaveBeenCalledWith('consume_admin_switch_ticket', {
    p_user_id: 'parent', p_ticket_hash: row.ticket_hash, p_pin_version: row.pin_version, p_matched: true,
  })
  expect(await consumeAdminTicket('other', cookie!, '012345')).toEqual({ kind: 'expired' })
})

it('respects the server attempt count and never returns the token for a bad guess', async () => {
  await storePin('012345')
  const cookie = await createAdminTicket('parent', 'private-refresh-token')
  consume.mockResolvedValueOnce({ data: { remaining_attempts: 1 } })
    .mockResolvedValueOnce({ data: { remaining_attempts: 0 } })
  expect(await consumeAdminTicket('parent', cookie!, '123456')).toEqual({ kind: 'prompt', remainingAttempts: 1 })
  expect(await consumeAdminTicket('parent', cookie!, DEFAULT_PARENT_PIN)).toEqual({ kind: 'locked' })
  expect(consume.mock.calls.map(call => call[1].p_matched)).toEqual([false, false])
})
