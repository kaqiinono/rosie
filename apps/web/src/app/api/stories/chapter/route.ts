import { lookupUserFromClaims } from '@/lib/api-auth'
import { getStoryChapter, StoryVersionChanged } from '@/lib/story-library'

const headers = { 'Cache-Control': 'private, no-store' }
const empty = (status: number) => new Response(null, { status, headers })
const slug = /^[a-z0-9-]{1,120}$/

export async function GET(request: Request) {
  const { user, unreachable } = await lookupUserFromClaims(request)
  if (!user) return empty(unreachable ? 503 : 401)
  const query = new URL(request.url).searchParams
  const series = query.get('series')
  const volume = query.get('volume')
  const chapter = query.get('chapter')
  const version = query.get('version')
  if (!series || !volume || !chapter || !version ||
      !slug.test(series) || !slug.test(volume) || !/^[a-zA-Z0-9_-]{1,120}$/.test(chapter) ||
      !/^[0-9a-f]{64}$/.test(version)) return empty(400)

  try {
    const body = await getStoryChapter(series, volume, chapter, version)
    return body ? Response.json(body, { headers }) : empty(404)
  } catch (error) {
    return empty(error instanceof StoryVersionChanged ? 409 : 503)
  }
}
