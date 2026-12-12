// @vitest-environment node

import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { QuestionId } from '../../../packages/exams/src/types/content'
import type { SingleChoiceQuestion } from '../../../packages/exams/src/types/questions'
import type { ExamReportEvidence } from '../../../packages/exams/src/types/reports'
import type { ReportAttemptRow, ReportRevisionRow } from '../src/lib/exams/insights'
import { buildExamInsights, collectExamEvidence, reportWindow } from '../src/lib/exams/insights'
import { readReportContext, readReportInputs, scanReportKeys } from '../src/lib/exams/reportQueries'

vi.mock('server-only', () => ({}))
vi.mock('../src/lib/exams/attempts', () => ({ attemptStorageError: () => { throw new Error('storage') } }))
vi.mock('../src/lib/exams/http', () => ({ ExamApiError: Error }))

const now = Date.parse('2026-11-13T12:00:00Z')
const questionId: QuestionId = 'synthetic:test-1:exam:reading_writing:part-1:1'
const provenance = { origin: 'supplement' as const, sources: [], authorship: 'human' as const, review: { status: 'pending' as const } }

function revision(): ReportRevisionRow {
  const question: SingleChoiceQuestion = {
    id: questionId, answerType: 'single_choice', location: { sourceId: 'synthetic', testNumber: 1, role: 'exam', sectionId: 'reading_writing', partNumber: 1, questionNumber: '1' },
    prompt: [{ id: 'prompt', kind: 'text', text: 'SYNTHETIC_PRIVATE_QUESTION' }], options: [{ id: 'a', label: 'Synthetic option' }],
    scoring: { kind: 'objective', maxPoints: 1 }, provenance,
    classification: { domain: 'reading', questionTypeId: 'notice', primarySkillId: 'detail', knowledgePointIds: ['meaning'], topicIds: [], review: { status: 'pending' } },
  }
  return { id: 'revision', set_snapshot: { id: 'set', source: { id: 'synthetic', title: 'Synthetic test data' }, testNumber: 1,
    title: 'Synthetic reserved paper', kind: 'mock_paper', template: { id: 'ket-schools-2020-v1', version: 1 }, purpose: 'reserved' },
  content: { schemaVersion: 1, id: 'revision', contentSetId: 'set', revision: 1, status: 'published',
    materials: [{ id: 'material', familyId: 'family', role: 'exam', title: 'Synthetic', blocks: [{ id: 'text', kind: 'text', text: 'SYNTHETIC_RESERVED_MATERIAL' }], provenance }],
    groups: [{ id: 'group', role: 'exam', sectionId: 'reading_writing', partNumber: 1, instructions: [], materialIds: ['material'], optionPools: [], questions: [question], provenance }],
    guidance: [], vocabularyLinks: [], mediaSlots: [], mediaBindingRevisionId: null, readiness: { exam: { status: 'pending' }, explanations: { status: 'pending' } } } }
}

function manualRevision() {
  const source = revision()
  const original = source.content.groups[0].questions[0]
  source.content = { ...source.content, groups: [{ ...source.content.groups[0], questions: [{
    id: original.id, location: original.location, prompt: original.prompt, classification: original.classification, provenance,
    answerType: 'writing', minimumWords: 25, scoring: { kind: 'manual', rubricId: 'synthetic-writing-rubric' },
  }] }] }
  return source
}

const emptyContext = {
  priorQuestions: [], seenFamilies: [], unfinishedCount: 0, recentUnfinished: [], lastPractice: [], manualReviews: [],
}

function attempt(id: string, submittedAt = '2026-11-12T08:00:00Z'): ReportAttemptRow {
  return { id, content_revision_id: 'revision', created_at: submittedAt, updated_at: submittedAt,
    state: { schemaVersion: 1, mode: 'mock', groupIds: ['group'], currentSectionId: null, currentGroupId: null,
      sections: { reading_writing: { status: 'submitted', startedAt: submittedAt, deadlineAt: null, submittedAt,
        interruptedAt: null, technicalInterruption: false, timedOut: false } },
      answers: { [questionId]: { type: 'single_choice', optionId: 'a' } }, results: { [questionId]: { questionId, outcome: 'correct', points: 1, maxPoints: 1 } },
      helpQuestionIds: [], priorExposureFamilies: [], groupActiveMs: {}, lastActivityAt: null, playbackPositionMs: 0, scriptGrant: null } }
}

function evidence(index: number, correct = index < 5): ExamReportEvidence {
  return { attemptId: index < 4 ? 'session-a' : 'session-b', questionId: `q${index}`, groupId: `g${index % 3}`, contentRevisionId: 'revision',
    submittedAt: '2026-11-12T08:00:00Z', sectionId: 'reading_writing', partNumber: 1, primarySkillId: 'detail', knowledgePointIds: ['meaning'],
    questionTypeId: 'notice', familyIds: [`family-${index % 3}`], correct, outcome: correct ? 'correct' : 'incorrect', included: true, exclusions: [], timedOut: false }
}

describe('exam report evidence, using synthetic data only', () => {
  it('streams past 20,000 rows even when the server returns shorter pages', async () => {
    let count = 0
    await scanReportKeys<{ id: string }>(async (after, limit) => {
      const start = after === null ? 0 : Number(after) + 1
      const length = Math.min(limit, 79, 20_001 - start)
      return { data: Array.from({ length }, (_, index) => ({ id: String(start + index) })), error: null }
    }, row => row.id, row => {
      if (Number(row.id) !== count++) throw new Error('missing or duplicated row')
    })
    expect(count).toBe(20_001)
  })

  it('propagates a page failure instead of returning a partial report', async () => {
    await expect(scanReportKeys<{ id: string }>(async after => after
      ? { data: null, error: { message: 'failed next page' } }
      : { data: [{ id: 'first' }], error: null }, row => row.id, () => undefined)).rejects.toThrow('storage')
  })

  it('requests only current question and candidate scope and keeps lifetime facts across the cutoff', async () => {
    const window = reportWindow(14, now)
    const insights = reportWindow(28, now)
    const current = attempt('a', insights.from)
    const revisions = new Map([['revision', revision()]])
    const rpc = vi.fn().mockResolvedValue({ error: null, data: {
      ...emptyContext, priorQuestions: [questionId], seenFamilies: ['family'],
      unfinishedCount: 4, recentUnfinished: ['d', 'c', 'b'],
      lastPractice: [{ revisionId: 'revision', groupId: 'group', updatedAt: '2026-11-11T16:00:00.123456+08:00' }],
    } })
    const context = await readReportContext({ rpc } as unknown as SupabaseClient, 'owner', window, insights,
      [current, attempt('another')], revisions, [revision()])
    expect(rpc).toHaveBeenCalledWith('read_exam_report_context', {
      p_user: 'owner', p_since: insights.from, p_from: window.from, p_until: window.until,
      p_question_ids: [questionId], p_family_ids: ['family'], p_revision_ids: ['revision'],
    })
    expect(context.unfinishedCount).toBe(4)
    expect(context.recentUnfinished).toEqual(['d', 'c', 'b'])
    expect(context.lastPractice('revision', 'group')).toBe('2026-11-11T08:00:00.123456Z')
    expect(context.lastPractice('other', 'group')).toBe('')
    expect(context.seenFamilies.has('family')).toBe(true)
    const records = collectExamEvidence([current], revisions,
      [{ attempt_id: 'a', family_id: 'family', seen_before: false, first_exposed_at: insights.from }], insights, context.priorQuestions)
    expect(records[0].exclusions).toEqual(['repeated_question'])
  })

  it('loads all recent grades on older submitted attempts in one call and preserves the server current flag', async () => {
    const attempts = ['first', 'second'].map(id => ({ ...attempt(id, '2026-09-01T08:00:00Z'), updated_at: '2026-11-12T10:00:00Z' }))
    const grade = { id: 'a', attemptId: 'first', questionId, reviewedAt: '2026-11-12T08:00:00.000001+00:00',
      comment: 'Review', points: 1, maxPoints: 2, dimensions: [{ dimensionId: 'grammar', score: 1, comment: 'ok' }],
      current: false, actorId: 'private' }
    const rpc = vi.fn().mockResolvedValue({ error: null, data: { ...emptyContext, manualReviews: [
      { ...grade, id: 'b', attemptId: 'second', current: true }, grade,
      { ...grade, id: 'c', reviewedAt: '2026-11-12T07:00:00.000002-01:00', current: true },
    ] } })
    const read = () => readReportContext({ rpc } as unknown as SupabaseClient, 'owner', reportWindow(14, now),
      reportWindow(28, now), attempts, new Map([['revision', manualRevision()]]), [])
    const { manualEvaluations } = await read()
    expect(rpc).toHaveBeenCalledTimes(1)
    expect(rpc.mock.calls[0][1].p_question_ids).toEqual([])
    expect(manualEvaluations.map(row => row.id)).toEqual(['c', 'a', 'b'])
    expect(manualEvaluations[1]).toMatchObject({ current: false, dimensions: [{ id: 'grammar', maximum: null }] })
    expect(manualEvaluations[1]).not.toHaveProperty('actorId')
    rpc.mockResolvedValueOnce({ error: null, data: { ...emptyContext, manualReviews: [{ ...grade, attemptId: 'foreign' }] } })
    await expect(read()).rejects.toThrow('exam_unavailable')
    attempts[0].state.sections.reading_writing.status = 'active'
    await expect(read()).rejects.toThrow('exam_unavailable')
  })

  it('skips history downloads and excludes the 101st candidate even with short pages', async () => {
    const window = reportWindow(28, now)
    const training = Array.from({ length: 101 }, (_, i) => ({ ...revision(), id: String(i) }))
    const rpc = vi.fn().mockResolvedValue({ data: emptyContext, error: null })
    const gte = vi.fn().mockReturnThis()
    const from = vi.fn((table: string) => ({
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
      or: vi.fn().mockReturnThis(), gte, lte: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue({ data: [], error: null }),
      range: async (start: number, end: number) => table === 'exam_content_revisions'
        ? { data: training.slice(start, Math.min(start + 40, end + 1)), count: training.length, error: null }
        : { data: [], count: 0, error: null },
    }))
    const db = { from, rpc } as unknown as SupabaseClient
    const inputs = await readReportInputs(db, 'owner', window, window)
    expect(gte).toHaveBeenCalledWith('updated_at', window.from)
    expect(from).not.toHaveBeenCalledWith('exam_material_exposures')
    expect(inputs.limitedCandidates).toBe(true)
    expect(rpc.mock.calls[0][1].p_revision_ids).toEqual(training.slice(0, 100).map(row => row.id))
    expect(rpc.mock.calls[0][1].p_family_ids).toEqual(['family'])
    rpc.mockResolvedValueOnce({ data: null, error: { message: 'unavailable' } })
    await expect(readReportInputs(db, 'owner', window, window)).rejects.toThrow('storage')
    expect(rpc).toHaveBeenCalledTimes(2)
  })

  it('uses Shanghai calendar boundaries with a fixed independent 28-day window', () => {
    const beforeMidnight = reportWindow(14, Date.parse('2026-11-13T15:59:59.999Z'))
    const midnight = reportWindow(14, Date.parse('2026-11-13T16:00:00.000Z'))
    expect(beforeMidnight.from).toBe('2026-10-30T16:00:00.000Z')
    expect(beforeMidnight.throughDate).toBe('2026-11-13')
    expect(midnight.from).toBe('2026-10-31T16:00:00.000Z')
    expect(midnight.throughDate).toBe('2026-11-14')
    expect(reportWindow(28, now).fromDate).toBe('2026-10-17')
  })

  it('only strengthens a label after all three sample gates, strictly below 70%', () => {
    const window = reportWindow(28, now)
    expect(buildExamInsights(Array.from({ length: 7 }, (_, i) => evidence(i)), window)[0].status).toBe('observe')
    expect(buildExamInsights(Array.from({ length: 8 }, (_, i) => evidence(i)), window)[0]).toMatchObject({ status: 'strengthen', numerator: 5, denominator: 8, familyCount: 3, sessionCount: 2 })
    expect(buildExamInsights(Array.from({ length: 10 }, (_, i) => evidence(i, i < 7)), window)[0].status).toBe('sufficient')
    expect(buildExamInsights(Array.from({ length: 8 }, (_, i) => ({ ...evidence(i), familyIds: ['one-family'] })), window)[0].status).toBe('observe')
    expect(buildExamInsights(Array.from({ length: 8 }, (_, i) => ({ ...evidence(i), attemptId: 'one-session' })), window)[0].status).toBe('observe')
  })

  it('never counts the same question again when its first attempt is outside the window', () => {
    const old = attempt('old', '2026-09-01T08:00:00Z')
    const current = attempt('current')
    const records = collectExamEvidence([current, old], new Map([['revision', revision()]]), [old, current].map(item => ({ attempt_id: item.id, family_id: 'family', seen_before: false, first_exposed_at: item.created_at })), reportWindow(28, now))
    expect(records.find(row => row.attemptId === 'old')?.exclusions).toContain('outside_window')
    expect(records.find(row => row.attemptId === 'current')?.exclusions).toContain('repeated_question')
    expect(records.filter(row => row.included)).toHaveLength(0)
  })

  it('distinguishes same-session exposure from earlier exposure, help and interruption', () => {
    const row = attempt('one')
    const revisions = new Map([['revision', revision()]])
    const exposure = { attempt_id: row.id, family_id: 'family', seen_before: false, first_exposed_at: row.created_at }
    expect(collectExamEvidence([row], revisions, [exposure], reportWindow(28, now))[0].included).toBe(true)
    expect(collectExamEvidence([row], revisions, [{ ...exposure, seen_before: true }], reportWindow(28, now))[0].exclusions).toContain('seen_material')
    expect(collectExamEvidence([row], revisions, [], reportWindow(28, now))[0].exclusions).toContain('missing_exposure')
    row.state.helpQuestionIds.push(questionId)
    row.state.sections.reading_writing.technicalInterruption = true
    expect(collectExamEvidence([row], revisions, [exposure], reportWindow(28, now))[0].exclusions).toEqual(expect.arrayContaining(['help', 'technical_interruption']))
  })

  it('returns source identifiers without reserved question text, material or saved answer', () => {
    const row = attempt('one')
    const records = collectExamEvidence([row], new Map([['revision', revision()]]), [], reportWindow(28, now))
    expect(JSON.stringify(records)).not.toContain('SYNTHETIC_PRIVATE_QUESTION')
    expect(JSON.stringify(records)).not.toContain('SYNTHETIC_RESERVED_MATERIAL')
    expect(JSON.stringify(records)).not.toContain('optionId')
    expect(records[0].questionId).toBe(questionId)
  })

  it('keeps pending manual work outside objective numerators and denominators', () => {
    const row = attempt('manual')
    const source = manualRevision()
    row.state.answers[questionId] = { type: 'writing', text: 'Synthetic saved response.' }
    row.state.results[questionId] = { questionId, outcome: 'pending', points: null, maxPoints: null }
    const records = collectExamEvidence([row], new Map([['revision', source]]), [], reportWindow(28, now))
    expect(records[0]).toMatchObject({ outcome: 'pending', included: false })
    expect(records[0].exclusions).toContain('not_objective')
    expect(buildExamInsights(records, reportWindow(28, now))).toEqual([])
  })
})
