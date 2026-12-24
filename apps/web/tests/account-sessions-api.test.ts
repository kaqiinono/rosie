// @vitest-environment node
import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { DELETE, POST } from '@/app/api/auth/accounts/route'

const { lookup, refresh, signOut, revoke } = vi.hoisted(() => ({
  lookup: vi.fn(), refresh: vi.fn(), signOut: vi.fn(), revoke: vi.fn(),
}))
const tickets = vi.hoisted(() => ({
  createAdminTicket: vi.fn(), consumeAdminTicket: vi.fn(), discardAdminTicket: vi.fn(),
}))
vi.mock('@/lib/admin-switch-ticket', () => tickets)
vi.mock('@/lib/api-auth', async original => ({
  ...await original<typeof import('@/lib/api-auth')>(), lookupUserFromRequest: lookup,
}))
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ auth: { refreshSession: refresh, signOut, admin: { signOut: revoke } } }),
}))

const first = '11111111-1111-4111-8111-111111111111'
const target = '22222222-2222-4222-8222-222222222222'
const previous = { id: first, refreshToken: 'old-refresh' }
const session = { user: { id: target }, access_token: 'new-access', refresh_token: 'new-refresh' }

function request(body: object, method = 'POST', ticket = 'saved-refresh') {
  return new NextRequest('https://example.org/api/auth/accounts', {
    method,
    headers: {
      'X-Rosie-Accounts': '1', Authorization: 'Bearer current',
      Cookie: ticket ? 'rosie-saved-' + target + '=' + ticket : '',
    },
    body: JSON.stringify(body),
  })
}

beforeEach(() => {
  vi.clearAllMocks()
  tickets.createAdminTicket.mockResolvedValue(null)
  tickets.discardAdminTicket.mockResolvedValue(null)
  tickets.consumeAdminTicket.mockResolvedValue({ kind: 'expired' })
  lookup.mockResolvedValue({ user: { id: first } })
  refresh.mockResolvedValue({ data: { session }, error: null })
})

it('rotates the chosen session and retains the previous account in a restricted cookie', async () => {
  const response = await POST(request({ target, previous, restore: true }))
  expect(refresh).toHaveBeenCalledWith({ refresh_token: 'saved-refresh' })
  expect(await response.json()).toEqual({ session, previousRequiresPassword: false })
  expect(response.cookies.get('rosie-saved-' + first)).toMatchObject({
    value: previous.refreshToken, httpOnly: true, secure: true, path: '/api/auth/accounts',
  })
  expect(response.cookies.get('rosie-saved-' + target)?.value).toBe('')
})

it('requires the administrator password when there is no custom PIN', async () => {
  lookup.mockResolvedValue({ user: { id: first, app_metadata: { role: 'admin' } } })
  const response = await POST(request({ target, previous, restore: false }))
  expect(await response.json()).toEqual({ session: null, previousRequiresPassword: true })
  expect(response.cookies.get('rosie-saved-' + first)?.value).toBe('')
  expect(revoke).toHaveBeenCalledWith('current', 'local')
})

it('stores an opaque PIN ticket instead of a reusable administrator token', async () => {
  lookup.mockResolvedValue({ user: { id: first, app_metadata: { role: 'admin' } } })
  tickets.createAdminTicket.mockResolvedValue('pin.random')
  const response = await POST(request({ target, previous, restore: false }))
  expect(tickets.createAdminTicket).toHaveBeenCalledWith(first, previous.refreshToken)
  expect(response.cookies.get('rosie-saved-' + first)).toMatchObject({ value: 'pin.random', httpOnly: true })
  expect(await response.json()).toMatchObject({ previousRequiresPassword: false, previousRequiresPin: true })
  expect(revoke).not.toHaveBeenCalled()
})

it('only restores the administrator after verifying the target PIN and matching its identity', async () => {
  tickets.consumeAdminTicket.mockResolvedValue({ kind: 'verified', refreshToken: 'admin-refresh' })
  const admin = { ...session, user: { id: target, app_metadata: { role: 'admin' } } }
  refresh.mockResolvedValue({ data: { session: admin }, error: null })
  const response = await POST(request({ target, previous, restore: true, pin: '012345' }, 'POST', 'pin.random'))
  expect(tickets.consumeAdminTicket).toHaveBeenCalledWith(target, 'pin.random', '012345')
  expect(refresh).toHaveBeenCalledWith({ refresh_token: 'admin-refresh' })
  expect(await response.json()).toMatchObject({ session: admin })
})

it('prompts again on a bad guess and requires a password on the fifth failure', async () => {
  tickets.consumeAdminTicket.mockResolvedValueOnce({ kind: 'prompt', remainingAttempts: 1 })
    .mockResolvedValueOnce({ kind: 'locked' })
  const attempt = () => POST(request({ target, previous, restore: true, pin: '111111' }, 'POST', 'pin.random'))
  const failed = await attempt()
  expect(await failed.json()).toEqual({ requiresPin: true, error: 'invalid_pin', remainingAttempts: 1 })
  expect(failed.cookies.getAll()).toHaveLength(0)
  const locked = await attempt()
  expect(await locked.json()).toEqual({ requiresPassword: true, error: 'pin_locked' })
  expect(locked.cookies.get('rosie-saved-' + target)?.value).toBe('')
  expect(refresh).not.toHaveBeenCalled()
})

it.each(['', 'pin.expired'])('requires a password without a current ticket (%s)', async ticket => {
  const response = await POST(request({ target, restore: true, pin: '012345' }, 'POST', ticket))
  expect(await response.json()).toEqual({ requiresPassword: true })
  expect(refresh).not.toHaveBeenCalled()
})

it('revokes a removed PIN session without returning any credentials', async () => {
  tickets.discardAdminTicket.mockResolvedValue('admin-refresh')
  const response = await DELETE(request({ id: target }, 'DELETE', 'pin.random'))
  expect(response.status).toBe(204)
  expect(tickets.discardAdminTicket).toHaveBeenCalledWith(target, 'pin.random')
  expect(refresh).toHaveBeenCalledWith({ refresh_token: 'admin-refresh' })
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
})

it.each([{ id: target, app_metadata: { role: 'admin' } }, { id: first }])(
  'requires a password after a promotion or mismatched identity', async user => {
    refresh.mockResolvedValue({ data: { session: { ...session, user } }, error: null })
    const response = await POST(request({ target, previous, restore: true }))
    expect(response.status).toBe(401)
    expect(await response.json()).toEqual({ requiresPassword: true })
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
    expect(response.cookies.get('rosie-saved-' + first)).toBeUndefined()
  },
)

it('retains the saved login during an outage and clears it on explicit removal', async () => {
  refresh.mockResolvedValueOnce({ data: { session: null }, error: { status: 503 } })
  const response = await POST(request({ target, restore: true }))
  expect(response.status).toBe(503)
  expect(response.cookies.getAll()).toHaveLength(0)
  const removed = await DELETE(request({ id: target }, 'DELETE'))
  expect(removed.cookies.get('rosie-saved-' + target)?.value).toBe('')
  expect(signOut).toHaveBeenCalledWith({ scope: 'local' })
})
