import {
  createAdminSupabase,
  forbiddenResponse,
  isAdminRequestUser,
  unauthorizedResponse,
  getUserFromRequest,
} from '@/lib/api-auth'
import { aggregateAiQualityMetrics, type AiConversationMetricRow } from '@rosie/ai'

export const runtime = 'nodejs'

async function chatRows(db: ReturnType<typeof createAdminSupabase>, since: string, until: string) {
  const rows: AiConversationMetricRow[] = []
  let total = 0
  do {
    const { data, count, error } = await db.from('ai_conversations')
      .select('role,sources', rows.length ? {} : { count: 'exact' })
      .eq('role', 'assistant')
      .gte('created_at', since)
      .lt('created_at', until)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(rows.length, rows.length + 999)
    if (error) return { error, data: [], truncated: true }
    if (count !== null) total = count
    if (!data?.length) break
    rows.push(...data)
  } while (rows.length < Math.min(total, 10_000))
  return { data: rows, truncated: total > rows.length, error: null }
}

export async function GET(req: Request) {
  const user = await getUserFromRequest(req)
  if (!user) return unauthorizedResponse()
  if (!isAdminRequestUser(user)) return forbiddenResponse()

  const rawDays = Number(new URL(req.url).searchParams.get('days') ?? 7)
  const days = Number.isInteger(rawDays) && rawDays >= 1 && rawDays <= 90 ? rawDays : 7
  const now = Date.now()
  const since = new Date(now - days * 86_400_000).toISOString()
  const generatedAt = new Date(now).toISOString()
  const supabase = createAdminSupabase()
  const [conversations, sessions] = await Promise.all([
    chatRows(supabase, since, generatedAt),
    supabase
      .from('ai_teaching_sessions')
      .select('subject,status,hint_level,attempt_count,state')
      .gte('created_at', since)
      .limit(10_000),
  ])
  if (conversations.error || sessions.error) {
    return Response.json(
      { error: conversations.error?.message ?? sessions.error?.message ?? 'metrics_failed' },
      { status: 500 },
    )
  }
  return Response.json(
    {
      days,
      generatedAt,
      truncated: conversations.truncated,
      metrics: aggregateAiQualityMetrics(conversations.data ?? [], sessions.data ?? []),
    },
    { headers: { 'Cache-Control': 'private, no-store' } },
  )
}
