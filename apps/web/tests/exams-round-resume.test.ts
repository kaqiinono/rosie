// @vitest-environment node

import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createExamAttempt } from '../src/lib/exams/attempts'
import { listUnlistedAttempts } from '../src/lib/exams/unlistedAttempts'
import { followSupersededExamRevision } from '../src/lib/exams/repository'

vi.mock('@/lib/api-auth', () => ({}))
vi.mock('@/lib/exams/media', () => ({ withSharedExamMedia: (_db: unknown, draft: unknown) => draft }))
vi.mock('@/lib/exams/repository', () => ({ followSupersededExamRevision: vi.fn(async (_db: unknown, id: string) => id) }))
vi.mock('@rosie/exams/validation', () => ({ validateExamDraft: (value: unknown) => ({ ok: true, value }) }))

const owner = '11111111-1111-4111-8111-111111111111'
const first = '22222222-2222-4222-8222-222222222222'
const second = '33333333-3333-4333-8333-333333333333'
const requestId = '44444444-4444-4444-8444-444444444444'
const start = { requestId, contentRevisionId: 'paper', mode: 'practice', groupId: 'group' }
const now = '2026-12-12T08:00:00.000Z'

function fixture({ receipt = first as string | null, current = second, submitted = false, revision = 'paper', mock = false } = {}) {
  const draft = { contentSet: { purpose: 'training' }, content: { id: revision, mediaSlots: [], groups: [{ id: 'group', sectionId: 'reading' }] } }
  const result = (id: string) => ({ serverNow: now, draft, attempt: { id, userId: owner, version: 'v1', contentRevisionId: revision,
    state: { schemaVersion: 1, mode: mock ? 'mock' : 'practice', groupIds: ['group'], currentSectionId: null } } })
  const rpc = vi.fn(async (name: string, args: Record<string, string>) => {
    if (name === 'find_exam_attempt_request') return { data: receipt ? { attemptId: receipt } : null }
    if (name === 'read_exam_attempt') return { data: result(args.p_id) }
    if (name === 'read_exam_publication') return { data: { status: 'published', version: 'v1', draft } }
    if (name === 'create_exam_attempt') return { data: result(second) }
    if (name === 'exam_sentence_annotations_ready' || name === 'exam_handwriting_ready') return { data: true }
    throw new Error('Unexpected RPC ' + name)
  })
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), range: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    data: [{ id: current, created_at: now, content_revision_id: revision, groupId: mock ? undefined : 'group',
      sections: { reading: { status: submitted ? 'submitted' : 'active' } },
      answers: { question: { type: 'single_choice', optionId: 'A' } } }],
  }
  const from = vi.fn(() => query)
  return { db: { rpc, from } as unknown as SupabaseClient, rpc, from, query }
}

describe('owner-scoped exam round navigation', () => {
  it('opens the newer practice round when another device reuses the first creation receipt', async () => {
    const { db, rpc, query } = fixture()
    expect((await createExamAttempt(db, owner, start)).attempt.id).toBe(second)
    expect(query.eq).toHaveBeenCalledWith('user_id', owner)
    expect(query.in).toHaveBeenCalledWith('state->groupIds->>0', ['group'])
    expect(query.is).toHaveBeenCalledWith('transfer', null)
    expect(query.select.mock.calls[0][0]).toContain('transfer:exam_word_review_transfers()')
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain('create_exam_attempt')
  })

  it('never creates another mock from an old restart button, including a replayed restart', async () => {
    for (const receipt of [null, second]) {
      const { db, rpc } = fixture({ receipt, mock: true })
      const result = await createExamAttempt(db, owner, { requestId, contentRevisionId: 'paper', mode: 'mock', restartOf: first })
      expect(result.attempt.id).toBe(second)
      expect(rpc.mock.calls.map(([name]) => name)).not.toContain('create_exam_attempt')
    }
  })

  it('resolves the actual revision of a reissued paper when replaying an old receipt', async () => {
    const { db, query } = fixture({ revision: 'reissued' })
    expect((await createExamAttempt(db, owner, start)).attempt.id).toBe(second)
    expect(query.in).toHaveBeenCalledWith('content_revision_id', ['reissued'])
  })

  it('follows a submitted withdrawn round to the active replacement without replaying the old ID', async () => {
    const { db, rpc, from, query } = fixture({ current: first, submitted: true })
    const replacement = fixture({ revision: 'reissued' })
    from.mockReturnValueOnce(query).mockReturnValueOnce(replacement.query)
    vi.mocked(followSupersededExamRevision).mockResolvedValueOnce('reissued')
    expect((await createExamAttempt(db, owner, start)).attempt.id).toBe(second)
    expect(replacement.query.in).toHaveBeenCalledWith('content_revision_id', ['reissued'])
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain('create_exam_attempt')
  })

  it('opens a saved attempt on its original revision before following a replacement publication', async () => {
    const { db, rpc } = fixture({ receipt: null })
    expect((await createExamAttempt(db, owner, start)).attempt.id).toBe(second)
    expect(rpc.mock.calls.map(([name]) => name)).not.toContain('read_exam_publication')
  })

  it('starts a new round only for an explicit restart of the latest submitted attempt', async () => {
    const { db, rpc } = fixture({ receipt: null, current: first, submitted: true })
    expect((await createExamAttempt(db, owner, start)).attempt.id).toBe(first)
    expect((await createExamAttempt(db, owner, { ...start, restartOf: first })).attempt.id).toBe(second)
    expect(rpc.mock.calls.filter(([name]) => name === 'create_exam_attempt')).toHaveLength(1)
  })

  it('replays a word-transfer receipt without resolving a normal practice round', async () => {
    const { db, from } = fixture()
    expect((await createExamAttempt(db, owner, { ...start, wordReviewBatchId: second })).attempt.id).toBe(first)
    expect(from).not.toHaveBeenCalled()
  })

  it('paginates past submitted history and returns only original unfinished paper metadata', async () => {
    const paper = { title: 'Synthetic', revision: 1 }
    const completed = { id: first, mode: 'mock', updated_at: now, paper, sections: { reading: { status: 'submitted' } } }
    const partial = { ...completed, id: second, sections: { ...completed.sections, listening: { status: 'interrupted' } } }
    const query = {
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(), data: [completed],
      gt: vi.fn((_key: string, after: string) => ({ data: after === first ? [partial] : [] })),
    }
    const transfer = { ...query, data: [{ ...partial, id: requestId, mode: 'practice' }] }
    const db = { from: vi.fn().mockReturnValueOnce(query).mockReturnValueOnce(transfer).mockReturnValue(query) } as unknown as SupabaseClient
    expect(await listUnlistedAttempts(db, owner)).toEqual([
      { id: second, mode: 'mock', updatedAt: now, ...paper, transfer: false },
      { id: requestId, mode: 'practice', updatedAt: now, ...paper, transfer: true },
    ])
    expect(query.eq).toHaveBeenCalledWith('user_id', owner)
    expect(query.eq).toHaveBeenCalledWith('paper.status', 'withdrawn')
    expect(query.is).toHaveBeenCalledWith('transfer', null)
    expect(transfer.eq).toHaveBeenCalledWith('transfer.user_id', owner)
    expect(query.select.mock.calls[0][0]).not.toMatch(/answers|solutions|annotations/)
  })
})
