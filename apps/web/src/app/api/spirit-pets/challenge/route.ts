import { NextResponse } from 'next/server'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { isValidParentPin, verifyParentPin } from '@/lib/parent-pin'
import { catalogFor, challengeBank, readSettings } from '@/lib/spirit-pets/challenge-bank'
import { subjects, validRule } from '@/lib/spirit-pets/challenge-rules'
import type { Subject } from '@/lib/spirit-pets'

function reply(body: object, status = 200) {
  return NextResponse.json(body,{ status,headers:{ 'Cache-Control':'private, no-store' } })
}

export async function POST(req: Request) {
  const { user,unreachable } = await lookupUserFromRequest(req)
  if (!user) return reply({ error:'请重新登录。' },unreachable ? 503 : 401)
  const body = await req.json().catch(() => null)
  const invalid = () => reply({ error:'请检查挑战范围和题量。' },400)
  if (!body || typeof body !== 'object') return invalid()
  const db = createAdminSupabase()
  const owner = user.id
  try {
    if (body.verb === 'read') return reply(await readSettings(db,owner))
    if (body.verb === 'save') {
      const { pin,rules,revision } = body
      if (!rules || !subjects.every(s => validRule(s,rules[s])) || !subjects.some(s => rules[s].enabled) ||
        JSON.stringify(rules).length > 100000 || (revision !== null && typeof revision !== 'string')) return invalid()
      if (!isValidParentPin(pin)) return reply({ error:'请输入六位家长 PIN。' },403)
      const stored = await db.from('user_parent_pins').select('pin_hash,pin_salt').eq('user_id',owner).maybeSingle()
      if (stored.error) throw stored.error
      if (!await verifyParentPin(pin,stored.data)) return reply({ error:'家长 PIN 不正确。' },403)
      const row = { user_id:owner,rules,revision:crypto.randomUUID() }
      const table = db.from('spirit_challenge_settings')
      const write = revision === null ? table.insert(row) : table.update(row).eq('user_id',owner).eq('revision',revision)
      const { data,error } = await write.select('revision,rules').maybeSingle()
      if (error && error.code !== '23505') throw error
      if (!data) return reply({ error:'其他设备已修改设置，请关闭后重新打开。' },409)
      return reply(data)
    }
    const subject: Subject = body.subject
    if (!subjects.includes(subject)) return invalid()
    if (body.verb === 'catalog') return reply(await catalogFor(db,owner,subject))
    if (body.verb === 'estimate' && validRule(subject,body.rule)) {
      const { data,error } = await db.rpc('spirit_activity',{ p_owner:owner,p_request:{ verb:'pool' } })
      if (error) throw error
      const { stats } = await challengeBank(db,owner,subject,body.rule,data)
      return reply(stats)
    }
    return invalid()
  } catch {
    return reply({ error:'暂时无法同步挑战设置，请稍后重试。' },503)
  }
}
