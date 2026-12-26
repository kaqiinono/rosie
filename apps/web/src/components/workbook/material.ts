import { supabase } from '@rosie/core'
import type { Page } from '@rosie/workbook'
export { buildSheet } from './buildSheet'

async function pageBlob(owner: string,page: Page,signal: AbortSignal,ref?: number) {
  const {data:{session}} = await supabase.auth.getSession()
  if (!session || session.user.id !== owner) throw Error('请重新登录')
  const response = await fetch('/api/workbook/page?page='+page.key+(ref === undefined ? '' : '&ref='+ref),{
    headers:{Authorization:'Bearer '+session.access_token},signal,cache:'no-store',
  })
  if (!response.ok) throw Error(response.status === 403 ? '本页正在修订' : '题图暂时打不开')
  const blob = await response.blob()
  signal.throwIfAborted()
  return blob
}

export async function pageURL(owner: string,page: Page,signal: AbortSignal,ref?: number) {
  return URL.createObjectURL(await pageBlob(owner,page,signal,ref))
}

// 只保留下一篇的原卷。作答、版本和批改结果在进入页面时实时读取。
let upcoming: {
  owner: string
  page: Page
  request: AbortController
  image: Promise<Blob | undefined>
  expiry?: number
} | undefined

export function preloadReading(owner: string, page: Page) {
  if (upcoming?.owner !== owner || upcoming.page.key !== page.key) {
    upcoming?.request.abort()
    const request = new AbortController()
    const image = pageBlob(owner,page,request.signal).catch(() => undefined)
    upcoming = { owner, page, request, image }
  }
  const slot = upcoming
  window.clearTimeout(slot.expiry)
  return () => {
    // 翻篇会先卸载当前页，给新页留出接管请求的时间。
    if (upcoming !== slot) return
    slot.expiry = window.setTimeout(() => {
      if (upcoming !== slot) return
      slot.request.abort()
      upcoming = undefined
    }, 15_000)
  }
}

export async function readerImage(owner: string, page: Page, signal: AbortSignal) {
  const cached = upcoming
  if (cached?.owner === owner && cached.page.key === page.key) {
    window.clearTimeout(cached.expiry)
    upcoming = undefined
    signal.addEventListener('abort', () => cached.request.abort(), { once: true })
    // 预取后可能已暂停开放，复用前核对。未命中时仍由原接口鉴权。
    const [image, {data, error}, {data: {session}}] = await Promise.all([
      cached.image,
      supabase.from('workbook_moderation').select('status').eq('page_key',page.key).abortSignal(signal).maybeSingle(),
      supabase.auth.getSession(),
    ])
    signal.throwIfAborted()
    if (session?.user.id !== owner) throw Error('请重新登录')
    if (image && !error && data?.status !== 'hold') return image
  }
  return pageBlob(owner,page,signal)
}
