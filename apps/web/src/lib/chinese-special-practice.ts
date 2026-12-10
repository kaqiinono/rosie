import 'server-only'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  buildSpecialBank, readSpecialCatalog, specialKinds, WRITING_AIDS, type ChineseBookSlug, type GradedCell,
  type SpecialAttempt, type SpecialKind, type SpecialQuestion, type PracticeOrder,
} from '@rosie/chinese/special-bank'
import { isValidParentPin, verifyParentPin } from './parent-pin'
import { isDistributedRateLimited, isLocallyRateLimited } from './rate-limit'

const TABLE = 'chinese_special_attempts'
const HISTORY = 'chinese_special_history'
const COLUMNS = 'id,book,question,cells,created_at'
const REVIEW_PAGE = 15
const BOOKS = new Set(['g1b', 'g2a', 'g2b'])
const catalogs = new Map<ChineseBookSlug, { until: number; promise: ReturnType<typeof readSpecialCatalog> }>()

export class SpecialError extends Error {
  constructor(message: string, readonly status = 400) { super(message) }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function parseBook(value: unknown): ChineseBookSlug {
  if (!BOOKS.has(String(value)) || typeof value !== 'string') throw new SpecialError('请选择有效的语文教材。')
  return value as ChineseBookSlug
}

export function parseId(value: unknown) {
  if (typeof value !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(value)) {
    throw new SpecialError('练习编号无效。')
  }
  return value
}

type Stored = Omit<SpecialAttempt, 'units' | 'kinds' | 'order' | 'question' | 'progress'> & {
  question: SpecialQuestion & { scopeUnits?: number[]; scopeKinds?: SpecialKind[]; scopeOrder?: PracticeOrder }
  revision?: number
}

function present(row: Stored): SpecialAttempt {
  const { scopeUnits, scopeKinds, scopeOrder, ...question } = row.question
  return { id: row.id, book: row.book, question, units: scopeUnits ?? [question.unit],
    kinds: scopeKinds ?? [question.kind], order: scopeOrder ?? 'lesson', cells: row.cells, created_at: row.created_at }
}

async function catalog(db: SupabaseClient, book: ChineseBookSlug) {
  const cached = catalogs.get(book)
  if (cached && cached.until > Date.now()) return cached.promise
  const entry = { promise: readSpecialCatalog(db, book), until: Date.now() + 60_000 }
  catalogs.set(book, entry)
  try { return await entry.promise } catch (error) {
    if (catalogs.get(book) === entry) catalogs.delete(book)
    throw error
  }
}

async function roundProgress(db: SupabaseClient, owner: string, book: ChineseBookSlug, candidates: SpecialQuestion[]) {
  const { data, error } = await db.rpc('chinese_special_completed_count', {
    p_user: owner, p_book: book, p_keys: candidates.map(question => question.key),
  })
  if (error || typeof data !== 'number') throw error ?? new Error('题数读取失败')
  return { completed: data, total: candidates.length }
}

async function practiceResult(db: SupabaseClient, owner: string, row: Stored, candidates?: SpecialQuestion[]) {
  const attempt = present(row)
  try {
    const book = parseBook(row.book)
    const bank = candidates ?? buildSpecialBank(book, row.question.scopeUnits ?? [row.question.unit],
      row.question.scopeKinds ?? [row.question.kind], await catalog(db, book))
    attempt.progress = await roundProgress(db, owner, book, bank)
  } catch {
    // A counter outage must not turn a saved answer into a submission failure.
    console.warn('[chinese-special] round progress unavailable')
  }
  return { attempt }
}

export async function startQuestion(db: SupabaseClient, owner: string, body: Record<string, unknown>) {
  const book = parseBook(body.book)
  const id = parseId(body.requestId)
  const order = body.order === undefined ? 'lesson' : body.order
  if (order !== 'lesson' && order !== 'kind') throw new SpecialError('请选择有效的练习顺序。')
  const requested = body.kinds === undefined ? [body.kind] : body.kinds
  if (!Array.isArray(requested) || !requested.length || requested.length > specialKinds.length) throw new SpecialError('请选择练习类型。')
  const kinds = specialKinds.filter(kind => requested.includes(kind))
  if (kinds.length !== requested.length) throw new SpecialError('练习类型无效或重复。')
  if (!Array.isArray(body.units) || !body.units.length || body.units.length > 8 ||
    !body.units.every(unit => Number.isInteger(unit) && unit >= 1 && unit <= 8)) throw new SpecialError('请选择练习单元。')
  const units = [...new Set<number>(body.units)].sort((a, b) => a - b)
  // A retry must recover the reserved question even after a curriculum edit.
  const existing = await db.from(TABLE).select(COLUMNS).eq('user_id', owner).eq('id', id).maybeSingle<Stored>()
  if (existing.error) throw existing.error
  if (existing.data) return practiceResult(db, owner, existing.data)
  const candidates = buildSpecialBank(book, units, kinds, await catalog(db, book), order)
  if (!candidates.length) return { attempt: null, empty: true }
  const { data, error } = await db.rpc('start_chinese_special_practice', {
    p_user: owner, p_id: id, p_book: book, p_restart: body.restart === true,
    p_candidates: candidates.map(question => ({ ...question, scopeUnits: units, scopeKinds: kinds, scopeOrder: order })),
  })
  if (error) throw error
  if (data) return practiceResult(db, owner, data as Stored, candidates)
  return { attempt: null, exhausted: true, progress: await roundProgress(db, owner, book, candidates) }
}

async function readStored(db: SupabaseClient, owner: string, id: string) {
  const { data, error } = await db.from(TABLE).select(`${COLUMNS},revision`).eq('user_id', owner).eq('id', id).maybeSingle<Stored>()
  if (error) throw error
  if (!data) throw new SpecialError('未找到这次语文练习。', 404)
  return data
}

export async function readAttempt(db: SupabaseClient, owner: string, id: string) {
  return practiceResult(db, owner, await readStored(db, owner, id))
}

export async function readShelf(db: SupabaseClient, owner: string, book: string) {
  const [history, pending] = await Promise.all([
    db.from(HISTORY).select(COLUMNS).eq('user_id', owner).eq('book', book)
      .order('created_at', { ascending: false }).limit(15).returns<Stored[]>(),
    db.from(TABLE).select('id', { count: 'exact', head: true }).eq('user_id', owner).eq('book', book).eq('pending', true),
  ])
  if (history.error || pending.error) throw history.error ?? pending.error
  return { recent: history.data.map(present), pendingCount: pending.count ?? 0 }
}

function coordinate(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 1000
}

function readWritingAids(value: unknown) {
  if (!Array.isArray(value) || value.length > WRITING_AIDS.length) throw new SpecialError('书写辅助记录无效。')
  const aids = WRITING_AIDS.filter(aid => value.includes(aid))
  if (aids.length !== value.length) throw new SpecialError('书写辅助记录无效。')
  return aids
}

function markCells(question: SpecialQuestion, input: unknown): GradedCell[] {
  const expected = Array.from(question.answer)
  if (!Array.isArray(input) || input.length !== expected.length) throw new SpecialError('答题格与题目不一致。')
  let points = 0
  return input.map((cell: unknown, index): GradedCell => {
    if (!isRecord(cell) || !Array.isArray(cell.strokes) || cell.strokes.length > 64) throw new SpecialError('笔迹格式无效。')
    const strokes = cell.strokes.map((stroke: unknown) => {
      if (!Array.isArray(stroke) || !stroke.length || stroke.length > 1536) throw new SpecialError('单笔记录无效。')
      points += stroke.length
      if (points > 32_000) throw new SpecialError('笔迹过长，请减少笔画后重试。')
      return stroke.map((point: unknown) => {
        if (!isRecord(point) || !coordinate(point.x) || !coordinate(point.y)) throw new SpecialError('笔迹坐标无效。')
        return { x: Math.round(point.x), y: Math.round(point.y) }
      })
    })
    const recognized = cell.recognized
    if (recognized !== null && (typeof recognized !== 'string' || !/^[\u3400-\u9fff]$/.test(recognized))) {
      throw new SpecialError('识别结果无效。')
    }
    const guided = question.kind === 'character' && cell.guided === true
    if (guided && (!Number.isSafeInteger(cell.mistakes) || Number(cell.mistakes) < 0 || recognized !== expected[index])) {
      throw new SpecialError('笔顺练习的完成记录无效。')
    }
    const writing = question.kind === 'character' && cell.writingAids !== undefined
      ? { writingAids: readWritingAids(cell.writingAids) } : {}
    if (!guided && !strokes.length) return { strokes, recognized: null, outcome: 'unanswered', ...writing }
    const outcome = recognized === null ? 'pending' : recognized === expected[index] ? 'correct' : 'incorrect'
    return { strokes, recognized, outcome, ...writing, ...(guided && { guided, mistakes: Number(cell.mistakes) }) }
  })
}

export async function submitQuestion(db: SupabaseClient, owner: string, id: string, input: unknown) {
  const current = await readStored(db, owner, id)
  if (current.cells !== null) return practiceResult(db, owner, current)
  const cells = markCells(current.question, input)
  const { data, error } = await db.from(TABLE).update({ cells, revision: 1 })
    .eq('user_id', owner).eq('id', id).is('cells', null).select(COLUMNS).maybeSingle<Stored>()
  if (error) throw error
  return data ? practiceResult(db, owner, data) : readAttempt(db, owner, id)
}

export async function requireParent(db: SupabaseClient, owner: string, pin: unknown) {
  if (!isValidParentPin(pin)) throw new SpecialError('请输入六位家长密码。', 403)
  const identity = `chinese-special-parent:${owner}`
  const policy = { maxRequests: 8, windowMs: 60_000 }
  const limited = isLocallyRateLimited(identity, policy) || await isDistributedRateLimited({
    identity, pathname: '/api/chinese/special/parent', policy,
  })
  if (limited === null) throw new SpecialError('家长验证暂不可用。', 503)
  if (limited) throw new SpecialError('操作频繁，请稍后再试。', 429)
  const { data, error } = await db.from('user_parent_pins').select('pin_hash,pin_salt').eq('user_id', owner).maybeSingle()
  if (error) throw error
  if (!await verifyParentPin(pin, data)) throw new SpecialError('家长密码不正确。', 403)
}

export async function readReviews(db: SupabaseClient, owner: string, book: string, offset: unknown = 0) {
  if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0) throw new SpecialError('页码无效。')
  const { data: pending, error } = await db.from(TABLE).select('id').eq('user_id', owner).eq('book', book)
    .eq('pending', true).order('created_at').order('id').range(offset, offset + REVIEW_PAGE)
  if (error) throw error
  if (!pending.length) return { attempts: [], hasMore: false }
  const rows = await db.from(HISTORY).select(COLUMNS).eq('user_id', owner).eq('book', book)
    .in('id', pending.slice(0, REVIEW_PAGE).map(row => row.id)).order('created_at').order('id').returns<Stored[]>()
  if (rows.error) throw rows.error
  return { attempts: rows.data.map(present), hasMore: pending.length > REVIEW_PAGE }
}

export async function gradeQuestion(db: SupabaseClient, owner: string, id: string, input: unknown) {
  const current = await readStored(db, owner, id)
  if (!current.cells || !Array.isArray(input) || !input.length || input.length > current.cells.length) {
    throw new SpecialError('请选择要批改的字格。')
  }
  const cells = [...current.cells]
  const seen = new Set<number>()
  let changed = false
  for (const item of input) {
    if (!isRecord(item) || typeof item.index !== 'number' || !Number.isInteger(item.index)
      || !cells[item.index] || seen.has(item.index) || typeof item.correct !== 'boolean') throw new SpecialError('批改记录无效。')
    seen.add(item.index)
    const cell = cells[item.index]
    const outcome = item.correct ? 'correct' : 'incorrect'
    if (cell.manual && cell.outcome === outcome) continue
    if (cell.outcome !== 'pending') throw new SpecialError('该字格已批改，请重新打开。', 409)
    cells[item.index] = { ...cell, manual: true, outcome }
    changed = true
  }
  if (!changed) return { attempt: present(current) }
  const revision = current.revision!
  const { data, error } = await db.from(TABLE).update({ cells, revision: revision + 1 })
    .eq('user_id', owner).eq('id', id).eq('revision', revision).select(COLUMNS).maybeSingle<Stored>()
  if (error) throw error
  if (!data) throw new SpecialError('这次练习已在其他页面更新，请重新打开。', 409)
  return { attempt: present(data) }
}
