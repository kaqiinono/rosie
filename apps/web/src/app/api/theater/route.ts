import { NextResponse } from 'next/server'
import { createAdminSupabase, getUserFromRequest } from '@/lib/api-auth'
import { readTheaterCatalog, readTheaterCollection, readTheaterFilm, readTheaterShelf, theaterError, theaterPrivateHeaders, theaterRequestError } from '@/lib/baidu-theater'
import { validTheaterCollectionSlug, validTheaterId } from '@/lib/theater/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function readSavedWordSources(userId: string) {
  const db = createAdminSupabase()
  const pageSize = 250
  const rows = []
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await db.from('theater_study_items')
      .select('film_id,item_key,position_ms,cue_text,detail,film:theater_films!inner(title)')
      .eq('user_id', userId).eq('kind', 'word')
      .order('film_id').order('item_key').range(offset, offset + pageSize - 1)
      .returns<{
        film_id: string; item_key: string; position_ms: number; cue_text: string; detail: string; film: { title: string }
      }[]>()
    if (error) throw error
    rows.push(...data)
    if (data.length < pageSize) return rows
  }
}

export async function GET(request: Request) {
  const user = await getUserFromRequest(request)
  if (!user) return theaterError('登录已过期，请重新登录。', 401)
  const params = new URL(request.url).searchParams
  const filmId = params.get('filmId')
  try {
    if (params.get('wordSources') === '1') {
      return NextResponse.json(await readSavedWordSources(user.id), { headers: theaterPrivateHeaders })
    }
    const collectionSlug = params.get('collection')
    if (collectionSlug !== null) {
      if (!validTheaterCollectionSlug(collectionSlug)) return theaterError('找不到这个合集。', 404)
      const collection = await readTheaterCollection(collectionSlug)
      if (!collection) return theaterError('合集暂不可观看。', 404)
      return NextResponse.json(collection, { headers: theaterPrivateHeaders })
    }
    if (params.get('shelf') === '1') {
      return NextResponse.json(await readTheaterShelf(user.id), { headers: theaterPrivateHeaders })
    }
    if (filmId === null) return NextResponse.json(await readTheaterCatalog(), { headers: theaterPrivateHeaders })
    if (!validTheaterId(filmId)) return theaterError('这部影片不可播放。', 404)
    const film = await readTheaterFilm(filmId)
    if (!film) return theaterError('这部影片已下架或暂不可播放。', 404)
    return NextResponse.json(film, { headers: theaterPrivateHeaders })
  } catch (error) {
    return theaterRequestError(error)
  }
}
