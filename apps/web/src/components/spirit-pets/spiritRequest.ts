import { supabase } from '@rosie/core'

export async function spiritRequest<T>(owner: string, path: 'album' | 'teach', input: object, signal?: AbortSignal): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw new Error('请重新登录。')
  const response = await fetch('/api/spirit-pets/' + path, {
    method: 'POST', cache: 'no-store', body: JSON.stringify(input),
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(18000)]) : AbortSignal.timeout(18000),
  }).catch(() => null)
  const result = await response?.json().catch(() => null)
  if (!response?.ok || !result) throw new Error(result?.error || '网络暂时不可用，请重试。')
  return result
}
