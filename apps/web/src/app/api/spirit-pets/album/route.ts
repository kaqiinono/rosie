import { NextResponse } from 'next/server'
import { ids } from '@rosie/spirit-pets/growth'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i

export async function POST(req: Request) {
  const { user, unreachable } = await lookupUserFromRequest(req)
  if (!user) return NextResponse.json({ error: '请重新登录。' }, { status: unreachable ? 503 : 401 })
  const input = await req.json().catch(() => null)
  const invalid = () => NextResponse.json({ error: '请重新选择照片。' }, { status: 400 })
  if (!input || typeof input !== 'object') return invalid()
  const { id, favorite, pet, kind, stars, date, before } = input
  let request
  if ('favorite' in input) {
    if (typeof id !== 'string' || !uuid.test(id) || typeof favorite !== 'boolean') return invalid()
    request = { id, favorite }
  } else {
    if ((pet && !ids.includes(pet)) || (kind && !['photo','badge','growth','teach'].includes(kind)) ||
        (date && (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date) || !Number.isFinite(Date.parse(date)))) ||
        (before && (typeof before !== 'string' || !uuid.test(before)))) return invalid()
    request = { ...(pet && { pet }), ...(kind && { kind }), ...(date && { date }),
      ...(stars === true && { stars }), ...(before && { before }) }
  }
  const { data,error } = await createAdminSupabase().rpc('spirit_memories', { p_owner: user.id, p_request: request })
  if (error) return NextResponse.json({ error: '暂时无法同步相册。' }, { status: 503 })
  return NextResponse.json(data, { headers: { 'Cache-Control': 'private, no-store' } })
}
