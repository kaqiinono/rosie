import { createClient, type Session } from '@supabase/supabase-js'
import { STORAGE_KEYS } from './constant'
import { canSwitchAccounts, describeAccount, ownsSession, publishSession, readAccounts, saveAccounts } from './accountStorage'
import { supabase } from './supabase'

export const AUTH_DEVICE_SIGN_OUT = 'rosie:device-sign-out'
export const AUTH_PASSWORD_SIGN_IN = 'rosie:password-sign-in'

export interface AccountResult {
  error: string | null
  requiresPassword?: boolean
  requiresPin?: boolean
}

interface SwitchResponse {
  session?: Session
  previousRequiresPassword?: boolean
  previousRequiresPin?: boolean
  error?: string
  requiresPassword?: boolean
  requiresPin?: boolean
  remainingAttempts?: number
}

type Cleanup = (accessToken: string | null) => Promise<void>
const cleanups = new Set<Cleanup>()

export function registerAccountCleanup(cleanup: Cleanup) {
  cleanups.add(cleanup)
  return () => { cleanups.delete(cleanup) }
}

async function cleanupSessions(token: string | null) {
  const results = await Promise.allSettled([...cleanups].map((cleanup) => cleanup(token)))
  return results.every((result) => result.status === 'fulfilled')
}

export function clearTabSelections() {
  try {
    sessionStorage.removeItem(STORAGE_KEYS.AI_CONVERSATION_ID)
    sessionStorage.removeItem(STORAGE_KEYS.AI_TEACHING_SESSION_ID)
    sessionStorage.removeItem(STORAGE_KEYS.RESCUE_QUEUE)
    sessionStorage.removeItem('rollover_keys')
    sessionStorage.removeItem('chinese_active_book')
  } catch { /* storage unavailable */ }
}

function clearDeviceSelections() {
  window.dispatchEvent(new Event(AUTH_DEVICE_SIGN_OUT))
  clearTabSelections()
  try {
    for (const key of [
      STORAGE_KEYS.ENGLISH_SEL_STAGE, STORAGE_KEYS.ENGLISH_SEL_UNITS, STORAGE_KEYS.ENGLISH_SEL_LESSONS,
      STORAGE_KEYS.WEEKLY_PLAN_LAST_LESSONS, STORAGE_KEYS.WEEKLY_PLAN_LAST_STAGES, STORAGE_KEYS.ADMIN_MATH_LESSON_FILTER,
    ]) localStorage.removeItem(key)
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(`${STORAGE_KEYS.CHINESE_CHARS_FILTER}:`)) localStorage.removeItem(key)
    }
  } catch { /* Keep all account-owned drafts. */ }
}

export function handleExpiredSession(token: string) {
  clearDeviceSelections()
  void cleanupSessions(token)
}

export function unlockAccount(id: string) {
  window.dispatchEvent(new CustomEvent(AUTH_PASSWORD_SIGN_IN, { detail: id }))
}

const endpoint = '/api/auth/accounts'
const headers = { 'Content-Type': 'application/json', 'X-Rosie-Accounts': '1' }
const changed = { error: '账号状态已变化，请刷新后重试。' }

async function forgetTickets(id?: string) {
  const response = await fetch(endpoint, {
    method: 'DELETE', headers, body: JSON.stringify(id ? { id } : { all: true }),
    signal: AbortSignal.timeout(20_000),
  })
  return response.ok
}

export async function forgetAccount(id: string): Promise<AccountResult> {
  if (!id || !readAccounts().some((item) => item.id === id)) return changed
  if (!await forgetTickets(id)) return { error: '暂时无法移除账号，请稍后重试。' }
  if (!ownsSession()) return changed
  saveAccounts(readAccounts().filter((item) => item.id !== id))
  return { error: null }
}

export async function endSession(all: boolean): Promise<AccountResult> {
  if (all) {
    if (!await forgetTickets()) return { error: '暂时无法退出全部账号，请稍后重试。' }
    if (!ownsSession()) return changed
    saveAccounts([])
  }
  const { data } = await supabase.auth.getSession()
  if (!ownsSession()) return changed
  if (data.session) {
    await cleanupSessions(data.session.access_token)
    if (!ownsSession()) return changed
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    if (error) return { error: '退出失败，请检查网络后重试。' }
  }
  clearDeviceSelections()
  window.location.replace('/auth')
  return { error: null }
}

// A bad password must leave the current client (and its refresh token) intact.
async function passwordSession(email: string, password: string) {
  const client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: {
      persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: 'rosie-account-login-' + crypto.randomUUID(),
    },
  })
  try {
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error) throw error
    if (!data.session) throw new Error('登录失败')
    return data.session
  } finally {
    await client.auth.stopAutoRefresh()
  }
}

async function exchange(
  target: string,
  previous: Session | null,
  restore: boolean,
  pin?: string,
): Promise<AccountResult | { data: SwitchResponse }> {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: previous ? { ...headers, Authorization: 'Bearer ' + previous.access_token } : headers,
    body: JSON.stringify({
      target, restore, pin,
      previous: previous && { id: previous.user.id, refreshToken: previous.refresh_token },
    }),
    signal: AbortSignal.timeout(20_000),
  })
  const result: SwitchResponse = await response.json()
  if (!ownsSession()) return changed
  if (!response.ok) {
    if (result.error === 'unavailable' || response.status >= 500) return { error: '服务暂时不可用，请稍后重试。' }
    const locked = result.error === 'pin_locked' || (result.error === 'invalid_pin' && result.remainingAttempts === 0)
    const requiresPassword = locked || result.requiresPassword === true || result.error === 'password_required'
    if (requiresPassword || result.requiresPin) {
      const prompt = { requiresPassword, requiresPin: !requiresPassword }
      saveAccounts(readAccounts().map(item => item.id === target ? { ...item, ...prompt } : item))
      if (requiresPassword) {
        return { ...prompt, error: locked ? '家长 PIN 已连续输错 5 次，请使用登录密码。' : '请使用登录密码重新验证。' }
      }
      const attempts = result.remainingAttempts
      const hint = typeof attempts === 'number' && attempts > 0 ? `还可尝试 ${attempts} 次。` : ''
      return { ...prompt, error: result.error === 'invalid_pin' ? `家长 PIN 错误。${hint}` : '请输入家长 PIN。' }
    }
    return { error: response.status === 401 ? '当前登录已过期，请重新登录。' : '切换失败，请稍后重试。' }
  }

  return { data: result }
}

export async function changeSession(
  currentId: string | undefined,
  targetId: string | undefined,
  credentials?: { email: string; password: string },
  pin?: string,
): Promise<AccountResult> {
  if (!canSwitchAccounts()) return { error: '切换账号需要启用浏览器存储。' }
  let candidate = credentials && await passwordSession(credentials.email, credentials.password)
  const target = targetId ?? candidate?.user.id
  if (!target || (candidate && candidate.user.id !== target)) return { error: '账号信息已变化，请重新添加。' }
  if (target === currentId) return { error: '当前已登录此账号。' }
  const { data: { session: previous } } = await supabase.auth.getSession()
  if (previous?.user.id !== currentId || !ownsSession()) return changed

  // Stage PIN logins just like password logins. Failed guesses leave playback,
  // parent grants and the current browser session untouched.
  if (pin && previous && !candidate) {
    const verified = await exchange(target, null, true, pin)
    if ('error' in verified) return verified
    candidate = verified.data.session
    if (!candidate?.access_token || !candidate.refresh_token || candidate.user.id !== target) return changed
  }
  if (previous && !await cleanupSessions(previous.access_token)) {
    return { error: '未能清理当前账号的播放或家长授权，请稍后重试。' }
  }
  if (!ownsSession()) return changed
  const exchanged = await exchange(target, previous, !candidate, candidate ? undefined : pin)
  if ('error' in exchanged) return exchanged
  const result = exchanged.data
  const next = candidate ?? result.session
  if (!next?.access_token || !next.refresh_token || next.user.id !== target) return changed
  const remaining = readAccounts().filter(item => item.id !== currentId && item.id !== target)
  if (previous) remaining.unshift({
    ...describeAccount(previous.user),
    requiresPassword: !!result.previousRequiresPassword,
    requiresPin: !!result.previousRequiresPin,
  })
  publishSession(next, remaining)
  clearDeviceSelections()
  unlockAccount(next.user.id)
  window.location.replace('/')
  return { error: null }
}
