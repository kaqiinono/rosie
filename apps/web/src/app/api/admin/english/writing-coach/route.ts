import { createAdminSupabase, requireAdminFromRequest } from '@/lib/api-auth'
import { requestWritingReview, writingModel } from '@/lib/writing-coach'
import { displayRun, evaluationCases } from '@/lib/writing-coach-evaluations'
import { containsContact } from '@rosie/english/writing/coach/analysis'
import { parseReview, type EvaluationResult, type EvaluationRun } from '@rosie/english/writing/coach/evaluation/types'

export const runtime = 'nodejs'
export const maxDuration = 45

const table = 'writing_coach_evaluations'
const columns = 'id,sample_id,snapshot,model,created_at,status,elapsed_ms,feedback,failure,review,reviewed_at,revision'
const uuid = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i

function reply(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

type AdminDb = ReturnType<typeof createAdminSupabase>
type Reservation = { outcome: EvaluationResult['outcome'] | 'conflict'; run_id: string | null }

function adminRoute(handler: (req: Request, db: AdminDb, actor: string) => Promise<Response>) {
  return async (req: Request) => {
    try {
      const user = await requireAdminFromRequest(req)
      if (!user) return reply({ error: 'forbidden' }, 403)
      return await handler(req, createAdminSupabase(), user.id)
    } catch {
      return reply({ error: 'storage' }, 503)
    }
  }
}

async function command(req: Request): Promise<Record<string, unknown> | null> {
  if (Number(req.headers.get('content-length')) > 8192) return null
  const body = await req.json().catch(() => null)
  return body && typeof body === 'object' && !Array.isArray(body) ? body : null
}

export const GET = adminRoute(async (req, db, actor) => {
  const params = new URL(req.url).searchParams
  const sample = params.get('sample')
  if (sample !== null) {
    const offset = Number(params.get('offset') ?? 0)
    if (!evaluationCases.some(item => item.snapshot.id === sample) || !Number.isSafeInteger(offset) || offset < 0) {
      return reply({ error: 'invalid_sample' }, 400)
    }
    const { data, error } = await db.from(table).select(columns)
      .eq('admin_id', actor).eq('sample_id', sample)
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + 10).returns<EvaluationRun[]>()
    if (error) throw error
    return reply({ runs: data.slice(0, 10).map(displayRun), more: data.length > 10 })
  }
  const { data, error } = await db.from('writing_coach_latest').select(columns)
    .eq('admin_id', actor).returns<EvaluationRun[]>()
  if (error) throw error
  return reply({
    model: writingModel,
    configured: Boolean(process.env.ZHIPU_API_KEY?.trim()) && Number(process.env.AI_CHAT_DAILY_LIMIT ?? 100) !== 0,
    cases: evaluationCases.map(item => item.snapshot),
    latest: data.map(displayRun),
  })
})

export const POST = adminRoute(async (req, db, actor) => {
  const body = await command(req)
  const item = evaluationCases.find(entry => entry.snapshot.id === body?.sample)
  if (!item || !body || typeof body.id !== 'string' || !uuid.test(body.id) ||
    Object.keys(body).some(k => !['sample', 'version', 'id', 'mode', 'previousId'].includes(k)) ||
    containsContact(item.snapshot.text)) return reply({ error: 'invalid_sample' }, 400)
  const { snapshot, point } = item
  if (body.version !== snapshot.version) return reply({ error: 'changed' }, 409)
  // Older open tabs have no observed run ID. They may recover an existing
  // attempt, but cannot silently retest a result they have not acknowledged.
  const legacy = body.mode === undefined && body.previousId === undefined
  const mode = legacy ? 'remaining' : body.mode
  const previousId = legacy ? null : body.previousId
  if ((mode !== 'manual' && mode !== 'remaining') ||
    (previousId !== null && (typeof previousId !== 'string' || !uuid.test(previousId)))) {
    return reply({ error: 'invalid_sample' }, 400)
  }

  const { data: reservation, error: reserveError } = await db.rpc('reserve_writing_coach_evaluation', {
    p_admin_id: actor, p_id: body.id, p_snapshot: snapshot, p_model: writingModel,
    p_mode: mode, p_previous_id: previousId,
  }).single<Reservation>()
  if (reserveError || !reservation) throw reserveError
  const { outcome, run_id: runId } = reservation
  if (!runId || outcome === 'conflict') return reply({ error: 'conflict' }, 409)
  if (outcome !== 'reserved') {
    const { data, error } = await db.from(table).select(columns)
      .eq('admin_id', actor).eq('id', runId).eq('sample_id', snapshot.id).maybeSingle<EvaluationRun>()
    if (error) throw error
    if (!data || data.snapshot.version !== snapshot.version) return reply({ error: 'conflict' }, 409)
    return reply({ ...displayRun(data), outcome })
  }
  if (runId !== body.id.toLowerCase()) return reply({ error: 'conflict' }, 409)

  const start = Date.now()
  const { feedback, failure } = await requestWritingReview(
    actor, point, snapshot.text, snapshot.reading, req.signal,
  ).catch(() => ({ feedback: null, failure: 'interrupted' as const }))
  const { data, error } = await db.from(table).update({
    status: feedback ? 'ok' : 'fallback', elapsed_ms: Math.max(0, Date.now() - start), feedback, failure,
  }).eq('admin_id', actor).eq('id', runId).eq('status', 'pending').select(columns).single<EvaluationRun>()
  if (error) throw error
  return reply({ ...data, outcome })
})

export const PATCH = adminRoute(async (req, db, actor) => {
  const body = await command(req)
  const review = parseReview(body?.review)
  if (!review || !body || typeof body.id !== 'string' || !uuid.test(body.id) ||
    typeof body.revision !== 'number' || !Number.isSafeInteger(body.revision) || body.revision < 0) {
    return reply({ error: 'invalid_review' }, 400)
  }
  const { data, error } = await db.from(table).update({
    review, reviewed_at: new Date().toISOString(), revision: body.revision + 1,
  }).eq('admin_id', actor).eq('id', body.id).eq('status', 'ok')
    .eq('revision', body.revision).select(columns).maybeSingle<EvaluationRun>()
  if (error) throw error
  return data ? reply(data) : reply({ error: 'conflict' }, 409)
})
