import { NextResponse } from 'next/server'
import { createAdminSupabase, lookupUserFromRequest } from '@/lib/api-auth'
import { signatureToDisplay } from '@rosie/calc/utils/spirit-questions'
import type { SpiritAction, SpiritPetId, SpiritState } from '@/lib/spirit-pets'

export const dynamic = 'force-dynamic'

const allowed = new Set<SpiritPetId>(['baize', 'suanni', 'unicorn', 'xuanwu', 'qinglong', 'jiuweihu', 'pixiu'])
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i
const messages: Record<string, string> = {
  locked_guardian: '满级后就能守护生命树。',
  invalid_outfit: '请确认已拥有这件装扮，且适合这只伙伴。',
  locked_pet: '还需要完成一次对应学科的练习。',
  not_adopted: '请先领养这只灵宠。',
  invalid_name: '昵称最多 12 个字，不能包含换行。',
  locked_shape: '还没有解锁这个形态。',
  insufficient_elements: '背包里的元素不足，请重新选择。',
  stale_pet: '灵宠已经长大了，请按最新经验重新选择。',
  invalid_food: '请按整组选择这只灵宠喜欢的元素。',
  invalid_experience: '投喂量超出剩余经验，请重新选择。',
  operation_conflict: '本次操作已变化，请刷新后重试。',
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

function count(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max
}

// Only persist known fields. The caller cannot set the account, XP gain or unlock status.
function parseAction(input: unknown): SpiritAction | null {
  if (!input || typeof input !== 'object') return null
  const { kind, pet, nick, stage, amounts, expectedXp } = input as Record<string, unknown>
  if (!allowed.has(pet as SpiritPetId)) return null
  const id = pet as SpiritPetId
  switch (kind) {
    case 'guardian':
      return 'active' in input && typeof input.active === 'boolean' ? { kind, pet: id, active: input.active } : null
    case 'dress': {
      const { outfit } = input as Record<string, unknown>
      if (!outfit || typeof outfit !== 'object' || Array.isArray(outfit) ||
          Object.entries(outfit).some(([key, sku]) => !['head','neck','back','effect'].includes(key) ||
            typeof sku !== 'string' || !/^[a-z_]{1,24}$/.test(sku))) return null
      return { kind, pet: id, outfit }
    }
    case 'photo': {
      const { group, title, note, pose } = input as Record<string, unknown>
      if (typeof group !== 'boolean' || typeof title !== 'string' || title.length > 32 ||
          typeof note !== 'string' || note.length > 160 || (pose !== 'line' && pose !== 'arc')) return null
      return { kind, pet: id, title: title.trim(), note: note.trim(), group, pose }
    }
    case 'adopt':
    case 'companion':
      return { kind, pet: id }
    case 'rename':
      if (typeof nick !== 'string' || [...nick.trim()].length > 12 || /[\r\n\0]/.test(nick)) return null
      return { kind, pet: id, nick: nick.trim() }
    case 'shape':
      if (stage !== null && (!count(stage, 8) || stage === 0)) return null
      return { kind, pet: id, stage }
    case 'tomato': {
      const amount = (input as Record<string, unknown>).count
      if (id !== 'jiuweihu' || !count(amount, 140) || !amount || !count(expectedXp, 699)) return null
      return { kind, pet: id, count: amount, expectedXp }
    }
    case 'feed': {
      if (id === 'jiuweihu' || id === 'pixiu') return null
      if (!count(expectedXp, 699) || !amounts || typeof amounts !== 'object') return null
      const { star, moon, sun, cloud } = amounts as Record<string, unknown>
      if (!count(star, 3500) || !count(moon, 700) || !count(sun, 140) || !count(cloud, 700)) return null
      return { kind, pet: id, expectedXp, amounts: { star, moon, sun, cloud } }
    }
    default:
      return null
  }
}

async function handle(req: Request) {
  try {
    const { user, unreachable } = await lookupUserFromRequest(req)
    if (unreachable) return reply({ error: '暂时无法确认登录状态，请稍后重试。' }, 503)
    if (!user) return reply({ error: '请重新登录。' }, 401)
    const db = createAdminSupabase()
    const params = { p_owner: user.id }
    let result
    if (req.method === 'POST') {
      const body = await req.json().catch(() => null)
      const action = parseAction(body?.action)
      if (!action || typeof body?.operationId !== 'string' || !uuid.test(body.operationId)) {
        return reply({ error: '请检查灵宠和操作内容。' }, 400)
      }
      result = await db.rpc('change_spirit_pet', {
        ...params, p_operation: body.operationId, p_action: action,
      })
    } else {
      result = await db.rpc('spirit_pet_state', params)
    }
    const { data, error } = result
    if (error || !data) {
      const message = error && Object.hasOwn(messages, error.message) && messages[error.message]
      if (message) return reply({ error: message }, 409)
      return reply({ error: '暂时无法确认灵宠记录，请刷新后重试。' }, 503)
    }
    const state: SpiritState = data
    for (const item of state.mistakes) {
      if (!item.title && item.subject === 'calc') item.title = signatureToDisplay(item.key)
    }
    return reply({ state })
  } catch {
    return reply({ error: '暂时无法连接灵宠服务，请稍后重试。' }, 503)
  }
}

export { handle as GET, handle as POST }
