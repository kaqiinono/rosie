import { getUserFromRequest } from '@/lib/api-auth'
import { requestWritingReview } from '@/lib/writing-coach'
import { containsContact } from '@rosie/english/writing/coach/analysis'
import { teachingPoint } from '@rosie/english/writing/coach/material'
import { dayAt, daysPerWeek, grades, projectKey, years } from '@rosie/english/writing/course/catalog'

export const runtime = 'nodejs'

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

export async function POST(req: Request) {
  const user = await getUserFromRequest(req)
  if (!user) return reply({ error: 'unauthorized' }, 401)
  if (Number(req.headers.get('content-length')) > 32_768) return reply({ error: 'too_large' }, 413)
  const body: unknown = await req.json().catch(() => null)
  if (!body || typeof body !== 'object' || Array.isArray(body)) return reply({ error: 'bad_request' }, 400)
  const { task, position, text } = body as Record<string, unknown>
  // Resolve the task server-side. Never accept teaching instructions from a client
  // or send the child's journal, signature, previous work or user ID to GLM.
  const project = grades.flatMap(grade => years[grade]).find(item => projectKey(item) === task)
  if (!project || typeof position !== 'number' || !Number.isInteger(position) ||
    position < 0 || position >= project.weeks.length * daysPerWeek ||
    typeof text !== 'string' || !text.trim() || text.length > 4000 || containsContact(text)) {
    return reply({ error: 'invalid_lesson' }, 400)
  }
  const { week, number, dayIndex } = dayAt(project, position)
  const point = teachingPoint(project.grade, number, dayIndex, week)
  if ((point.kind === 'note' || point.kind === 'reflect') && text.length > 1200) {
    return reply({ error: 'too_large' }, 413)
  }
  try {
    const { feedback, failure } = await requestWritingReview(
      user.id, point, text, week.reading ? week.model : undefined, req.signal,
    )
    if (failure === 'daily_limit') return reply({ error: 'daily_limit' }, 429)
    return feedback ? reply({ feedback }) : reply({ error: 'unavailable' }, 503)
  } catch {
    // Provider errors may contain submitted text. Do not log or forward them.
    return reply({ error: 'unavailable' }, 503)
  }
}
