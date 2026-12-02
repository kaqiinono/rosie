import { supabase } from '@rosie/core'
import { EXTRA_PRACTICE_API } from './model'

export class ExtraPracticeRequestError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message)
  }
}

export async function requestExtraPractice<T>(userId: string, query = '', init: RequestInit = {}): Promise<T> {
  const { data, error } = await supabase.auth.getSession()
  if (error || data.session?.user.id !== userId) throw new Error('登录已过期，请重新登录。')
  const headers = new Headers(init.headers)
  headers.set('Authorization', `Bearer ${data.session.access_token}`)
  if (init.body) headers.set('Content-Type', 'application/json')
  const response = await fetch(EXTRA_PRACTICE_API + query, { ...init, headers, cache: 'no-store' })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new ExtraPracticeRequestError(result?.message ?? result?.error ?? '请求失败，请重试。', result?.code)
  }
  return result as T
}
