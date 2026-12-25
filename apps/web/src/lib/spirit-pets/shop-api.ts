import { NextResponse } from 'next/server'
import { createAdminSupabase, isAdminRequestUser, lookupUserFromRequest } from '@/lib/api-auth'
import { isValidParentPin, verifyParentPin } from '@/lib/parent-pin'
import { foodCodes } from '@rosie/core/spirit-feeding'
import type { ShopCommand, ShopRules } from '@rosie/rewards'

const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i
const labels = ['star', 'moon', 'sun', 'cloud'] as const
const errors: Record<string, string> = {
  already_full: '已经吃饱啦，食物还在背包里。',
  already_owned: '灵宝阁里已经有这一件了。',
  locked_cosmetic: '完成对应的成长目标后才能购买。',
  invalid_cosmetic: '灵宝每款只能购买一件。',
  operation_conflict: '操作编号冲突，请刷新。',
  stale_quote: '余额、日期或价格有变化，请核对后重新确认。',
  insufficient_elements: '元素不足，请重新选择。',
  no_coins: 'ROSIE 币不足，请先兑换。',
  no_stock: '这份食物已经用完了。',
  exchange_closed: '这次选择的元素暂时不能兑换。',
  shop_closed: '暂时不能购买这件商品。',
  claim_closed: '免费苹果暂时不能领取。',
  claimed: '今天已经领过苹果啦。',
  require_parent: '请家长确认这笔操作。',
  week_limit: '超出本周购物额度，请减少数量。',
  not_refundable: '只能退回整单未使用的商品。',
  not_adopted: '请先领养一只伙伴。',
  invalid_amount: '请检查数量。',
  invalid_food: '没有找到这份食物。',
  invalid_rules: '请检查设置。',
  reason_required: '请填写原因。',
}

function reply(body: object, status = 200) {
  return NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } })
}
function integer(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

// Only copy business fields. Approval, owner, totals and recipients never come from the body.
function normalize(input: ShopCommand): ShopCommand | null {
  if (!input || typeof input !== 'object') return null
  if (input.kind === 'buy') {
    if (typeof input.sku !== 'string' || !/^[a-z_]{1,24}$/.test(input.sku)) return null
  } else if ('sku' in input && !foodCodes.includes(input.sku)) return null
  if ('quantity' in input && !integer(input.quantity, 1, 99)) return null
  const reason = 'reason' in input && typeof input.reason === 'string' ? input.reason.trim() : ''
  if (reason.length > 120) return null
  const { kind } = input
  switch (kind) {
    case 'exchange': {
      if (input.rateVersion !== 2) return null
      const { amounts, expected } = input
      if (amounts?.star % 5 !== 0 || !labels.every(key => integer(amounts?.[key], 0, 1000000) && integer(expected?.[key]))) return null
      const pick = ({ star, moon, sun, cloud }: typeof amounts) => ({ star, moon, sun, cloud })
      return { kind, amounts: pick(amounts), expected: pick(expected), rateVersion: 2 }
    }
    case 'claim': return { kind, sku: 'apple' }
    case 'buy': {
      const { sku, quantity, version, price } = input
      if (!integer(version, 1) || !integer(price, 1) || !integer(quantity, 1, 99)) return null
      return { kind, sku, quantity, version, price }
    }
    case 'eat':
      if (input.sku === 'feast' || input.sku === 'banquet') return { kind, sku: input.sku }
      return typeof input.pet === 'string' && input.pet.length <= 20 ? { kind, sku: input.sku, pet: input.pet } : null
    case 'refund':
      return typeof input.orderId === 'string' && uuid.test(input.orderId) && reason
        ? { kind, orderId: input.orderId, reason } : null
    case 'grant':
      return reason && integer(input.quantity, 1, 99) ? { kind, sku: input.sku, quantity: input.quantity, reason } : null
    case 'settings': {
      if (!reason || !input.rules) return null
      const rules = {} as ShopRules
      for (const key of [...labels, 'exchange', 'shopping', 'clothes', 'apple', 'holiday'] as const) {
        if (typeof input.rules[key] !== 'boolean') return null
        rules[key] = input.rules[key]
      }
      for (const key of ['weekLimit', 'threshold', 'goal'] as const) {
        const value = input.rules[key]
        if (value !== null && !integer(value, 1, 1000000)) return null
        rules[key] = value
      }
      return { kind, rules, reason }
    }
    default: return null
  }
}

export async function readShop(req: Request) {
  const { user, unreachable } = await lookupUserFromRequest(req)
  if (!user) return reply({ error: '请重新登录。' }, unreachable ? 503 : 401)
  const query = new URL(req.url).searchParams
  const lookup = query.get('lookup')
  const before = query.get('before')
  const filter = query.get('filter')
  if ((lookup !== null && !uuid.test(lookup)) || (before !== null && !integer(Number(before), 1))
      || (filter !== null && !['buy','eat','exchange','grant','settings','claim','refund'].includes(filter))) {
    return reply({ error: '请检查查询条件。' }, 400)
  }
  // Old clients cannot render the two new product codes.
  const rpc = query.get('catalog') === '3' ? 'rosie_shop_state_v3' : 'rosie_shop_state'
  const { data, error } = await createAdminSupabase().rpc(rpc, {
    p_owner: user.id, p_before: before ? Number(before) : null, p_filter: filter, p_lookup: lookup,
  })
  if (error || !data) return reply({ error: '钱包暂未同步，请重试。' }, 503)
  return reply({ ...data, admin: isAdminRequestUser(user) })
}

type Endpoint = 'shop' | 'exchange' | 'food' | 'parent'
const allowed: Record<Endpoint, string[]> = {
  shop: ['claim','buy'], exchange: ['exchange'], food: ['eat'], parent: ['grant','settings','refund','buy'],
}

export async function changeShop(req: Request, endpoint: Endpoint) {
  const { user, unreachable } = await lookupUserFromRequest(req)
  if (!user) return reply({ error: '请重新登录。' }, unreachable ? 503 : 401)
  const body = await req.json().catch(() => null)
  const command = normalize(body?.command)
  if (!command || !allowed[endpoint].includes(command.kind) || typeof body.operation !== 'string' ||
      !uuid.test(body.operation) || !integer(body.revision) || typeof body.day !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(body.day)) return reply({ error: '请检查商品、数量和操作内容。' }, 400)
  const db = createAdminSupabase()
  const approved = endpoint === 'parent'
  if (approved && !isAdminRequestUser(user)) {
    if (!isValidParentPin(body.pin)) return reply({ error: '请填写六位家长 PIN。' }, 403)
    const { data, error } = await db.from('user_parent_pins').select('pin_hash,pin_salt').eq('user_id', user.id).maybeSingle()
    if (error) return reply({ error: '无法确认家长权限。' }, 503)
    if (!await verifyParentPin(body.pin, data)) return reply({ error: '家长 PIN 不正确。' }, 403)
  }
  const { data, error } = await db.rpc('change_rosie_shop', {
    p_owner: user.id, p_operation: body.operation, p_parent: approved,
    p_action: { ...command, revision: body.revision, day: body.day },
  })
  if (error && Object.hasOwn(errors, error.message)) return reply({ error: errors[error.message] }, 409)
  if (error || !data) return reply({ error: '暂未收到回执，请核对明细。' }, 503)
  return reply(data)
}
