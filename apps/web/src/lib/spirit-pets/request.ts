import { supabase } from '@rosie/core'

export async function spiritRequest<T>(owner: string, path: 'activity' | 'challenge' | 'focus' | 'celebration', body: object): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw new Error('请重新登录。')
  const response = await fetch('/api/spirit-pets/' + path, {
    method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(20000),
    headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null)
  const payload = await response?.json().catch(() => null)
  if (!response?.ok || !payload) throw new Error(payload?.error || '未能同步，请联网后重试。')
  return payload
}
