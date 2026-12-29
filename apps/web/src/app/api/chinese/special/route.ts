import { NextResponse } from 'next/server'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import {
  favoriteSpecial, submitReviewInk, refineInk, gradeQuestion, isRecord, parseBook, parseId, previewQuestion, readAttempt, readFormalHistory, readReviews, readShelf, readSpecialPlanProgress,
  saveWritingDraft, requireParent, SpecialError, startQuestion, submitQuestion,
} from '@/lib/chinese-special-practice'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

async function handle(request: Request) {
  try {
    const { user, unreachable } = await lookupUserFromRequest(request)
    if (!user) return unreachable ? json({ error: '暂时无法验证登录状态。' }, 503) : json({ error: '请先登录。' }, 401)
    const db = createAdminSupabase()
    if (request.method === 'GET') {
      const params = new URL(request.url).searchParams
      if (params.has('formalHistory')) return json(await readFormalHistory(db, user.id, params.get('books') === '1', params))
      if (params.has('planProgress')) return json(await readSpecialPlanProgress(db, user.id))
      if (params.has('previewAfter')) return json(await previewQuestion(db, user.id, parseId(params.get('previewAfter'))))
      if (params.has('id')) return json(await readAttempt(db, user.id, parseId(params.get('id'))))
      return json(await readShelf(db, user.id, parseBook(params.get('book'))))
    }
    if (Number(request.headers.get('content-length')) > 2_000_000) throw new SpecialError('笔迹记录过大。', 413)
    const body: unknown = await request.json().catch(() => null)
    if (!isRecord(body)) throw new SpecialError('请求格式无效。')
    switch (body.action) {
      case 'favorite-open':
      case 'favorite-submit':
        return json(await favoriteSpecial(db, user.id, body))
      case 'start':
        return json(await startQuestion(db, user.id, body))
      case 'draft':
        return json(await saveWritingDraft(db, user.id, body))
      case 'submit':
        return json(await submitQuestion(db, user.id, parseId(body.id), body.cells, body.next))
      case 'review-ink':
        return json(await submitReviewInk(db, user.id, body))
      case 'refine-ink':
        return json(await refineInk(db, user.id, body, request.signal))
      case 'reviews':
        await requireParent(db, user.id, body.pin)
        return json(await readReviews(db, user.id, parseBook(body.book), body.offset, body.history === true))
      case 'grade':
        await requireParent(db, user.id, body.pin)
        return json(await gradeQuestion(db, user.id, parseId(body.id), body.decisions))
      default:
        throw new SpecialError('未知的专项练习操作。')
    }
  } catch (error) {
    if (error instanceof SpecialError) return json({ error: error.message }, error.status)
    console.error('[chinese-special]', isRecord(error) ? error.code ?? error.name : 'unavailable')
    return json({ error: '专项练习暂时无法读取或保存，请稍后重试。' }, 503)
  }
}

export const GET = handle
export const POST = handle
