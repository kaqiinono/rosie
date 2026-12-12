'use client'

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { isAuthError, type User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { STORAGE_KEYS } from './constant'

interface AuthContextType {
  user: User | null
  loading: boolean
  signIn: (email: string, password: string, username?: string) => Promise<{ error: string | null }>
  signUp: (
    email: string,
    password: string,
    recoveryEmail?: string,
    username?: string,
  ) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | null>(null)
export const AUTH_DEVICE_SIGN_OUT = 'rosie:device-sign-out'
export const AUTH_PASSWORD_SIGN_IN = 'rosie:password-sign-in'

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

  useEffect(() => {
    // onAuthStateChange emits an INITIAL_SESSION event on subscribe, so it
    // already delivers the current session — a separate getSession() call is
    // redundant and (because it does a raw setUser) creates a second `user`
    // object reference that re-fires every hook depending on [user].
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const next = session?.user ?? null
      // Preserve the same User object reference when the id is unchanged (e.g.
      // TOKEN_REFRESHED) to avoid re-triggering [user]-dependent effects.
      setUser((prev) => (prev?.id === next?.id && _event !== 'USER_UPDATED' ? prev : next))
      setLoading(false)
    })

    return () => subscription.unsubscribe()
  }, [])

  const signIn = async (email: string, password: string, username?: string) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password })
      if (!error && data.user) {
        window.dispatchEvent(new CustomEvent(AUTH_PASSWORD_SIGN_IN, { detail: data.user.id }))
        const savedUsername: unknown = data.user.user_metadata.username
        const savedLoginName = typeof savedUsername === 'string' ? savedUsername.trim().toLowerCase() : ''
        if (username && savedLoginName !== username.toLowerCase()) {
          // Keep a successful login independent of this profile update.
          void supabase.auth.updateUser({ data: { username } }).catch(() => undefined)
        }
      }
      return { error: error ? formatSignInError(error) : null }
    } catch (error) {
      return { error: formatSignInError(error) }
    }
  }

  const signUp = async (email: string, password: string, recoveryEmail?: string, username?: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { username, recovery_email: recoveryEmail?.trim() || null } },
    })
    return { error: error?.message ?? null }
  }

  const signOut = async () => {
    window.dispatchEvent(new Event(AUTH_DEVICE_SIGN_OUT))
    try {
      // Only reset unscoped selections. User-owned drafts stay available on
      // the next sign-in, and Supabase needs its session to complete signOut.
      for (const key of [
        STORAGE_KEYS.ENGLISH_SEL_STAGE, STORAGE_KEYS.ENGLISH_SEL_UNITS, STORAGE_KEYS.ENGLISH_SEL_LESSONS,
        STORAGE_KEYS.WEEKLY_PLAN_LAST_LESSONS, STORAGE_KEYS.WEEKLY_PLAN_LAST_STAGES, STORAGE_KEYS.ADMIN_MATH_LESSON_FILTER,
      ]) localStorage.removeItem(key)
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith(`${STORAGE_KEYS.CHINESE_CHARS_FILTER}:`)) localStorage.removeItem(key)
      }
      sessionStorage.removeItem(STORAGE_KEYS.AI_CONVERSATION_ID)
      sessionStorage.removeItem(STORAGE_KEYS.AI_TEACHING_SESSION_ID)
      sessionStorage.removeItem(STORAGE_KEYS.RESCUE_QUEUE)
    } catch {
      /* ignore */
    }
    setUser(null)
    await supabase.auth.signOut()
  }

  return (
    <AuthContext.Provider value={{ user, loading, signIn, signUp, signOut }}>
      {children}
    </AuthContext.Provider>
  )
}
