import { NextResponse } from 'next/server'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { dayOf } from '@/lib/time-tree/types'
import { newTree } from '@/lib/time-tree/engine'
import { rowChanges } from '@/lib/time-tree/rowChanges'

export async function POST(req: Request) {
  const { user, unreachable } = await lookupUserFromRequest(req)
  if (!user) return NextResponse.json({ error: '请重新登录。' }, { status: unreachable ? 503 : 401 })
  const data = await req.json().catch(() => null)
  if (!data || typeof data.round !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(data.round)
      || !['start','pause','resume','extend','cancel','finish'].includes(data.action)
      || !Number.isInteger(data.duration) || data.duration < 60000 || data.duration > 5700000) {
    return NextResponse.json({ error: '无效专注轮次。' }, { status: 400 })
  }
  const result = await createAdminSupabase().rpc('spirit_focus', {
    p_owner: user.id, p_round: data.round, p_action: data.action, p_duration: data.duration,
    p_initial: rowChanges(null, newTree(dayOf(new Date()))).state,
  })
  if (result.error && ['missing_round', 'paused_round'].includes(result.error.message)) {
    return NextResponse.json({ cancelled: true, earned: false })
  }
  if (result.error) return NextResponse.json({ error: '暂时无法确认番茄。' }, { status: 409 })
  return NextResponse.json(result.data, { headers: { 'Cache-Control': 'private, no-store' } })
}
