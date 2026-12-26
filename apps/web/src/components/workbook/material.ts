import { supabase } from '@rosie/core'
import type { Page } from '@rosie/workbook'
export { buildSheet } from './buildSheet'

export async function pageURL(owner: string,page: Page,signal: AbortSignal,ref?: number) {
  const {data:{session}} = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw Error('请重新登录')
  const response = await fetch('/api/workbook/page?page='+page.key+(ref === undefined ? '' : '&ref='+ref),{
    headers:{Authorization:'Bearer '+session.access_token},signal,cache:'no-store',
  })
  if (!response.ok) throw Error(response.status === 403 ? '本页正在修订' : '题图暂时打不开')
  const blob = await response.blob()
  signal.throwIfAborted()
  return URL.createObjectURL(blob)
}
