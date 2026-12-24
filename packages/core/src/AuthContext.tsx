'use client'

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { isAuthError, type User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import {
  describeAccount, isAccountListChange, isSessionChange, loginEmail, matchesTab, ownsSession,
  readAccounts, type SavedAccount,
} from './accountStorage'
import {
  changeSession, clearTabSelections, endSession, forgetAccount,
  handleExpiredSession, unlockAccount, type AccountResult,
} from './accountSessions'

export { isActiveAccount, loginEmail, type SavedAccount } from './accountStorage'
export { AUTH_DEVICE_SIGN_OUT, AUTH_PASSWORD_SIGN_IN, registerAccountCleanup } from './accountSessions'

interface AuthContextType {
  user: User | null
  loading: boolean
  accounts: SavedAccount[]
  signIn: (email: string, password: string, username?: string) => Promise<AccountResult>
  switchAccount: (id: string, password?: string, pin?: string) => Promise<AccountResult>
  removeAccount: (id: string) => Promise<AccountResult>
  signUp: (
    email: string,
    password: string,
    recoveryEmail?: string,
    username?: string,
  ) => Promise<{ error: string | null }>
  signOut: () => Promise<AccountResult>
  signOutAll: () => Promise<AccountResult>
}

const AuthContext = createContext<AuthContextType | null>(null)

function formatSignInError(error: unknown): string {
  const authError = isAuthError(error) ? error : undefined
  const status = authError?.status
  let code = authError?.code ?? (status ? `HTTP_${status}` : 'login_failed')
  let message = '登录失败，请稍后重试'

  if (code === 'invalid_credentials') {
    message = '用户名或密码错误'
  } else if (code === 'over_request_rate_limit' || status === 429) {
    message = '登录请求过于频繁，请稍后再试'
  } else if (
    code === 'request_timeout' ||
    status === 408 ||
    status === 504 ||
    (error instanceof Error && error.name === 'TimeoutError')
  ) {
    message = '登录请求超时，请重试'
    if (code === 'login_failed') code = 'client_timeout'
  } else if (authError?.name === 'AuthRetryableFetchError' && status === 0) {
    message = '无法连接登录服务，请检查网络后重试'
    code = 'network_error'
  } else if (status && status >= 500) {
    message = '登录服务暂时不可用，请稍后再试'
  }

  const time = new Date().toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
  return `${message}（北京时间 ${time}，错误码 ${code}）`
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [saved, setSaved] = useState<SavedAccount[]>([])
  const busy = useRef(false)
  const signingOut = useRef(false)

  useEffect(() => {
    let previousToken: string | null = null
    let leaving = false
    function followAccountChange() {
      if (ownsSession() || leaving) return
      leaving = true
      clearTabSelections()
      setLoading(true)
      window.location.replace('/')
    }
    function onStorage(event: StorageEvent) {
      if (isSessionChange(event)) followAccountChange()
      if (isAccountListChange(event)) setSaved(readAccounts())
    }
    // onAuthStateChange emits an INITIAL_SESSION event on subscribe, so it
    // already delivers the current session — a separate getSession() call is
    // redundant and (because it does a raw setUser) creates a second `user`
    // object reference that re-fires every hook depending on [user].
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!ownsSession()) {
        followAccountChange()
        return
      }
      // A delayed SDK broadcast from the old account can arrive after navigation.
      if (!matchesTab(session?.user.id ?? null)) return
      if (_event === 'SIGNED_OUT' && previousToken && !signingOut.current) {
        handleExpiredSession(previousToken)
      }
      previousToken = session?.access_token ?? null
      const next = session?.user ?? null
      // Preserve the same User object reference when the id is unchanged (e.g.
      // TOKEN_REFRESHED) to avoid re-triggering [user]-dependent effects.
      setUser((prev) => (prev?.id === next?.id && _event !== 'USER_UPDATED' ? prev : next))
      setLoading(false)
    })

    setSaved(readAccounts())
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', followAccountChange)
    return () => {
      subscription.unsubscribe()
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', followAccountChange)
    }
  }, [])

  async function run(action: () => Promise<AccountResult>): Promise<AccountResult> {
    if (busy.current || loading) return { error: '正在处理账号，请稍候。' }
    busy.current = true
    try {
      const execute = () => ownsSession() ? action() : Promise.resolve({ error: '账号已变更，请刷新页面。' })
      // Serialize interactive switches between tabs independently of SDK token refresh.
      if (navigator.locks) {
        return await navigator.locks.request('rosie:account-change', { ifAvailable: true }, lock =>
          lock ? execute() : { error: '另一个页面正在切换账号，请稍候。' })
      }
      return await execute()
    } catch (error) {
      return { error: isAuthError(error) ? formatSignInError(error) : '账号操作失败，请检查网络和浏览器存储后重试。' }
    } finally {
      busy.current = false
      setSaved(readAccounts())
    }
  }

  const signIn = (email: string, password: string, username?: string) => run(async () => {
    if (user || readAccounts().some(account => loginEmail(account.username) === email)) {
      if (user?.email === email) return { error: '当前已登录此账号。' }
      return changeSession(user?.id, undefined, { email, password })
    }
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: formatSignInError(error) }
    if (data.user) {
      unlockAccount(data.user.id)
      const savedUsername: unknown = data.user.user_metadata.username
      const savedLoginName = typeof savedUsername === 'string' ? savedUsername.trim().toLowerCase() : ''
      if (username && savedLoginName !== username.toLowerCase()) {
        // Keep a successful login independent of this profile update.
        void supabase.auth.updateUser({ data: { username } }).catch(() => undefined)
      }
    }
    return { error: null }
  })

  const switchAccount = (id: string, password?: string, pin?: string) => run(async () => {
    const account = readAccounts().find(item => item.id === id)
    if (!account || user?.id === id) return { error: '请选择其他账号。' }
    if (password) return changeSession(user?.id, id, { email: loginEmail(account.username), password })
    if (account.requiresPassword) return { error: '请输入登录密码。', requiresPassword: true }
    if (account.requiresPin && (!pin || !/^\d{6}$/.test(pin))) {
      return { error: '请输入六位数字家长 PIN。', requiresPin: true }
    }
    return changeSession(user?.id, id, undefined, account.requiresPin ? pin : undefined)
  })

  const signUp = async (email: string, password: string, recoveryEmail?: string, username?: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username, recovery_email: recoveryEmail?.trim() || null } },
    })
    return { error: error?.message ?? null }
  }

  const signOut = (all = false) => run(async () => {
    signingOut.current = true
    try {
      return await endSession(all)
    } finally {
      signingOut.current = false
    }
  })

  const accounts = user
    ? [describeAccount(user), ...saved.filter(item => item.id !== user.id)]
    : saved

  return (
    <AuthContext.Provider value={{
      user, loading, accounts, signIn, signUp, switchAccount,
      removeAccount: id => run(() => forgetAccount(id)),
      signOut: () => signOut(), signOutAll: () => signOut(true),
    }}>
      {children}
    </AuthContext.Provider>
  )
}
