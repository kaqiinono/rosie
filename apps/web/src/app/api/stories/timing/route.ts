import { lookupUserFromClaims } from '@/lib/api-auth'
import { getStoryTiming } from '@/lib/story-library'

const headers = { 'Cache-Control': 'private, no-store' }
const empty = (status: number) => new Response(null, { status, headers })
const slug = /^[a-z0-9-]{1,160}$/

export async function GET(request: Request) {
  const { user, unreachable } = await lookupUserFromClaims(request)
  if (!user) return empty(unreachable ? 503 : 401)

  const params = new URL(request.url).searchParams
  const series = params.get('series')
  const volume = params.get('volume')
  const file = params.get('file')
  if (!series || !slug.test(series) || !volume || !slug.test(volume) ||
      (file !== 'track-index.json' && file !== 'title.vtt' && file !== 'credits.vtt')) return empty(400)

  try {
    const text = await getStoryTiming(series, volume, file)
    if (text === null) return empty(404)
    const type = file === 'track-index.json' ? 'application/json' : 'text/vtt'
    return new Response(text, { headers: { ...headers, 'Content-Type': type + '; charset=utf-8' } })
  } catch {
    return empty(503)
  }
}
