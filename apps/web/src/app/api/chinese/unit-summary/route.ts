import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { isTextHeld, readUnitSummary, type ChineseBookSlug, type SummaryRow, type SummaryItem } from '@rosie/chinese/unit-summary'
import { createAdminSupabase, isAdminRequestUser, lookupUserFromRequest } from '@/lib/api-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function json(value: unknown, status = 200) {
  return NextResponse.json(value, { status, headers: { 'Cache-Control': 'private, no-store' } })
}

const maxBytes = 4 * 1024 * 1024
const validUnit = (unit: unknown): unit is number => typeof unit === 'number' && Number.isInteger(unit) && unit >= 1 && unit <= 8
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i

async function readInput(request: Request): Promise<Record<string, unknown> | NextResponse> {
  const tooLarge = () => json({ error: '一次提交的内容过多，请分批审核。' }, 413)
  const invalid = () => json({ error: '请核对审核请求。' }, 400)
  if (Number(request.headers.get('content-length')) > maxBytes) return tooLarge()
  if (!request.body) return invalid()
  const reader = request.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    while (true) {
      const chunk = await reader.read()
      if (chunk.done) break
      bytes += chunk.value.byteLength
      if (bytes > maxBytes) {
        await reader.cancel()
        return tooLarge()
      }
      text += decoder.decode(chunk.value, { stream: true })
    }
    const body = JSON.parse(text + decoder.decode())
    return body && typeof body === 'object' && !Array.isArray(body) ? body : invalid()
  } catch {
    return invalid()
  } finally {
    reader.releaseLock()
  }
}

type Review = {
  item_key: string
  content_hash: string
  decision: 'approved' | 'revise' | 'archived'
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

async function loadUnit(db: SupabaseClient, book: ChineseBookSlug, unit: number) {
  const summary = await readUnitSummary(db, book, unit)
  const { items, inventory } = summary
  const inventoryHash = digest(book, unit, {
    ...inventory, sources: [...inventory.sources, ...items.map(row => JSON.stringify([row.key, row.section, row.alsoIn, row.label]))],
  })
  const fingerprint = (row: SummaryItem) => row === inventory ? inventoryHash : digest(book, unit, row)
  return { ...summary, fingerprint }
}

async function saveReviews(db: SupabaseClient, book: ChineseBookSlug, reviewer: string, input: Record<string, unknown>) {
  const { decision, note, items } = input
  if (!Array.isArray(items) || !items.length || items.length > 20_000 ||
      (decision !== 'approved' && decision !== 'revise' && decision !== 'archived') ||
      typeof note !== 'string' || note.length > 500 || note.includes('\0')) {
    return json({ error: '请核对审核结果、条目和意见。' }, 400)
  }
  if (decision === 'revise' && (items.length !== 1 || !note.trim())) {
    return json({ error: '请逐项标记需修订的内容并写明原因。' }, 400)
  }
  const units = new Map<number, Map<string, string>>()
  const updates: { unit: number; item_key: string; content_hash: string; version: string | null }[] = []
  for (const item of items) {
    if (!item || typeof item !== 'object') return json({ error: '审核条目格式不正确。' }, 400)
    const { unit, key, hash, version } = item as Record<string, unknown>
    if (!validUnit(unit) || typeof key !== 'string' || !key || key.length > 300 ||
        typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash) ||
        (version !== null && (typeof version !== 'string' || !uuid.test(version)))) {
      return json({ error: '审核条目或版本不正确。' }, 400)
    }
    const selected = units.get(unit) ?? new Map<string, string>()
    if (selected.has(key)) return json({ error: '同一审核条目不可重复提交。' }, 400)
    selected.set(key, hash)
    units.set(unit, selected)
    updates.push({ unit, item_key: key, content_hash: hash, version })
  }

  // 每个单元只重建一次。只读留档不在可写清单内，审核资格和指纹都以服务端原始内容为准。
  const conflicts = await Promise.all([...units].map(async ([unit, selected]) => {
    const { items, inventory, dictationKeys, fingerprint } = await loadUnit(db, book, unit)
    const rows = new Map(items.map(row => [row.key, row]))
    rows.set(inventory.key, inventory)
    for (const [key, hash] of selected) {
      const row = rows.get(key)
      if (!row || hash !== fingerprint(row)) return '内容已更新，请刷新后重新核对。'
      if (decision === 'approved' && row.blocked) return '请先修正来源数据，再重新核对。'
      if (decision === 'archived' && !dictationKeys.has(key)) return '只能归档听写词。'
    }
  }))
  const conflict = conflicts.find(Boolean)
  if (conflict) return json({ error: conflict }, 409)

  // 事务中校验所有旧版本及原决定，避免部分写入或在批量通过时覆盖需修订、已归档项。
  const { data, error } = await db.rpc('save_chinese_unit_reviews', {
    p_book: book, p_reviewer: reviewer, p_decision: decision, p_note: note.trim(), p_items: updates,
  })
  if (error?.code === 'PT409') return json({ error: '审核状态有变化或包含不能批量通过的条目，请刷新后重新核对。' }, 409)
  if (error || !data) throw error ?? new Error('Missing review result')
  return json({ review: { version: data.version, reviewedAt: data.reviewed_at, decision, note: note.trim(), changed: false } })
}

async function handle(request: Request) {
  try {
    const { user, unreachable } = await lookupUserFromRequest(request)
    if (!user) return json({ error: unreachable ? '暂时无法验证登录状态。' : '请先登录。' }, unreachable ? 503 : 401)
    const params = new URL(request.url).searchParams
    const book = params.get('book')
    const unit = Number(params.get('unit'))
    if (book !== 'g1b' && book !== 'g2a' && book !== 'g2b') return json({ error: '请选择有效的教材。' }, 400)
    const canReview = isAdminRequestUser(user)
    const reviewMode = request.method === 'POST'
    if (reviewMode && !canReview) return json({ error: '仅管理员可以审核公共教材。' }, 403)
    const db = createAdminSupabase()
    if (reviewMode) {
      const input = await readInput(request)
      if (input instanceof NextResponse) return input
      if (input.action === 'save' && !params.has('unit')) return await saveReviews(db, book, user.id, input)
      if (input.action !== 'open') return json({ error: '请选择有效的审核操作。' }, 400)
    }
    if (!validUnit(unit)) return json({ error: '请选择有效的单元。' }, 400)

    const { items, inventory, checks, dictationKeys, archived, checklistWords, fingerprint } = await loadUnit(db, book, unit)
    if (reviewMode) items.unshift(inventory)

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
      // 听写归档只隐藏这一项，不按子串暂停含该词的原句、例词和其他词条。
      if (record?.decision === 'archived') continue
      if (r.blocked || (record && record.content_hash !== fingerprint(r))) held.push(r.key)
    }
    const visible = items.flatMap<SummaryRow>(row => {
      const hash = fingerprint(row)
      const record = saved.get(row.key)
      const review = record && present(record, hash)
      if (reviewMode) return [{ ...row, unit, hash, review, canArchive: dictationKeys.has(row.key) || undefined,
        check: row.blocked ? undefined : checks.get(row.key) }]
      if (row.blocked || review?.decision === 'revise' || review?.decision === 'archived' || review?.changed) return []
      const lessonKey = row.key.split(':')[1]
      if (isTextHeld(held, lessonKey, row.label)) return []
      const pending = row.candidate && !review
      if (pending && row.section === '清单补充字') return []
      // Never send a child's client the alternative text, private notes or unconfirmed readings.
      return [{
        unit, key: row.key, label: row.label, lesson: row.lesson, section: row.section, detail: row.detail,
        alsoIn: row.alsoIn, dictationOrder: row.dictationOrder,
        examples: row.examples?.filter(word => !isTextHeld(held, lessonKey, word)),
        pinyin: pending ? undefined : row.pinyin,
        sources: [], hash, review: undefined,
      }]
    })
    const heldCount = items.length - visible.length
    // 历史留档仅供管理员查阅，不进入当前内容指纹或可写条目。
    if (reviewMode) for (const row of archived) {
      const record = saved.get(row.key)
      visible.push({ ...row, unit, archived: true, hash: record?.content_hash ?? '',
        review: record && present(record, record.content_hash) })
    }
    return json({ items: visible, checklistWords, canReview, held: heldCount })
  } catch {
    return json({ error: '暂时无法读取或保存单元总结，请稍后重试。' }, 503)
  }
}

export const GET = handle
export const POST = handle
