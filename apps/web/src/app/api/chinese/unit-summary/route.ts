import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { isTextHeld, readUnitSummary, type SummaryRow, type SummaryItem } from '@rosie/chinese/unit-summary'
import { createAdminSupabase, isAdminRequestUser, lookupUserFromRequest } from '@/lib/api-auth'
import { requireParent, SpecialError } from '@/lib/chinese-special-practice'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function json(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

// Keep the PIN out of the browser after unlocking. A ticket only authorizes this account and unit.
function ticketFor(scope: string, expires: number) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!secret) throw new Error('Missing service credential')
  return expires + '.' + createHmac('sha256', secret)
    .update('chinese-unit-review/v1/' + scope + '/' + expires).digest('hex')
}

function validTicket(input: unknown, scope: string) {
  if (typeof input !== 'string' || !/^\d{13}\.[a-f0-9]{64}$/.test(input)) return false
  const expires = Number(input.split('.')[0])
  return expires > Date.now() && timingSafeEqual(Buffer.from(input), Buffer.from(ticketFor(scope, expires)))
}

type Review = {
  item_key: string
  content_hash: string
  decision: 'approved' | 'revise'
  note: string
  version: string
  reviewed_at: string
}
const columns = 'item_key,content_hash,decision,note,version,reviewed_at'

function present(review: Review, hash: string) {
  return {
    version: review.version, decision: review.decision, note: review.note,
    reviewedAt: review.reviewed_at, changed: review.content_hash !== hash,
  }
}

function digest(book: string, unit: number, row: SummaryItem) {
  return createHash('sha256').update(JSON.stringify([book, unit, row])).digest('hex')
}

async function handle(request: Request) {
  try {
    const { user, unreachable } = await lookupUserFromRequest(request)
    if (!user) return json({ error: unreachable ? '暂时无法验证登录状态。' : '请先登录。' }, unreachable ? 503 : 401)
    const params = new URL(request.url).searchParams
    const book = params.get('book')
    const unit = Number(params.get('unit'))
    if ((book !== 'g1b' && book !== 'g2a' && book !== 'g2b') || !Number.isInteger(unit) || unit < 1 || unit > 8) {
      return json({ error: '请选择有效的教材和单元。' }, 400)
    }
    const canReview = isAdminRequestUser(user)
    const db = createAdminSupabase()
    const reviewMode = request.method === 'POST'
    const scope = user.id + '/' + book + '/' + unit
    let ticket: string | undefined
    let save: Record<string, unknown> | undefined
    if (reviewMode) {
      if (!canReview) return json({ error: '仅管理员家长可以审核公共教材。' }, 403)
      if (Number(request.headers.get('content-length')) > 8192) return json({ error: '请缩短意见。' }, 413)
      const input = await request.json().catch(() => null)
      if (input?.action === 'open') {
        await requireParent(db, user.id, input.pin)
        ticket = ticketFor(scope, Date.now() + 30 * 60_000)
      } else if (input?.action === 'save' && validTicket(input.ticket, scope)) {
        save = input
      } else {
        return json({ error: '审核已锁定，请重新输入家长密码。' }, 403)
      }
    }

    // Rebuild from authoritative rows on save. Never accept a client-supplied item or reviewer.
    const { items, inventory, checklistWords } = await readUnitSummary(db, book, unit)
    const inventoryHash = digest(book, unit, {
      ...inventory, sources: [...inventory.sources, ...items.map(row => JSON.stringify([row.key, row.section, row.alsoIn, row.label]))],
    })
    const fingerprint = (row: SummaryItem) => row === inventory ? inventoryHash : digest(book, unit, row)
    if (reviewMode) items.unshift(inventory)
    if (save) {
      const row = items.find(r => r.key === save.key)
      const { decision, version, note } = save
      if (!row || save.hash !== fingerprint(row)) return json({ error: '内容已更新，请重新打开本单元。' }, 409)
      if ((decision !== 'approved' && decision !== 'revise') || typeof note !== 'string' || note.length > 500 ||
          (decision === 'revise' && !note.trim()) || (version !== null && (typeof version !== 'string' || !/^[a-f0-9-]{36}$/.test(version)))) {
        return json({ error: '请核对审核结果和意见。需修订时请写明原因。' }, 400)
      }
      if (decision === 'approved' && row.blocked) return json({ error: '请先修正来源数据，再重新核对。' }, 409)
      const values = {
        content_hash: fingerprint(row), decision, note: note.trim(), reviewer: user.id,
        reviewed_at: new Date().toISOString(), version: randomUUID(),
      }
      const table = db.from('chinese_unit_reviews')
      const mutation = version === null
        ? table.insert({ book, unit, item_key: row.key, ...values })
        : table.update(values).eq('book', book).eq('unit', unit).eq('item_key', row.key).eq('version', version)
      const saved = await mutation.select(columns).maybeSingle<Review>()
      if (saved.error && saved.error.code !== '23505') throw saved.error
      if (!saved.data) return json({ error: '另一位家长刚刚更新了此项，请重新打开后核对。' }, 409)
      return json({ review: present(saved.data, values.content_hash) })
    }

    const saved = new Map<string, Review>()
    for (let offset = 0; ; offset += 500) {
      const result = await db.from('chinese_unit_reviews').select(columns)
        .eq('book', book).eq('unit', unit).order('item_key').range(offset, offset + 499).returns<Review[]>()
      if (result.error) throw result.error
      for (const r of result.data) saved.set(r.item_key, r)
      if (result.data.length < 500) break
    }
    const held = [...saved.values()].filter(r => r.decision === 'revise').map(r => r.item_key)
    for (const r of items) {
      const record = saved.get(r.key)
      if (r.blocked || (record && record.content_hash !== fingerprint(r))) held.push(r.key)
    }
    const visible = items.flatMap<SummaryRow>(row => {
      const hash = fingerprint(row)
      const record = saved.get(row.key)
      const review = record && present(record, hash)
      if (reviewMode) return [{ ...row, hash, review }]
      if (row.blocked || review?.decision === 'revise' || review?.changed) return []
      const lessonKey = row.key.split(':')[1]
      if (isTextHeld(held, lessonKey, row.label)) return []
      const pending = row.candidate && !review
      if (pending && row.section === '清单补充字') return []
      // Never send a child's client the alternative text, private notes or unconfirmed readings.
      return [{
        key: row.key, label: row.label, lesson: row.lesson, section: row.section, detail: row.detail,
        alsoIn: row.alsoIn, dictationOrder: row.dictationOrder,
        examples: row.examples?.filter(word => !isTextHeld(held, lessonKey, word)),
        pinyin: pending ? undefined : row.pinyin,
        sources: [], hash, review: undefined,
      }]
    })
    return json({ items: visible, checklistWords, canReview, held: items.length - visible.length, ticket })
  } catch (error) {
    if (error instanceof SpecialError) return json({ error: error.message }, error.status)
    return json({ error: '暂时无法读取或保存单元总结，请稍后重试。' }, 503)
  }
}

export const GET = handle
export const POST = handle
