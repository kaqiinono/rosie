import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import type { ExamManualEvaluation, ExamReportWindow, ExamWordProgress } from '@rosie/exams'
import { attemptStorageError } from './attempts'
import { ExamApiError } from './http'
import { withinReport, type ReportAttempt, type ReportExposureRow, type ReportRevisionRow } from './insights'
import type { ReportWordBatch } from './recommendations'

type Page = PromiseLike<{ data: unknown; count?: number | null; error: { code?: string; message?: string } | null }>
type WordItem = { batch_id: string; word_entry_id: string }
type Transfer = { batch_id: string; attempt_id: string }
type WordCompletion = WordItem & { completed_at: string }
type WordEvidence = WordCompletion & {
  evidence: { version: 'word-review-v1'; meaning: ExamWordProgress; spelling: ExamWordProgress }
}

interface ReportContextRow {
  priorQuestions: string[]
  seenFamilies: string[]
  unfinishedCount: number
  recentUnfinished: string[]
  lastPractice: { revisionId: string; groupId: string; updatedAt: string }[]
  manualReviews: {
    id: string; attemptId: string; questionId: string; reviewedAt: string; comment: string
    points: number; maxPoints: number; current: boolean
    dimensions: { dimensionId: string; score: number; comment: string }[]
  }[]
}

const pageSize = 250
const candidateLimit = 100

function rows<T>(response: Awaited<Page>): T[] {
  if (response.error) attemptStorageError(response.error)
  if (!Array.isArray(response.data)) throw new ExamApiError('exam_unavailable', 503)
  return response.data as T[]
}

/** Keep paging the recent attempts by ID even when a server returns short pages. */
export async function scanReportKeys<T>(
  load: (after: string | null, limit: number) => Page, key: (row: T) => string, consume: (row: T) => void,
) {
  let after: string | null = null
  for (;;) {
    const page = rows<T>(await load(after, pageSize))
    if (!page.length) return
    for (const row of page) consume(row)
    const next = key(page[page.length - 1])
    if (!next || next === after) throw new ExamApiError('exam_unavailable', 503)
    after = next
  }
}

/** Composite keys are ordered in full. Count once per bounded owner/ID set
 * and advance by the actual row count even if the server caps the response. */
async function pages<T>(load: (from: number, to: number, options: { count?: 'exact' }) => Page, limit = Infinity) {
  const result: T[] = []
  let count: number | null = null
  do {
    const start = result.length
    const response = await load(start, Math.min(start + pageSize, limit) - 1, start ? {} : { count: 'exact' })
    if (start && count === null && response.error?.code === 'PGRST103') break
    const page = rows<T>(response)
    count ??= response.count ?? null
    if (!page.length && count !== null && start < count) throw new ExamApiError('exam_unavailable', 503)
    if (!page.length) break
    result.push(...page)
  } while (result.length < Math.min(count ?? Infinity, limit))
  return result
}

async function byIds<T>(
  db: SupabaseClient, owner: string, table: string, columns: string, keys: [string, string], ids: readonly string[],
) {
  const result: T[] = []
  for (let offset = 0; offset < ids.length; offset += 50) {
    const batch = ids.slice(offset, offset + 50)
    const items = await pages<T>((from, to, options) => db.from(table).select(columns, options)
      .eq('user_id', owner).in(keys[0], batch).order(keys[0]).order(keys[1]).range(from, to))
    result.push(...items)
  }
  return result
}

async function readAttempts(db: SupabaseClient, owner: string, since: string) {
  // updated_at includes later grading of old papers. Filter submission and
  // assessment dates separately when building the report.
  const attempts: ReportAttempt[] = []
  const detail = 'id,content_revision_id,updated_at,groupIds:state->groupIds,sections:state->sections,results:state->results'
    + ',mode:state->>mode,helpQuestionIds:state->helpQuestionIds,priorExposureFamilies:state->priorExposureFamilies,groupActiveMs:state->groupActiveMs'
  await scanReportKeys<Omit<ReportAttempt, 'state'> & ReportAttempt['state']>((after, limit) => {
    const query = db.from('exam_attempts').select(detail).eq('user_id', owner)
      .gte('updated_at', since).order('id').limit(limit)
    return after ? query.gt('id', after) : query
  }, row => row.id, row => {
    const { id, content_revision_id, updated_at, ...state } = row
    attempts.push({ id, content_revision_id, updated_at, state })
  })
  return attempts
}

async function readAttemptRevisions(db: SupabaseClient, attempts: readonly ReportAttempt[]) {
  const ids = [...new Set(attempts.map(row => row.content_revision_id))]
  const revisions = new Map<string, ReportRevisionRow>()
  for (let offset = 0; offset < ids.length; offset += 20) {
    const batch = ids.slice(offset, offset + 20)
    const items = await pages<ReportRevisionRow>((from, to, options) => db.from('exam_content_revisions')
      .select('id,set_snapshot,content', options).in('id', batch).order('id').range(from, to))
    for (const row of items) revisions.set(row.id, row)
  }
  if (ids.some(id => !revisions.has(id))) throw new ExamApiError('exam_unavailable', 503)
  return revisions
}

// Postgres can return different offsets and zero to six fractional digits.
// Preserve microsecond ordering even when Date.parse gives the same millisecond.
function timestampKey(value: string): string {
  const ms = Date.parse(value)
  if (!Number.isFinite(ms)) throw new ExamApiError('exam_unavailable', 503)
  const fraction = value.match(/\.(\d+)/)?.[1] ?? ''
  return new Date(ms).toISOString().slice(0, -1) + fraction.padEnd(6, '0').slice(3, 6) + 'Z'
}

export async function readReportContext(
  db: SupabaseClient, owner: string, window: ExamReportWindow, insights: ExamReportWindow,
  attempts: readonly ReportAttempt[], revisions: ReadonlyMap<string, ReportRevisionRow>, candidates: readonly ReportRevisionRow[],
) {
  const questionIds = new Set<string>()
  const manual = new Map<string, Set<string>>()
  for (const attempt of attempts) {
    const revision = revisions.get(attempt.content_revision_id)
    if (!revision) throw new ExamApiError('exam_unavailable', 503)
    for (const group of revision.content.groups) {
      const section = attempt.state.sections[group.sectionId]
      if (!attempt.state.groupIds.includes(group.id) || section?.status !== 'submitted') continue
      const recent = section.submittedAt && withinReport(section.submittedAt, insights)
      for (const question of group.questions) {
        if (recent) questionIds.add(question.id)
        // A recent grade can belong to an older submission.
        if (question.scoring.kind === 'manual') {
          const ids = manual.get(attempt.id) ?? new Set<string>()
          ids.add(question.id)
          manual.set(attempt.id, ids)
        }
      }
    }
  }

  const { data, error } = await db.rpc('read_exam_report_context', {
    p_user: owner, p_since: insights.from, p_from: window.from, p_until: window.until,
    p_question_ids: [...questionIds],
    p_family_ids: [...new Set(candidates.flatMap(row => row.content.materials.map(item => item.familyId)))],
    p_revision_ids: candidates.map(row => row.id),
  })
  if (error) attemptStorageError(error)
  const result = data as ReportContextRow | null
  const stringList = (list: unknown) => Array.isArray(list) && list.every(id => typeof id === 'string')
  if (!result || !stringList(result.priorQuestions) || !stringList(result.seenFamilies) ||
    !Number.isSafeInteger(result.unfinishedCount) || result.unfinishedCount < 0 ||
    !stringList(result.recentUnfinished) || result.recentUnfinished.length !== Math.min(3, result.unfinishedCount) ||
    !Array.isArray(result.lastPractice) || !Array.isArray(result.manualReviews)) {
    throw new ExamApiError('exam_unavailable', 503)
  }

  const latest = new Map<string, Map<string, string>>()
  for (const row of result.lastPractice) {
    const groups = latest.get(row.revisionId) ?? new Map<string, string>()
    groups.set(row.groupId, timestampKey(row.updatedAt))
    latest.set(row.revisionId, groups)
  }
  const manualEvaluations: ExamManualEvaluation[] = result.manualReviews.map(row => {
    if (!manual.get(row.attemptId)?.has(row.questionId) || !withinReport(row.reviewedAt, window)
      || typeof row.current !== 'boolean' || !Array.isArray(row.dimensions)) {
      throw new ExamApiError('exam_unavailable', 503)
    }
    return {
      id: row.id, attemptId: row.attemptId, questionId: row.questionId, reviewedAt: row.reviewedAt,
      dimensions: row.dimensions.map(d => ({ id: d.dimensionId, score: d.score, maximum: null, comment: d.comment })),
      points: row.points, maxPoints: row.maxPoints, comment: row.comment, current: row.current,
    }
  })
  manualEvaluations.sort((a, b) => timestampKey(b.reviewedAt).localeCompare(timestampKey(a.reviewedAt)) || a.id.localeCompare(b.id))
  return {
    priorQuestions: new Set(result.priorQuestions), seenFamilies: new Set(result.seenFamilies),
    unfinishedCount: result.unfinishedCount, recentUnfinished: result.recentUnfinished,
    lastPractice: (revision: string, group: string) => latest.get(revision)?.get(group) ?? '',
    manualEvaluations,
  }
}

export async function readReportInputs(db: SupabaseClient, owner: string, window: ExamReportWindow, insights: ExamReportWindow) {
  const [attempts, batches, wordEvidence, published] = await Promise.all([
    readAttempts(db, owner, insights.from),
    pages<ReportWordBatch>((from, to, options) => db.from('exam_word_review_batches')
      .select('id,status,completed_at,updated_at', options).eq('user_id', owner)
      .or(`status.neq.completed,completed_at.gte.${insights.from}`).order('id').range(from, to)),
    pages<WordEvidence>((from, to, options) => db.from('exam_word_review_evidence')
      .select('batch_id,word_entry_id,evidence,completed_at', options).eq('user_id', owner)
      .gte('completed_at', window.from).lte('completed_at', window.until).order('batch_id').order('word_entry_id').range(from, to)),
    pages<ReportRevisionRow>((from, to, options) => db.from('exam_content_revisions')
      .select('id,set_snapshot,content', options).eq('status', 'published')
      .eq('set_snapshot->>purpose', 'training').order('id').range(from, to), candidateLimit + 1),
  ])
  const attemptIds = attempts.map(row => row.id)
  const [revisions, exposures, wordItems, byAttempt, byBatch] = await Promise.all([
    readAttemptRevisions(db, attempts),
    byIds<ReportExposureRow>(db, owner, 'exam_material_exposures', 'attempt_id,family_id,seen_before,first_exposed_at',
      ['attempt_id', 'family_id'], attemptIds),
    byIds<WordItem>(db, owner, 'exam_word_review_items', 'batch_id,word_entry_id',
      ['batch_id', 'word_entry_id'], batches.map(row => row.id)),
    byIds<Transfer>(db, owner, 'exam_word_review_transfers', 'batch_id,attempt_id',
      ['attempt_id', 'batch_id'], attemptIds),
    byIds<Transfer>(db, owner, 'exam_word_review_transfers', 'batch_id,attempt_id',
      ['batch_id', 'attempt_id'], batches.filter(row => row.status === 'completed').map(row => row.id)),
  ])
  const candidates = published.slice(0, candidateLimit)
  // An application in this report can refer to a batch finished years earlier.
  // Only its word IDs and completion times matter for this check.
  const [completions, context] = await Promise.all([
    byIds<WordCompletion>(db, owner, 'exam_word_review_evidence',
      'batch_id,word_entry_id,completed_at', ['batch_id', 'word_entry_id'], [...new Set(byAttempt.map(row => row.batch_id))]),
    readReportContext(db, owner, window, insights, attempts, revisions, candidates),
  ])
  return {
    attempts, revisions, published: candidates, limitedCandidates: published.length > candidateLimit,
    context, exposures, batches, wordItems, wordEvidence, completions,
    transferByAttempt: new Map(byAttempt.map(row => [row.attempt_id, row.batch_id])),
    transferredBatches: new Set(byBatch.map(row => row.batch_id)),
  }
}
