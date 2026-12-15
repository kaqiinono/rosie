import { baiduAuthErrorCode } from '@rosie/core'
import { type NextRequest, NextResponse } from 'next/server'
import { lookupUserFromRequest } from '@/lib/api-auth'
import { BAIDU_VIDEO_COOKIE } from '@/lib/baidu-math-video'
import { fetchReadingUnitMedia } from '@/lib/baidu-reading-video'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const privateHeaders = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' }
const failure = (error: string, status: number) =>
  NextResponse.json({ error }, { status, headers: privateHeaders })

export async function GET(req: NextRequest, context: { params: Promise<{ unit: string; asset: string }> }) {
  const token = req.cookies.get(BAIDU_VIDEO_COOKIE)?.value
  if (!token) return failure('unauthorized', 401)
  const auth = await lookupUserFromRequest(new Request(req.url, {
    headers: { Authorization: 'Bearer ' + token },
  }))
  if (auth.unreachable) return failure('auth_unavailable', 503)
  if (!auth.user) return failure('unauthorized', 401)
  const { unit, asset } = await context.params
  if (asset !== 'video.mp4' && asset !== 'en.vtt') return failure('not_found', 404)
  const range = req.headers.get('range')
  if (range !== null && !/^bytes=(?:\d+-\d*|-\d+)$/i.test(range)) return failure('invalid_range', 416)

  try {
    const upstream = await fetchReadingUnitMedia(unit, asset, range, req.signal)
    if (!upstream) return failure('not_found', 404)
    const headers = new Headers({
      ...privateHeaders,
      'Content-Type': asset === 'video.mp4' ? 'video/mp4' : 'text/vtt; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'Referrer-Policy': 'no-referrer',
    })
    for (const name of ['content-length', 'content-range', 'accept-ranges']) {
      const value = upstream.headers.get(name)
      if (value) headers.set(name, value)
    }
    return new Response(upstream.body, { status: upstream.status, headers })
  } catch (error) {
    const code = baiduAuthErrorCode(error)
    if (code) return failure(code, 409)
    if (error instanceof Error && ['baidu_file_changed', 'theater_file_missing'].includes(error.message))
      return failure('not_found', 404)
    return failure('media_unavailable', 503)
  }
}
