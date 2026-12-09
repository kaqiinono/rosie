import type { StoryChapterDirectory } from '@rosie/english/utils/story-types'
import { lookupUserFromClaims } from '@/lib/api-auth'

export async function GET(request: Request) {
  const { user, unreachable } = await lookupUserFromClaims(request)
  if (!user) return new Response(null, { status: unreachable ? 503 : 401 })

  const { storySeries } = await import('@rosie/english/utils/story-data')
  const directory: StoryChapterDirectory = storySeries
    .filter(series => series.language === 'en')
    .map(({ slug, volumes }) => ({
      slug,
      volumes: volumes.map(({ slug, title, chapters }) => ({
        slug, title, chapters: chapters.map(({ key, title }) => ({ key, title })),
      })),
    }))
  return Response.json(directory, {
    headers: { 'Cache-Control': 'private, max-age=300', Vary: 'Authorization' },
  })
}
