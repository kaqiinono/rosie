import 'server-only'
import { createHash } from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { dailyWordScope } from '@rosie/chinese/daily-word-scope'
import {
  parseWritingDraft, type WritingDraft,
  currentWritingScope, isOptionalWriting, practiceOutcome, resolveCharacterChoice, decideInk, parseReading, type InkEvidence,
  workbookKey, retryKey, selectWorkbookQuestions,
  writingResult, buildWordReview, buildSpecialBank, readSpecialCatalog, sharedReviewIds, specialProgress, specialQuestionHeld, specialKindsForBook, specialWordKind,
  hasRecitationTarget, specialLessonOptions, specialPracticeHref, WRITING_AIDS, type ChineseBookSlug, type GradedCell, type RecitationTarget,
  type SpecialAttempt, type SpecialKind, type SpecialQuestion, type PracticeOrder, type SpecialStartResult,
  type SpecialNextPreview, type SpecialSubmitResult,
} from '@rosie/chinese/special-bank'
import { runHandwritingModel, visionTask } from './handwriting-vision'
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

type StoredScope = {
  scopeWorkbook?: SpecialAttempt['workbook']
  scopeUnits?: number[]
  scopeLessonKeys?: string[]
  scopeRecitation?: RecitationTarget
  scopeKinds?: SpecialKind[]
  scopeOrder?: PracticeOrder
  scopeSkipPracticed?: boolean
  scopeGroup?: string
  scopePass?: string
  favorite?: boolean
  reviewInk?: string
}

type Stored = Pick<SpecialAttempt, 'id' | 'book' | 'cells' | 'created_at'> & {
  question: SpecialQuestion & StoredScope
  writing_draft?: WritingDraft | null
  revision?: number
  in_round?: boolean
}

type AdvanceResult = {
  prior_cells: GradedCell[] | null
  next_row: Stored | null
  completed_indexes: number[]
  retry: boolean
}

function snapshotScope(book: string, units: number[], kinds: SpecialKind[], order: PracticeOrder,
  lessonKeys: string[] | undefined, skipPracticed = true, recitation?: RecitationTarget, pass?: string, workbook?: SpecialAttempt['workbook']): StoredScope {
  const scope: StoredScope = { scopeWorkbook: workbook, scopeUnits: units, scopeKinds: kinds, scopeOrder: order,
    scopeLessonKeys: lessonKeys, scopeSkipPracticed: skipPracticed, scopeRecitation: recitation }
  if (!skipPracticed) {
    // Keep existing plans' group hashes unchanged, including the absent lesson list.
    const group: unknown[] = [book, units, lessonKeys, kinds, order]
    if (recitation) group.push(recitation)
    if (workbook) group.push('workbook', workbook.only)
    scope.scopeGroup = createHash('sha256').update(JSON.stringify(group)).digest('hex')
    scope.scopePass = pass
  }
  return scope
}

function storedKinds(book: string, question: Stored['question']) {
  const kinds = question.scopeKinds ?? [question.kind]
  // Before the split, a saved 二上 word attempt covered both word lists.
  if (book === 'g2a' && question.scopeSkipPracticed === undefined && kinds.includes('word')) {
    return specialKindsForBook(book).filter(kind => kind === 'extension' || kinds.includes(kind))
  }
  return kinds
}

function present(row: Stored): SpecialAttempt & Required<Pick<SpecialAttempt, 'units' | 'kinds' | 'order' | 'skipPracticed'>> {
  const { scopeWorkbook, scopeUnits, scopeLessonKeys, scopeRecitation, scopeKinds: _kinds, scopeOrder, scopeSkipPracticed,
    scopeGroup: _group, scopePass: _pass, ...question } = row.question
  if (scopeSkipPracticed === undefined && question.kind === 'word') {
    question.kind = specialWordKind(row.book, question.answer)
  }
  return { id: row.id, book: row.book, workbook: scopeWorkbook, question: resolveCharacterChoice(row.cells === null ? currentWritingScope(question) : question, row.id), units: scopeUnits ?? [question.unit],
    lessonKeys: scopeLessonKeys, recitation: scopeRecitation, kinds: storedKinds(row.book, row.question), order: scopeOrder ?? 'lesson',
    skipPracticed: scopeSkipPracticed !== false,
    ...(row.cells === null && row.writing_draft && { draft: row.writing_draft }),
    cells: row.cells, created_at: row.created_at }
}

async function cachedCatalog(db: SupabaseClient, book: ChineseBookSlug) {
  const cached = catalogs.get(book)
  if (cached && cached.until > Date.now()) return cached.promise
  const entry = { promise: readSpecialCatalog(db, book), until: Date.now() + 60_000 }
  catalogs.set(book, entry)
  try { return await entry.promise } catch (error) {
    if (catalogs.get(book) === entry) catalogs.delete(book)
    throw error
  }
}

async function reviewHolds(db: SupabaseClient, book: ChineseBookSlug) {
  const { data, error } = await db.rpc('chinese_review_holds')
  const holds: unknown = isRecord(data) ? data[book] ?? [] : null
  if (error || !Array.isArray(holds) || holds.some(key => typeof key !== 'string')) {
    throw new SpecialError('暂时无法读取审核状态，请稍后重试。', 503)
  }
  return holds as string[]
}

async function catalog(db: SupabaseClient, book: ChineseBookSlug) {
  const [shared, holds] = await Promise.all([cachedCatalog(db, book), reviewHolds(db, book)])
  return { ...shared, holds }
}

const noReviewIds: ReadonlySet<string> = new Set()

// 只读取本账号的自测完成标记。独立重练轮仍只按这一轮正式提交的题计数。
async function practicedReviews(db: SupabaseClient, owner: string, book: string, skip = true): Promise<ReadonlySet<string>> {
  if (book !== 'g2a' || !skip) return noReviewIds
  const { data, error } = await db.from('chinese_final_review').select('practiced,results')
    .eq('user_id', owner).eq('book', book).maybeSingle()
  if (error) throw error
  const ids = new Set<string>()
  if (isRecord(data?.practiced)) {
    for (const [id, done] of Object.entries(data.practiced)) if (done === true) ids.add(id.replace(/^ex-/, ''))
  }
  if (isRecord(data?.results)) {
    for (const id of Object.keys(data.results)) ids.add(id.replace(/^ex-/, ''))
  }
  return ids
}

function reviewed(question: SpecialQuestion & StoredScope, ids: ReadonlySet<string>) {
  return ids.size > 0 && question.scopeSkipPracticed !== false && sharedReviewIds(question).some(id => ids.has(id))
}

// 只把尚需正式练习的题交给预留 RPC。回传的相对位置还原到原题库，避免重复计数和预取错位。
function practiceBank(bank: SpecialQuestion[], ids: ReadonlySet<string>) {
  const shared: number[] = []
  const positions: number[] = []
  const candidates = ids.size ? bank.filter((question, index) => {
    if (reviewed(question, ids)) { shared.push(index); return false }
    positions.push(index)
    return true
  }) : bank
  return {
    candidates,
    fullIndexes: (done: number[]) => shared.length ? [...shared, ...done.map(index => positions[index])] : done,
  }
}

async function planProgress(db: SupabaseClient, owner: string, book: ChineseBookSlug, bank: SpecialQuestion[], ids: ReadonlySet<string>) {
  const { candidates } = practiceBank(bank, ids)
  if (!candidates.length) return { completed: bank.length, total: bank.length }
  const { data, error } = await db.rpc('chinese_special_completed_count', {
    p_user: owner, p_book: book, p_keys: candidates.map(question => question.key),
  })
  if (error || typeof data !== 'number') throw error ?? new Error('题数读取失败')
  return { completed: bank.length - candidates.length + data, total: bank.length }
}

async function completedIndexes(db: SupabaseClient, owner: string, book: string, bank: SpecialQuestion[], pass?: string,
  ids = noReviewIds) {
  const { candidates, fullIndexes } = practiceBank(bank, ids)
  if (!candidates.length) return fullIndexes([])
  const { data, error } = await db.rpc('chinese_special_scope_indexes', {
    p_user: owner, p_book: book, p_keys: candidates.map(question => question.key), p_pass: pass ?? null,
  })
  if (error || !Array.isArray(data)) throw error ?? new Error('题数读取失败')
  return fullIndexes(data as number[])
}

// Titles, choice pools and scoring always come from the current catalog.
function workbookOrder(bank: SpecialQuestion[], workbook?: SpecialAttempt['workbook']) {
  if (!workbook) return bank
  const rows = workbook.only?.length ? selectWorkbookQuestions(bank, workbook.only) : bank
  const at = rows.findIndex(q => q.key === workbook.start)
  return at > 0 ? [...rows.slice(at), ...rows.slice(0, at)] : rows
}

function parseWorkbook(input: unknown, book: string, kinds: SpecialKind[], skip: boolean) {
  if (input === undefined) return
  const valid = (key: unknown): key is string => typeof key === 'string' && key.startsWith('g2a:') && key.length <= 512
  if (book !== 'g2a' || kinds.length !== 1 || !isRecord(input) ||
      (input.start !== undefined && !valid(input.start)) ||
      (input.only !== undefined && (skip || !Array.isArray(input.only) ||
        input.only.length > 500 || !input.only.every(valid) || JSON.stringify(input.only).length > 20000))) throw new SpecialError('专项题卡范围无效。')
  return { start: input.start as string | undefined, only: input.only as string[] | undefined }
}

async function buildStoredBank(db: SupabaseClient, book: ChineseBookSlug, question: Stored['question'], holds: readonly string[]) {
  return workbookOrder(buildSpecialBank(book, question.scopeUnits ?? [question.unit], storedKinds(book, question),
    { ...await cachedCatalog(db, book), holds }, question.scopeOrder, question.scopeLessonKeys, question.scopeRecitation), question.scopeWorkbook)
}

function parseRecitation(body: Record<string, unknown>, kinds: SpecialKind[], units: number[]): RecitationTarget | undefined {
  const target = body.recitation
  if (target === undefined) return undefined
  if (isRecord(target) && Object.keys(target).length === 1 && units.length === 1 && kinds.length === 1 &&
      body.lessonKeys === undefined && body.order !== 'kind' && body.skipPracticed === false) {
    if (kinds[0] === 'poem' && typeof target.poemId === 'string') return { poemId: target.poemId }
    if (kinds[0] === 'accumulation' && typeof target.accumulationId === 'string') return { accumulationId: target.accumulationId }
  }
  throw new SpecialError('请选择一首古诗或一条积累。')
}

function requireMatchingRecitation(scope: StoredScope, saved: Stored) {
  if ((scope.scopeRecitation || saved.question.scopeRecitation) && scope.scopeGroup !== saved.question.scopeGroup) {
    throw new SpecialError('练习范围已改变，请重新开始。', 409)
  }
}

function parseLessonKeys(book: ChineseBookSlug, units: number[], input: unknown): string[] | undefined {
  if (input === undefined) return undefined
  if (!Array.isArray(input) || !input.length || input.length > 64) throw new SpecialError('请选择有效的练习课次。')
  const keys = new Set(input)
  const lessons = specialLessonOptions(book, units).map(lesson => lesson.value).filter(key => keys.has(key))
  if (lessons.length !== input.length) throw new SpecialError('课次无效、重复或不在所选单元。')
  return lessons
}

// Keep historic answers in round totals without inferring a submission date from a reservation.
async function lastPlanSubmission(db: SupabaseClient, owner: string, book: ChineseBookSlug,
  bank: SpecialQuestion[], pass?: string) {
  const { data, error } = await db.rpc('chinese_special_latest_submission', {
    p_user: owner, p_book: book, p_keys: bank.map(question => question.key), p_pass: pass ?? null,
  })
  if (error) throw error
  return typeof data === 'string' ? data : null
}

async function specialPlanRows(db: SupabaseClient, owner: string, activeOnly: boolean) {
  const query = db.from('chinese_special_plans')
    .select('id, book_slug, units, lesson_keys, kinds, practice_order, skip_practiced, is_active')
    .eq('user_id', owner)
    .is('archived_at', null)
  const { data, error } = await (activeOnly ? query.eq('is_active', true) : query)
  if (error) throw error
  const reviewIds = data?.some(plan => plan.book_slug === 'g2a' && plan.skip_practiced !== false)
    ? await practicedReviews(db, owner, 'g2a') : noReviewIds

  return Promise.all((data ?? []).map(async plan => {
    const book = parseBook(plan.book_slug)
    const bank = buildSpecialBank(book, plan.units, plan.kinds, await catalog(db, book), plan.practice_order, plan.lesson_keys ?? undefined)
    let currentPass: string | undefined
    let progress: { completed: number; total: number }
    if (plan.skip_practiced === false) {
      const scope = snapshotScope(book, plan.units, plan.kinds, plan.practice_order, plan.lesson_keys ?? undefined, false)
      const { data: pass, error } = await db.rpc('chinese_special_latest_pass', {
        p_user: owner, p_book: book, p_group: scope.scopeGroup,
      })
      if (error) throw error
      const completed = pass ? (await completedIndexes(db, owner, book, bank, pass)).length : 0
      currentPass = pass ?? undefined
      progress = { completed, total: bank.length }
    } else {
      progress = await planProgress(db, owner, book, bank, book === 'g2a' ? reviewIds : noReviewIds)
    }
    const lastSubmittedAt = plan.is_active && progress.completed > 0
      ? await lastPlanSubmission(db, owner, book, bank, currentPass) : null
    return { plan, book, progress: { ...progress, lastSubmittedAt } }
  }))
}

export async function readSpecialPlanProgress(db: SupabaseClient, owner: string) {
  const rows = await specialPlanRows(db, owner, false)
  return Object.fromEntries(rows.map(({ plan, progress }) => [plan.id, progress] as const))
}

export async function readActiveSpecialPlanProgress(db: SupabaseClient, owner: string) {
  const [active] = await specialPlanRows(db, owner, true)
  if (!active) return
  const { plan, book, progress } = active
  const specialHref = specialPracticeHref({
    book, units: plan.units, kinds: plan.kinds, order: plan.practice_order,
    lessonKeys: plan.lesson_keys ?? undefined, skipPracticed: plan.skip_practiced,
  }, { start: true })
  return { id: plan.id as string, book, specialHref, ...progress }
}

async function practiceResult(db: SupabaseClient, owner: string, row: Stored, reviewIds?: ReadonlySet<string>) {
  const attempt = present(row)
  const book = parseBook(row.book)
  let currentHolds: string[] | undefined
  if (row.cells === null) {
    reviewIds ??= await practicedReviews(db, owner, book, attempt.skipPracticed)
    if (reviewed(row.question, reviewIds)) {
      throw new SpecialError('这道题已在自测中练过，请从专项继续。关闭“跳过已练”可以重练。', 409)
    }
    currentHolds = await reviewHolds(db, book)
    if (specialQuestionHeld(row.question, currentHolds)) {
      throw new SpecialError('这道题正在核对，请重新进入练习。', 409)
    }
  }
  try {
    const holds = currentHolds ?? await reviewHolds(db, book)
    const bank = await buildStoredBank(db, book, row.question, holds)
    reviewIds ??= await practicedReviews(db, owner, book, attempt.skipPracticed)
    const done = await completedIndexes(db, owner, book, bank, row.question.scopePass, reviewIds)
    attempt.progress = specialProgress(bank, done)
    prepareChoices(owner, attempt, row, bank, done, holds)
  } catch {
    // A counter outage must not turn a saved answer into a submission failure.
    console.warn('[chinese-special] round progress unavailable')
  }
  return { attempt }
}

// Scope identity follows the plan link. A pass is checked separately so a new
// round can never restore the bookmark from the preceding round.
function checkpointScope(scope: StoredScope) {
  const fields: unknown[] = [scope.scopeUnits, scope.scopeLessonKeys, scope.scopeKinds, scope.scopeOrder ?? 'lesson',
    scope.scopeSkipPracticed !== false, scope.scopeRecitation]
  if (scope.scopeWorkbook) fields.push('workbook', scope.scopeWorkbook.only)
  return createHash('sha256').update(JSON.stringify(fields)).digest('hex')
}

async function resumeCheckpoint(db: SupabaseClient, owner: string, book: ChineseBookSlug,
  scope: StoredScope, bank: SpecialQuestion[], holds: string[], reviewIds: ReadonlySet<string>): Promise<SpecialAttempt | undefined> {
  const query = db.from(TABLE).select(`${COLUMNS},writing_draft`)
    .eq('user_id', owner).eq('book', book).is('cells', null)
    .eq('writing_draft->>scopeKey', checkpointScope(scope))
  if (!scope.scopeGroup) query.eq('in_round', true)
  const { data: row, error } = await query.order('writing_draft->>savedAt', { ascending: false })
    .limit(1).maybeSingle<Stored>()
  if (error) throw error
  if (!row || row.cells !== null || !row.writing_draft || checkpointScope(row.question) !== checkpointScope(scope)) return
  const index = bank.findIndex(q => q.key === row.question.key)
  if (index < 0 || specialQuestionHeld(row.question, holds)) return
  if (scope.scopeGroup) {
    const latest = await db.rpc('chinese_special_latest_pass', {
      p_user: owner, p_book: book, p_group: scope.scopeGroup,
    })
    if (latest.error) throw latest.error
    if (!latest.data || latest.data !== row.question.scopePass) return
  }
  const done = await completedIndexes(db, owner, book, bank, row.question.scopePass, reviewIds)
  if (done.includes(index)) return
  const attempt = { ...present(row), progress: specialProgress(bank, done) }
  prepareChoices(owner, attempt, row, bank, done, holds)
  return attempt
}

export async function startQuestion(db: SupabaseClient, owner: string, body: Record<string, unknown>): Promise<SpecialStartResult> {
  const book = parseBook(body.book)
  const id = parseId(body.requestId)
  const order = body.order === undefined ? 'lesson' : body.order
  if (order !== 'lesson' && order !== 'kind') throw new SpecialError('请选择有效的练习顺序。')
  if (body.skipPracticed !== undefined && typeof body.skipPracticed !== 'boolean') throw new SpecialError('跳过已练设置无效。')
  const skipPracticed = body.skipPracticed !== false && !(body.workbook && body.restart === true)
  const available = specialKindsForBook(book)
  const requested = body.kinds === undefined ? [body.kind] : body.kinds
  if (!Array.isArray(requested) || !requested.length || requested.length > available.length) throw new SpecialError('请选择练习类型。')
  const kinds = available.filter(kind => requested.includes(kind))
  if (kinds.length !== requested.length) throw new SpecialError('练习类型无效或重复。')
  if (!Array.isArray(body.units) || !body.units.length || body.units.length > 8 ||
    !body.units.every(unit => Number.isInteger(unit) && unit >= 1 && unit <= 8)) throw new SpecialError('请选择练习单元。')
  const units = [...new Set<number>(body.units)].sort((a, b) => a - b)
  const recitation = parseRecitation(body, kinds, units)
  // A retry must recover the reserved question even after a curriculum edit.
  const existing = await db.from(TABLE).select(`${COLUMNS},writing_draft`).eq('user_id', owner).eq('id', id).maybeSingle<Stored>()
  if (existing.error) throw existing.error
  if (existing.data && existing.data.book !== book) throw new SpecialError('练习教材不一致。')
  const lessonKeys = existing.data ? existing.data.question.scopeLessonKeys : parseLessonKeys(book, units, body.lessonKeys)
  const workbook = parseWorkbook(body.workbook, book, kinds, skipPracticed)
  if (workbook && (recitation || order !== 'lesson')) {
    throw new SpecialError('专项练习册按课次出题。')
  }
  let scope = snapshotScope(book, units, kinds, order, lessonKeys, skipPracticed, recitation, undefined, workbook)
  if (existing.data) {
    requireMatchingRecitation(scope, existing.data)
    const saved = existing.data
    const ids = await practicedReviews(db, owner, book, saved.question.scopeSkipPracticed)
    if (!saved.cells && reviewed(saved.question, ids)) {
      // 上次预留后已从自测完成。保留原草稿，同一批重试仍复用同一替代编号。
      return startQuestion(db, owner, { ...present(saved), requestId: continuationId(owner, id + '/review'), resumePending: true })
    }
    return practiceResult(db, owner, saved, ids)
  }
  if (recitation && !hasRecitationTarget(book, units[0], recitation)) {
    throw new SpecialError('古诗或积累不在所选教材和单元中。')
  }
  if (!skipPracticed && body.restart !== true && body.afterId !== undefined) {
    const previous = await readStored(db, owner, parseId(body.afterId))
    if (previous.book !== book || !previous.cells || !previous.question.scopePass ||
        previous.question.scopeGroup !== scope.scopeGroup) throw new SpecialError('练习范围已改变，请重新开始。')
    scope.scopePass = previous.question.scopePass
  }
  const [source, reviewIds] = await Promise.all([catalog(db, book), practicedReviews(db, owner, book, skipPracticed)])
  const candidates = workbookOrder(buildSpecialBank(book, units, kinds, source, order, lessonKeys, recitation), workbook)
  if (workbook?.start && !body.afterId && !candidates.some(q => q.key === workbook.start)) {
    throw new SpecialError('题目已调整，请重新打开题卡。')
  }
  if (!candidates.length) return { attempt: null, empty: true, progress: specialProgress(candidates, []) }
  if (!workbook && (body.resumePending === true || recitation) && body.restart !== true && body.afterId === undefined) {
    const attempt = await resumeCheckpoint(db, owner, book, scope, candidates, source.holds, reviewIds)
    if (attempt) return { attempt }
  }
  // 重开包含跨入口已练题的范围时使用独立重练轮，保留两边的原成绩。
  if (body.restart === true && candidates.some(question => reviewed(question, reviewIds))) {
    scope = snapshotScope(book, units, kinds, order, lessonKeys, false, recitation, undefined, workbook)
  }
  const pool = practiceBank(candidates, scope.scopeSkipPracticed === false ? noReviewIds : reviewIds)
  if (!pool.candidates.length) return { attempt: null, exhausted: true, progress: specialProgress(candidates, pool.fullIndexes([])) }
  const { data, error } = await db.rpc('advance_chinese_special_practice', {
    p_user: owner, p_id: id, p_book: book, p_scope: scope, p_keys: pool.candidates.map(q => q.key),
    p_candidates: pool.candidates, p_restart: body.restart === true, p_resume: body.resumePending === true,
    p_submit_id: null, p_cells: null,
  })
  if (error || !data || data.retry) throw error ?? new Error('未收到练习题目')
  const { next_row: saved, completed_indexes } = data as AdvanceResult
  const done = pool.fullIndexes(completed_indexes)
  const progress = specialProgress(candidates, done)
  if (!saved) return { attempt: null, exhausted: true, progress }
  requireMatchingRecitation(scope, saved)
  if (!saved.cells && specialQuestionHeld(saved.question, source.holds)) throw new SpecialError('这道题正在核对，请重新进入练习。', 409)
  const attempt = { ...present(saved), progress }
  prepareChoices(owner, attempt, saved, candidates, done, source.holds)
  return { attempt }
}

async function readStored(db: SupabaseClient, owner: string, id: string, withDraft = false) {
  const fields = withDraft ? `${COLUMNS},revision,writing_draft` : `${COLUMNS},revision`
  const { data, error } = await db.from(TABLE).select(fields).eq('user_id', owner).eq('id', id).maybeSingle<Stored>()
  if (error) throw error
  if (!data) throw new SpecialError('未找到这次语文练习。', 404)
  return data
}

export async function readAttempt(db: SupabaseClient, owner: string, id: string) {
  return practiceResult(db, owner, await readStored(db, owner, id, true))
}

export async function saveWritingDraft(db: SupabaseClient, owner: string, body: Record<string, unknown>) {
  const id = parseId(body.id)
  const base = body.base === null ? null : parseId(body.base)
  const { data: row, error } = await db.from(TABLE).select('question,version:writing_draft->>version')
    .eq('user_id', owner).eq('id', id).is('cells', null)
    .maybeSingle<{ question: Stored['question']; version: string | null }>()
  if (error) throw error
  if (!row) return { status: 'closed' }
  const draft = parseWritingDraft(row.question, body.draft)
  if (!draft || draft.version === base) throw new SpecialError('书写草稿格式无效。')
  if (row.version === draft.version) return { status: 'saved' }
  // A manual save can succeed even though the browser never saw its response.
  // Accept that specific revision as an alternate base, never an unrelated edit.
  if (row.version !== base && (typeof body.previous !== 'string' || row.version !== body.previous)) return { status: 'conflict' }

  // Check the version again in the UPDATE. Submission and other devices can race the read.
  const checkpoint = { ...draft, scopeKey: checkpointScope(row.question), savedAt: new Date().toISOString() }
  const update = db.from(TABLE).update({ writing_draft: checkpoint })
    .eq('user_id', owner).eq('id', id).is('cells', null)
  const guarded = row.version === null ? update.is('writing_draft', null) : update.eq('writing_draft->>version', row.version)
  const result = await guarded.select('id').maybeSingle()
  if (result.error) throw result.error
  return { status: result.data ? 'saved' : 'conflict' }
}

type PreviewContext = { row: Stored; bank: SpecialQuestion[]; holds: string[]; until: number }
const previews = new Map<string, PreviewContext>()

function cachePreview(owner: string, context: PreviewContext) {
  if (previews.size >= 32) previews.delete(previews.keys().next().value!)
  previews.set(owner + '/' + context.row.id, context)
}

// Use the same ordered bank and completed indexes as the reservation RPC. No future rows are written.
function prepareChoices(owner: string, attempt: SpecialAttempt, row: Stored, bank: SpecialQuestion[],
  completed: number[], holds: string[]) {
  if (!attempt.question.choice || attempt.cells) return
  cachePreview(owner, { row, bank, holds, until: Date.now() + 60_000 })
  const done = new Set(completed)
  let id = attempt.id
  attempt.upcoming = []
  for (const [index, candidate] of bank.entries()) {
    if (done.has(index) || candidate.key === attempt.question.key) continue
    id = continuationId(owner, id)
    const question = resolveCharacterChoice(candidate, id)
    attempt.upcoming.push({ id, question, stamp: questionStamp(question) })
    if (!question.choice || attempt.upcoming.length === 6) return
  }
  attempt.upcoming.push({ id: continuationId(owner, id), question: null, stamp: questionStamp(null) })
}

async function previewContext(db: SupabaseClient, owner: string, id: string) {
  const cacheKey = owner + '/' + id
  const entry = previews.get(cacheKey)
  const cached = entry && entry.until > Date.now() ? entry : undefined
  const row = cached?.row ?? await readStored(db, owner, id)
  const book = parseBook(row.book)
  // 预览与提交之间可能在另一台设备做过自测，缓存里只保留完整题库。
  const [holds, ids] = await Promise.all([
    reviewHolds(db, book), practicedReviews(db, owner, book, row.question.scopeSkipPracticed),
  ])
  if (cached && cached.holds.length === holds.length && holds.every((key, index) => cached.holds[index] === key)) {
    return { ...cached, ids }
  }
  const bank = await buildStoredBank(db, book, row.question, holds)
  const context = { row, bank, holds, until: Date.now() + 60_000 }
  // Cache only immutable question data. The commit always checks the live attempt and round.
  if (row.cells === null) cachePreview(owner, context)
  return { ...context, ids }
}

function questionStamp(question: SpecialQuestion | null) {
  // JSONB can reorder keys at any depth, including the idiom hints.
  const stable = JSON.stringify(question, (_, value: unknown) => isRecord(value)
    ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
    : value)
  return createHash('sha256').update(stable).digest('base64url')
}

export async function previewQuestion(db: SupabaseClient, owner: string, id: string): Promise<SpecialNextPreview> {
  const { row, bank, ids } = await previewContext(db, owner, id)
  const done = new Set(await completedIndexes(db, owner, row.book, bank, row.question.scopePass, ids))
  const candidate = bank.find((q, index) => q.key !== row.question.key && !done.has(index))
  const question = candidate ? resolveCharacterChoice(candidate, continuationId(owner, id)) : null
  return { question, stamp: questionStamp(question) }
}

export async function readShelf(db: SupabaseClient, owner: string, book: string) {
  const [history, pending, holds, ids, manual] = await Promise.all([
    db.from(HISTORY).select(COLUMNS).eq('user_id', owner).eq('book', book)
      .is('question->>favorite', null).is('question->>reviewInk', null).order('created_at', { ascending: false }).limit(15).returns<Stored[]>(),
    db.from(TABLE).select('id', { count: 'exact', head: true }).eq('user_id', owner).eq('book', book).eq('pending', true),
    reviewHolds(db, parseBook(book)),
    practicedReviews(db, owner, book),
    book === 'g2a' ? db.from('chinese_parent_reviews').select('id', { count: 'exact', head: true })
      .eq('user_id', owner).eq('outcome', 'pending') : null,
  ])
  if (history.error || pending.error || manual?.error) throw history.error ?? pending.error ?? manual?.error
  const recent = history.data.filter(row => row.cells !== null ||
    (!specialQuestionHeld(row.question, holds) && !reviewed(row.question, ids)))
  return { recent: recent.map(present), pendingCount: (pending.count ?? 0) + (manual?.count ?? 0) }
}

type AttemptTimes = { id: string; submitted_at: string | null; in_round: boolean; saved: string | null }

// 历史视图只含逐格结果。正式提交时间和草稿时间单独只取标量，不读取笔迹或草稿内容。
async function formalRows(db: SupabaseClient, owner: string) {
  const rows: (Stored & AttemptTimes)[] = []
  const size = 500
  for (let from = 0; ; from += size) {
    const page = (table: string, columns: string) => db.from(table).select(columns)
      .eq('user_id', owner).eq('book', 'g2a').order('created_at').order('id').range(from, from + size - 1)
    const [history, metadata] = await Promise.all([
      page(HISTORY, COLUMNS).returns<Stored[]>(),
      page(TABLE, 'id,submitted_at,in_round,saved:writing_draft->>savedAt').returns<AttemptTimes[]>(),
    ])
    if (history.error) throw history.error
    if (metadata.error) throw metadata.error
    const times = new Map(metadata.data.map(row => [row.id, row]))
    for (const row of history.data) {
      const timing = times.get(row.id)
      if (timing) rows.push({ ...row, ...timing })
    }
    if (history.data.length < size) return rows
  }
}

export async function readFormalHistory(db: SupabaseClient, owner: string, withBooks = false, filter?: URLSearchParams) {
  const [rows, holds, ids] = await Promise.all([
    formalRows(db, owner), reviewHolds(db, 'g2a'), practicedReviews(db, owner, 'g2a'),
  ])
  const latestPass = new Map<string, string>()
  const submitted = new Set<string>()
  // 与 chinese_special_latest_pass 一致，按轮次首题的预留时间识别最新一轮。
  for (const row of rows) {
    const { scopeGroup, scopePass, key } = row.question
    if (scopeGroup && scopePass === row.id) latestPass.set(scopeGroup, row.id)
    if (scopePass && row.cells) submitted.add(scopePass + ':' + key)
  }
  const completed = new Set<string>()
  const sharedIds = new Set<string>()
  const decided = new Set<string>()
  type ReviewTarget = { id: string; question: SpecialQuestion; indices: number[] }
  const mistakes: ReviewTarget[] = []
  const pendingPositions = new Set<string>()
  const skipped = new Map<string, { id: string; question: SpecialQuestion; index: number }>()
  let pendingCount = 0
  let resumeId: string | undefined
  let newest = 0
  // 老记录没有提交时间，排在有时间的记录之后，同组按预留顺序从新到旧看。
  rows.reverse().sort((a, b) => (b.submitted_at ?? '').localeCompare(a.submitted_at ?? ''))
  for (const row of rows) {
    const { key, scopeGroup, scopePass } = row.question
    if (row.question.reviewInk) {
      if (row.cells?.some(cell => cell.outcome === 'pending')) pendingCount++
      continue
    }
    if (specialQuestionHeld(row.question, holds)) continue
    if (!row.cells) {
      if (reviewed(row.question, ids)) continue
      const active = scopeGroup && scopePass
        ? latestPass.get(scopeGroup) === scopePass && !submitted.has(scopePass + ':' + key)
        : row.in_round
      const at = Date.parse(row.saved ?? row.created_at)
      if (active && at > newest) { newest = at; resumeId = row.id }
      continue
    }
    if (row.question.favorite) continue
    completed.add(key)
    const question = present(row).question
    const { outside } = dailyWordScope(question.answer, 0)
    const chars = Array.from(question.answer)
    // 旧题缺格、跳过或仅辅助练写的必写字不代表整词已练。选写格不限制独立提交。
    const required = chars.flatMap((char, i) => outside.includes(char) ? [] : [i])
    const cells = row.cells
    if (required.length && required.every(i => ['correct', 'incorrect', 'pending', 'practice'].includes(cells[i]?.outcome))) {
      for (const id of sharedReviewIds(question)) sharedIds.add(id)
    }
    const indices: number[] = []
    let pending = false
    row.cells.forEach(({ outcome }, i) => {
      if (!chars[i] || outside.includes(chars[i])) return
      // 后来的辅助、跳过及待批都不能抵消原错字。同一字的不同笔次分别核对。
      const position = workbookKey(key) + ':' + (question.choice?.strokeNumber ?? '') + ':' + i
      if (outcome === 'pending') {
        pending = true
        pendingPositions.add(position)
      }
      if (outcome === 'skipped' && !skipped.has(position)) {
        skipped.set(position, { id: row.id, question, index: i })
      }
      if (decided.has(position) || (outcome !== 'correct' && outcome !== 'incorrect')) return
      decided.add(position)
      if (outcome === 'incorrect') indices.push(i)
    })
    if (pending) pendingCount++
    if (indices.length) mistakes.push({ id: row.id, question, indices })
  }
  // 已给出但现属必写的格子只需补练。已有独立作答的按真实批改结果处理。
  const missed = new Map<string, ReviewTarget>()
  for (const [position, { id, question, index }] of skipped) {
    if (decided.has(position) || pendingPositions.has(position)) continue
    const group: ReviewTarget = missed.get(id) ?? { id, question, indices: [] }
    group.indices.push(index)
    missed.set(id, group)
  }
  const summary = { completed: completed.size, sharedIds: [...sharedIds], pendingCount, resumeId, mistakes, missed: [...missed.values()] }
  if (!withBooks) return summary
  // First rounds inherit the same submitted keys as plans. A new workbook round
  // has a dedicated pass, so it never resets a plan or another book.
  const units = filter?.has('units') ? [...new Set(filter.get('units')!.split(',').map(Number))].sort((a, b) => a - b)
    : Array.from({ length: 8 }, (_, i) => i + 1)
  if (!units.length || units.some(n => !Number.isInteger(n) || n < 1 || n > 8)) throw new SpecialError('请选择有效的单元。')
  const lessonKeys = parseLessonKeys('g2a', units, filter?.get('lessonKeys')?.split(','))
  const sameRange = (q: StoredScope) => q.scopeUnits?.join() === units.join() && q.scopeLessonKeys?.join() === lessonKeys?.join()
  const source = { ...await cachedCatalog(db, 'g2a'), holds }
  // 只取本轮各原题最新的整题判定。等价已练标记没有独立成绩。
  const marks = new Map<string, { result: ReturnType<typeof writingResult>; resultKey: string }>()
  for (const { id, cells, question, in_round } of rows) {
    if (!cells || question.favorite || (!in_round && !question.scopePass)) continue
    const key = (question.scopePass ?? '') + ':' + question.key
    if (!marks.has(key)) marks.set(key, {
      result: writingResult(cells), resultKey: retryKey(resolveCharacterChoice(question, id)),
    })
  }
  const inRound = new Set(rows.filter(row => row.in_round && row.cells).map(row => row.question.key))
  const wrong = new Set(mistakes.map(row => workbookKey(row.question.key)))
  const retryKeys = mistakes.map(row => retryKey(row.question))
  const books = specialKindsForBook('g2a').map(kind => {
    const group = snapshotScope('g2a', units, [kind], 'lesson', lessonKeys, false, undefined, undefined, {}).scopeGroup!
    const pass = latestPass.get(group)
    const available = rows.filter(({ question: q, cells }) => !cells && q.scopeWorkbook &&
      q.kind === kind && sameRange(q) && !specialQuestionHeld(q, holds))
    const reserved = new Map<string, string>()
    for (const { id, question: q } of available) {
      if (!q.scopeWorkbook?.only && q.scopePass === pass && !reserved.has(q.key)) reserved.set(q.key, id)
    }
    const bank = buildSpecialBank('g2a', units, [kind], source, 'lesson', lessonKeys)
    const questions = bank.map(q => ({
      key: q.key, unit: q.unit, lessonKey: q.lessonKey, wrong: wrong.has(q.key), pendingId: reserved.get(q.key),
      ...marks.get((pass ?? '') + ':' + q.key),
      done: pass ? submitted.has(pass + ':' + q.key) : inRound.has(q.key) || reviewed(q, ids),
    }))
    const pending = new Set(questions.filter(q => !q.done).map(q => q.key))
    const resume = [...reserved].find(([key]) => pending.has(key))
    const drill = available.find(({ question: q }) => q.scopeWorkbook?.only && q.scopeGroup && q.scopePass &&
      latestPass.get(q.scopeGroup) === q.scopePass && !submitted.has(q.scopePass + ':' + q.key))
    // 目录错题数始终按全册统计，排除已撤下的题。同题错多个字只算一题。
    const full = (units.length < 8 || lessonKeys) && mistakes.some(row => row.question.kind === kind)
      ? buildSpecialBank('g2a', [1, 2, 3, 4, 5, 6, 7, 8], [kind], source, 'lesson') : bank
    const wrongKeys = selectWorkbookQuestions(full, retryKeys).map(q => q.key)
    return { kind, questions, wrongKeys, repeat: !!pass, resumeId: resume?.[1], drillId: drill?.id }
  })
  return { ...summary, books }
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
  if (question.choice) {
    const cell = Array.isArray(input) && input.length === 1 ? input[0] : null
    const selection = isRecord(cell) ? cell.selection : undefined
    if (typeof selection !== 'string' || !question.choice.options.includes(selection)) {
      throw new SpecialError('请选择本题的一个选项。')
    }
    return [{ strokes: [], recognized: null, selection,
      outcome: selection === question.choice.correct ? 'correct' : 'incorrect' }]
  }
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
    // Only the reserved question determines which cells can be skipped.
    const optional = isOptionalWriting(question, index)
    const aids = (question.kind === 'character' || optional || question.unlearned?.includes(index)) && cell.writingAids !== undefined
      ? readWritingAids(cell.writingAids) : undefined
    const writing = aids ? { writingAids: aids } : {}
    if (cell.skipped !== undefined && typeof cell.skipped !== 'boolean') throw new SpecialError('跳过记录无效。')
    if (cell.skipped) {
      if (!optional || strokes.length || recognized !== null || cell.guided) {
        throw new SpecialError('只能跳过尚未学写的空格。')
      }
      return { strokes, recognized: null, skipped: true, outcome: 'skipped', ...writing }
    }
    if (!strokes.length) throw new SpecialError(optional ? '请练写或选择跳过。' : '请写完必写字。')
    const outcome = practiceOutcome(question, index, aids, guided)
    if (outcome) return { strokes, recognized, outcome, ...writing, ...(guided && { guided, mistakes: Number(cell.mistakes) }) }
    // Old clients and incomplete model results can still submit. A single transcription
    // is never a grade. Never accept client-supplied outcomes or cloud confirmations.
    const raw = cell.evidence
    if (!isRecord(raw) || typeof raw.batch !== 'string' || !/^[a-f0-9-]{36}$/i.test(raw.batch)) {
      return { strokes, recognized: null, outcome: 'pending' }
    }
    const evidence: InkEvidence = { batch: raw.batch, local: parseReading(raw.local) }
    const decision = decideInk(expected[index], strokes, evidence)
    evidence.complete = !!evidence.local && !decision.needsVision
    return { strokes, evidence, recognized: decision.recognized, outcome: decision.outcome }
  })
}

// The original answer and the reservation for the next question are already committed.
// This request can only finalize pending cells of the same submission, never resubmit it.
export async function refineInk(db: SupabaseClient, owner: string, body: Record<string, unknown>, signal: AbortSignal) {
  const id = parseId(body.id)
  const row = await readStored(db, owner, id)
  const readings = body.readings
  if (!row.cells || !Array.isArray(readings) || readings.length !== row.cells.length) {
    throw new SpecialError('笔迹与记录不匹配。')
  }
  const expected = Array.from(row.question.answer)
  const needs: number[] = []
  let changed = false
  const cells = row.cells.map((cell, index): GradedCell => {
    const saved = cell.evidence
    if (cell.manual || cell.outcome !== 'pending' || !saved || saved.complete || saved.batch !== body.batch) return cell
    const evidence: InkEvidence = { ...saved, local: saved.local ?? parseReading(readings[index]), complete: true }
    const decision = decideInk(expected[index], cell.strokes, evidence)
    if (decision.needsVision) needs.push(index)
    changed = true
    return { ...cell, evidence, outcome: decision.outcome, recognized: decision.recognized }
  })
  if (!changed) return { cells }
  // Bind the order of the numbered image to the cells selected by the server.
  const indices = body.indices
  if (needs.length && needs.length <= 12 && Array.isArray(indices) && indices.length === needs.length &&
      needs.every((index, i) => index === indices[i])) {
    const task = visionTask({ image: body.image, types: needs.map(() => 'hanzi') })
    if (task) {
      const response = await runHandwritingModel(owner, task, signal)
      const result = response.ok ? await response.json().catch(() => null) : null
      const votes: unknown = result?.readings
      needs.forEach((index, position) => {
        const cell = cells[index]
        const vote = Array.isArray(votes) && votes.length === needs.length ? votes[position] : null
        const evidence = { ...cell.evidence!, vision: typeof vote === 'string' ? vote : null }
        const decision = decideInk(expected[index], cell.strokes, evidence)
        cells[index] = { ...cell, evidence, outcome: decision.outcome, recognized: decision.recognized }
      })
    }
  }
  const revision = row.revision!
  const { data, error } = await db.from(TABLE).update({ cells, revision: revision + 1 })
    .eq('user_id', owner).eq('id', id).eq('revision', revision).select('id').maybeSingle()
  if (error) throw error
  // A parent or another request won the revision race. Never overwrite their decision.
  return { cells: data ? cells : (await readStored(db, owner, id)).cells }
}

async function saveAnswer(db: SupabaseClient, owner: string, id: string, input: unknown): Promise<Stored> {
  const current = await readStored(db, owner, id)
  if (current.cells !== null) return current
  const cells = markCells(resolveCharacterChoice(current.question, current.id), input)
  const { data, error } = await db.rpc('advance_chinese_special_practice', {
    p_user: owner, p_id: null, p_book: current.book, p_submit_id: id, p_cells: cells,
    p_scope: {}, p_keys: [], p_candidates: [], p_restart: false, p_resume: false,
  })
  if (error || !data) throw error ?? new Error('未收到保存结果')
  return { ...current, cells: data.prior_cells ?? cells }
}

async function followingQuestion(db: SupabaseClient, owner: string, row: Stored, nextRequestId: unknown): Promise<SpecialSubmitResult> {
  const attempt = present(row)
  try {
    const requestId = parseId(nextRequestId)
    if (requestId === row.id) throw new SpecialError('下一题编号重复。')
    const next = await startQuestion(db, owner, {
      requestId, book: row.book, units: attempt.units, lessonKeys: attempt.lessonKeys, kinds: attempt.kinds, order: attempt.order,
      workbook: attempt.workbook, recitation: attempt.recitation, skipPracticed: attempt.skipPracticed, afterId: attempt.skipPracticed ? undefined : row.id,
    })
    // Both questions use the saved scope. Reserving a question does not count as completing it.
    attempt.progress = next.attempt?.progress ?? next.progress
    return { attempt, next }
  } catch {
    // The answer is committed. A retry only needs to recover the next reservation.
    return { ...await practiceResult(db, owner, row), nextError: true }
  }
}

// Retries and devices continuing the same attempt must agree on one reservation ID.
function continuationId(owner: string, id: string) {
  const h = createHash('sha256').update(`chinese-special/next/${owner}/${id.toLowerCase()}`).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`
}

// Rebuild from the owner's original reservation, keeping its stroke-number seed.
// An isolated pass can be graded later but never counts towards a roadmap or special plan.
export async function favoriteSpecial(db: SupabaseClient, owner: string, body: Record<string, unknown>) {
  const source = typeof body.source === 'string' ? body.source : ''
  // Older wrong-book entries identify the whole passage, without an attempt UUID.
  const passage = /^recite\/(g[12][ab])\/([1-8])\/(poem|accumulation)\/([^/]{1,140})$/.exec(source)
  let bank: SpecialQuestion[]
  let book: ChineseBookSlug
  let first: SpecialQuestion | undefined
  if (passage) {
    book = parseBook(passage[1])
    const unit = Number(passage[2])
    const poem = passage[3] === 'poem'
    const target = poem ? { poemId:passage[4] } : { accumulationId:passage[4] }
    if (!hasRecitationTarget(book,unit,target)) throw new SpecialError('找不到这篇课文。')
    bank = buildSpecialBank(book,[unit],[poem ? 'poem' : 'accumulation'],
      { ...await cachedCatalog(db,book), holds:await reviewHolds(db,book) },'lesson',undefined,target)
    first = bank[0]
  } else {
    const original = await readStored(db, owner, parseId(source))
    book = parseBook(original.book)
    bank = await buildStoredBank(db, book, original.question, await reviewHolds(db,book))
    first = bank.find(q => q.key === original.question.key)
  }
  if (!first) throw new SpecialError('这道题已调整，请重新选择收藏。', 409)
  const questions = [first, ...bank.filter(q => first.recitationGroup &&
    q.recitationGroup === first.recitationGroup && q.key !== first.key)]
    .map(q => resolveCharacterChoice(currentWritingScope(q), source))
  if (body.action === 'favorite-open') return { questions }
  const pass = parseId(body.pass)
  const question = questions.find(q => q.key === body.key)
  if (!question) throw new SpecialError('题目已更新，请重新打开。', 409)
  const id = continuationId(owner, 'favorite:' + pass + ':' + source + ':' + question.key)
  const cells = markCells(question, body.cells)
  const saved = await db.from(TABLE).insert({
    user_id: owner, id, book, in_round: false, revision: 1, cells,
    question: { ...question, scopePass: pass, scopeSkipPracticed: false, favorite: true },
  })
  if (saved.error && saved.error.code !== '23505') throw saved.error
  return { attempt: present(await readStored(db, owner, id)) }
}

export async function submitQuestion(db: SupabaseClient, owner: string, id: string, input: unknown,
  next?: unknown): Promise<SpecialSubmitResult> {
  if (!isRecord(next) || next.previewMode !== true) {
    const row = await saveAnswer(db, owner, id, input)
    return isRecord(next) && next.requestId !== undefined
      ? followingQuestion(db, owner, row, next.requestId) : practiceResult(db, owner, row)
  }
  const nextRequestId = continuationId(owner, id)
  // If the shared continuation has already been finished, this device can request a fresh one.
  const replacementId = continuationId(owner, id + '/' + parseId(next.requestId))
  async function recover(row: Stored, requestId = nextRequestId): Promise<SpecialSubmitResult> {
    const result = await followingQuestion(db, owner, row, requestId)
    if (result.next?.attempt?.cells && requestId !== replacementId) return recover(row, replacementId)
    return { ...result, nextRequestId: requestId }
  }
  if (typeof next.stamp === 'string' && (next.key === null || typeof next.key === 'string')) {
    try {
      const { row, bank, holds, ids } = await previewContext(db, owner, id)
      const current = present(row)
      const cells = row.cells ?? markCells(resolveCharacterChoice(row.question, row.id), input)
      const pool = practiceBank(bank, ids)
      const candidate = pool.candidates.find(q => q.key === next.key)
      const { data, error } = await db.rpc('advance_chinese_special_practice', {
        p_user: owner, p_id: nextRequestId, p_book: row.book, p_submit_id: id, p_cells: cells,
        p_scope: snapshotScope(row.book, current.units, current.kinds, current.order, current.lessonKeys,
          current.skipPracticed, current.recitation, row.question.scopePass, current.workbook),
        p_keys: pool.candidates.map(q => q.key), p_candidates: candidate ? [candidate] : [], p_restart: false, p_resume: false,
      })
      if (error || !data) throw error ?? new Error('未收到保存结果')
      previews.delete(owner + '/' + id)
      const result = data as AdvanceResult
      current.cells = result.prior_cells ?? cells
      delete current.draft
      const done = pool.fullIndexes(result.completed_indexes)
      current.progress = specialProgress(bank, done)
      if (result.retry) {
        // The preview was taken on another device. Fetch its replacement without resubmitting ink.
        return recover({ ...row, cells: current.cells })
      }
      if (!result.next_row) return { attempt: current, nextRequestId, next: {
        attempt: null, ...(bank.length ? { exhausted: true } : { empty: true }), progress: current.progress,
      } }
      requireMatchingRecitation(row.question, result.next_row)
      const reserved = present(result.next_row)
      if (reserved.cells !== null || (result.next_row.in_round === false && reserved.skipPracticed) ||
          reviewed(result.next_row.question, ids) || specialQuestionHeld(reserved.question, holds)) {
        return recover({ ...row, cells: current.cells }, replacementId)
      }
      prepareChoices(owner, reserved, result.next_row, bank, done, holds)
      if (reserved.question.key === next.key && questionStamp(reserved.question) === next.stamp) {
        return { attempt: current, nextRequestId: reserved.id, confirmed: {
          id: reserved.id, created_at: reserved.created_at, upcoming: reserved.upcoming, draft: reserved.draft,
        } }
      }
      return { attempt: current, nextRequestId: reserved.id, next: { attempt: { ...reserved, progress: current.progress } } }
    } catch (cause) {
      if (cause instanceof SpecialError) throw cause
      // A missing preview service or ambiguous commit can use the same idempotent save and reservation.
    }
  }
  const row = await saveAnswer(db, owner, id, input)
  return recover(row)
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

export async function readReviews(db: SupabaseClient, owner: string, book: string, offset: unknown = 0, history = false) {
  if (typeof offset !== 'number' || !Number.isSafeInteger(offset) || offset < 0) throw new SpecialError('页码无效。')
  const query = db.from(TABLE).select('id').eq('user_id', owner).eq('book', book)
  if (history) {
    query.in('question->>kind', ['pinyin', 'character', 'word', 'extension', 'poem', 'accumulation'])
      .or('cells.cs.[{"outcome":"correct"}],cells.cs.[{"outcome":"incorrect"}]')
  } else query.eq('pending', true)
  const { data: pending, error } = await query.order('created_at', { ascending: !history })
    .order('id').range(offset, offset + REVIEW_PAGE)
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
    const correctable = !cell.manual && !current.question.choice && cell.strokes.length > 0 &&
      (cell.outcome === 'correct' || cell.outcome === 'incorrect') && item.previous === cell.outcome
    if (cell.outcome !== 'pending' && !correctable) throw new SpecialError('该字格已更新，请重新打开。', 409)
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

// 综合练习只把无法判定、主动送批的原稿存入手写队列。按来源还原答案和同题奖励键。
async function reviewInkQuestion(db: SupabaseClient, owner: string, source: string): Promise<SpecialQuestion | undefined> {
  const retry = /^retry-(?:missed-)?([a-f0-9-]{36})-(\d+(?:-\d+)*)$/.exec(source)
  if (retry) {
    const original = await readStored(db, owner, parseId(retry[1]))
    const q = original.question
    if (original.book !== 'g2a' || !original.cells || q.choice || q.reviewInk || q.favorite) return
    const positions = retry[2].split('-').map(Number)
    const { outside } = dailyWordScope(q.answer, 0)
    if (positions.some((n, i) => !q.answer[n] || outside.includes(q.answer[n]) || (i > 0 && positions[i-1] >= n))) return
    const answer = positions.map(n => q.answer[n]).join('')
    const key = q.kind === 'character' || q.kind === 'pinyin' ? 'g2a:write:' + q.answer
      : q.kind === 'word' || q.kind === 'extension' ? 'g2a:word:' + q.answer : 'g2a:review:' + source
    return { key, kind: 'word', title: '综合练习 · 补写 · ' + q.title, unit: q.unit, lessonKey: q.lessonKey,
      before: q.answer + ' 中第 ' + positions.map(n => n + 1).join('、') + ' 格', after: '', answer }
  }
  const data = await catalog(db, 'g2a')
  if (source.startsWith('write-')) {
    for (const lesson of data.lessonGroups) {
      const key = lesson.lessonKey.replace(/^g2a::/, '')
      const char = lesson.write.find((ch, i) => source === 'write-' + key + '-' + ch + '-' +
        (lesson.writePinyin[i] || data.chars.find(c => c.char === ch)?.pinyin))
      if (char) return { key: 'g2a:write:' + char, unit: lesson.unit, lessonKey: key,
        title: '综合练习 · ' + lesson.lessonTitle, kind: 'character', before: '', after: '', answer: char }
    }
    return
  }
  if (!source.startsWith('word-')) return
  const { chineseDailyWords } = await import('./chinese-daily-words')
  const { items, optional } = buildWordReview(data.holds, chineseDailyWords())
  const item = [...items, ...optional].find(row => row.id === source && row.ink)
  if (!item) return
  const key = item.dailySyllables || item.answer.length > 1 ? 'g2a:word:' + item.title : 'g2a:write:' + item.answer
  return { key, unit: item.unit, lessonKey: item.lessonKey, title: '综合练习 · ' + item.group, kind: 'word',
    before: item.prompt, after: '', answer: item.answer }
}

export async function submitReviewInk(db: SupabaseClient, owner: string, body: Record<string, unknown>) {
  const source = body.source
  if (typeof source !== 'string' || source.length > 200) throw new SpecialError('练习题号无效。')
  const question = await reviewInkQuestion(db, owner, source)
  if (!question) throw new SpecialError('题目已调整，请重新选择。', 409)
  const cells = markCells(question, body.cells)
  if (!cells.some(cell => cell.outcome === 'pending')) throw new SpecialError('本题没有待核对的字。')
  // 自测已经完成补认。这份副本只供家长核对，不能再次发起自动补判。
  for (const cell of cells) if (cell.evidence) cell.evidence.complete = true
  const id = continuationId(owner, 'review-ink:' + parseId(body.id) + ':' + source)
  const saved = await db.from(TABLE).insert({ user_id: owner, id, book: 'g2a', in_round: false, revision: 1,
    question: { ...question, reviewInk: source }, cells })
  if (saved.error && saved.error.code !== '23505') throw saved.error
  return { id }
}
