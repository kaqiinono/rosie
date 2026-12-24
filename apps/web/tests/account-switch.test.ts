import type { Session } from '@supabase/supabase-js'
import { beforeEach, expect, it, vi } from 'vitest'
import { changeSession, registerAccountCleanup } from '../../../packages/core/src/accountSessions'
import {
  browserSessionOptions, describeAccount, isActiveAccount, publishSession, readAccounts, saveAccounts,
} from '../../../packages/core/src/accountStorage'

vi.mock('../../../packages/core/src/supabase', () => ({
  supabase: { auth: { getSession: async () => ({ data: { session: session('first') } }) } },
}))

const url = 'https://stub.supabase.co'
const key = 'sb-stub-auth-token'

function session(id: string): Session {
  return {
    user: {
      id, email: id + '@rosie.app', app_metadata: {}, user_metadata: { username: id },
      aud: 'authenticated', created_at: '2026-01-01T00:00:00Z',
    },
    access_token: id + '-access', refresh_token: id + '-refresh', expires_in: 3600, token_type: 'bearer',
  }
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem(key, JSON.stringify(session('first')))
})

it('keeps the existing login and prevents late SDK work from reading or overwriting the next session', () => {
  const { storage } = browserSessionOptions(url)!
  expect(isActiveAccount('first')).toBe(true)
  const label = describeAccount(session('first').user)
  const next = session('second')
  publishSession(next, [label])

  expect(isActiveAccount('first')).toBe(false)
  expect(storage.getItem(key)).toBeNull()
  storage.setItem(key, JSON.stringify(session('first')))
  storage.removeItem(key)
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual(next)
  expect(localStorage.getItem(key + ':accounts')).not.toContain('first-refresh')

  browserSessionOptions(url)
  expect(isActiveAccount('second')).toBe(true)
  expect(readAccounts()).toEqual([label])
})

it('permits refresh for the same user but stops after a different tab changes accounts', () => {
  const { storage } = browserSessionOptions(url)!
  const refreshed = { ...session('first'), refresh_token: 'rotated' }
  storage.setItem(key, JSON.stringify(refreshed))
  expect(JSON.parse(storage.getItem(key)!)).toEqual(refreshed)
  localStorage.setItem(key, JSON.stringify(session('second')))
  expect(storage.getItem(key)).toBeNull()
  expect(() => publishSession(session('third'), [])).toThrow()
})

it('keeps the active account and playback when PIN verification fails, then prompts for the password', async () => {
  browserSessionOptions(url)
  saveAccounts([{ id: 'parent', username: 'Parent', requiresPin: true, requiresPassword: false }])
  const cleanup = vi.fn()
  const unregister = registerAccountCleanup(cleanup)
  const request = vi.fn().mockResolvedValueOnce({
    ok: false, status: 401, json: async () => ({ requiresPin: true, error: 'invalid_pin', remainingAttempts: 1 }),
  }).mockResolvedValueOnce({
    ok: false, status: 401, json: async () => ({ requiresPassword: true, error: 'pin_locked' }),
  })
  vi.stubGlobal('fetch', request)
  try {
    const attempt = () => changeSession('first', 'parent', undefined, '012345')
    expect(await attempt()).toMatchObject({ requiresPin: true, error: expect.stringContaining('1 次') })
    expect(JSON.parse(request.mock.calls[0][1].body)).toEqual({
      target: 'parent', restore: true, pin: '012345', previous: null,
    })
    expect(await attempt()).toMatchObject({ requiresPassword: true })
    expect(readAccounts()).toEqual([{ id: 'parent', username: 'Parent', requiresPassword: true }])
    expect(isActiveAccount('first')).toBe(true)
    expect(cleanup).not.toHaveBeenCalled()
  } finally {
    unregister()
    vi.unstubAllGlobals()
  }
})
