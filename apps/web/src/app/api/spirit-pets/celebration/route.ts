import { NextResponse } from 'next/server'
import { companionDefaults } from '@rosie/core/companion'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { subjectNames } from '@/lib/spirit-pets'

export async function POST(req: Request) {
  const { user, unreachable } = await lookupUserFromRequest(req)
  if (!user) return NextResponse.json({ error:'请重新登录。' },{ status:unreachable ? 503 : 401 })
  const input = await req.json().catch(() => null)
  const invalid = () => NextResponse.json({ error:'请重新选择陪伴设置。' },{ status:400 })
  if (!input || typeof input !== 'object') return invalid()
  const { kind, prefs, day, plan, id } = input
  let command
  if (kind === 'settings') {
    if (!prefs || !['quiet','lively','off'].includes(prefs.mode)) return invalid()
    const keys = Object.keys(companionDefaults)
    if (keys.some(k => k !== 'mode' && typeof prefs[k] !== 'boolean')) return invalid()
    command = { kind, prefs:Object.fromEntries(keys.map(k => [k,prefs[k]])) }
  } else if (kind === 'claim') {
    if (typeof id !== 'string' || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) return invalid()
    command = { kind, id }
  } else if (kind === 'daily') {
    if (typeof day !== 'string' || !plan || typeof plan !== 'object' || !Object.keys(plan).length ||
        Object.entries(plan).some(([k,v]) => !Object.hasOwn(subjectNames,k) || (v !== 'practice' && v !== 'checked'))) return invalid()
    command = { kind, day, plan }
  } else return invalid()
  const { data,error } = await createAdminSupabase().rpc('spirit_celebration',{ p_owner:user.id,p_request:command })
  if (error || !data) return NextResponse.json({ error:'陪伴记录暂未同步。' },{ status:503 })
  return NextResponse.json(data,{ headers:{ 'Cache-Control':'private, no-store' } })
}
