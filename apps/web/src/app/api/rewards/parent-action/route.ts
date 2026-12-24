import { NextResponse } from 'next/server'
import { createAdminSupabase, getUserFromRequest, isAdminRequestUser } from '@/lib/api-auth'
import { isValidParentPin, verifyParentPin } from '@/lib/parent-pin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type StarSource = 'calc' | 'english' | 'math' | 'chinese'

function shanghaiDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date())
}

export async function POST(req: Request) {
  const user = await getUserFromRequest(req)
  if (!user) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })

  let body: Record<string, unknown>
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }

  const admin = createAdminSupabase()
  if (!isAdminRequestUser(user)) {
    const pin = body.pin
    if (!isValidParentPin(pin)) {
      return NextResponse.json({ error: 'invalid_parent_pin' }, { status: 403 })
    }
    const { data, error } = await admin
      .from('user_parent_pins')
      .select('pin_hash,pin_salt')
      .eq('user_id', user.id)
      .maybeSingle()
    if (error) return NextResponse.json({ error: 'parent_pin_lookup_failed' }, { status: 500 })
    if (!(await verifyParentPin(pin, data))) {
      return NextResponse.json({ error: 'invalid_parent_pin' }, { status: 403 })
    }
  }

  const operation = body.operationId ?? crypto.randomUUID()
  if (typeof operation !== 'string' || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(operation)) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  if (body.action === 'add_stars') {
    const source = body.source
    const amount = body.amount
    if (!(['calc', 'english', 'math', 'chinese'] as unknown[]).includes(source) ||
        typeof amount !== 'number' || !Number.isInteger(amount) || amount < 1 || amount > 10_000) {
      return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    }
    const { error } = await admin.from('star_sessions').insert({
      user_id: user.id,
      date: shanghaiDate(),
      entry_kind: 'grant',
      ref_id: operation,
      source: source as StarSource,
      coins_earned: amount,
    })
    if (error?.code === '23505') {
      const { data } = await admin.from('star_sessions').select('coins_earned')
        .eq('user_id', user.id).eq('source', source as StarSource).eq('entry_kind', 'grant')
        .eq('ref_id', operation).maybeSingle()
      if (data?.coins_earned !== amount) return NextResponse.json({ error: 'conflict' }, { status: 409 })
    } else if (error) return NextResponse.json({ error: 'add_stars_failed' }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  if (body.action === 'grant_voucher') {
    const category = typeof body.category === 'string' ? body.category : ''
    if (!category || category.length > 100) {
      return NextResponse.json({ error: 'bad_request' }, { status: 400 })
    }
    const { data: template, error: templateError } = await admin
      .from('voucher_templates').select('category,archived').eq('category', category).maybeSingle()
    if (templateError || !template || template.archived) {
      return NextResponse.json({ error: 'voucher_unavailable' }, { status: 400 })
    }
    const fields = 'id,category,redeemed_at,used_at,coins_spent,free,price_yellow,price_red,price_blue,price_cloud'
    const { data, error } = await admin.from('calc_vouchers').insert({
      id: operation,
      user_id: user.id, category, coins_spent: 0,
      price_yellow: 0, price_red: 0, price_blue: 0, price_cloud: 0, free: true,
    }).select(fields).single()
    if (error?.code === '23505') {
      const { data: existing } = await admin.from('calc_vouchers').select(fields)
        .eq('user_id', user.id).eq('id', operation).eq('category', category).eq('free', true).maybeSingle()
      if (!existing) return NextResponse.json({ error: 'conflict' }, { status: 409 })
      return NextResponse.json({ ok: true, voucher: existing })
    }
    if (error || !data) return NextResponse.json({ error: 'grant_voucher_failed' }, { status: 500 })
    return NextResponse.json({ ok: true, voucher: data })
  }

  return NextResponse.json({ error: 'bad_request' }, { status: 400 })
}
