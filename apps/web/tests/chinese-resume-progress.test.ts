import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { readFormalHistory, saveWritingDraft, startQuestion } from '../src/lib/chinese-special-practice'
import { emptyWriting } from '../../../packages/chinese/src/special/writingDraft'
import type { SpecialQuestion } from '../../../packages/chinese/src/special/bank'

vi.mock('../src/lib/handwriting-vision', () => ({}))
vi.mock('../src/lib/parent-pin', () => ({}))
vi.mock('../src/lib/rate-limit', () => ({}))
vi.mock('@rosie/chinese/special-bank', async () => ({
  ...await import('../../../packages/chinese/src/special/writingDraft'),
  ...await import('../../../packages/chinese/src/special/retryQuestions'),
  currentWritingScope: (q: SpecialQuestion) => q,
  specialKindsForBook: () => ['character'],
  specialQuestionHeld: () => false,
  readSpecialCatalog: async () => ({}),
  buildSpecialBank: () => bank,
  sharedReviewIds: (q: SpecialQuestion) => ['review-' + q.key],
  resolveCharacterChoice: (q: SpecialQuestion) => q,
  specialProgress: (questions: SpecialQuestion[], done: number[]) => ({
    completed: done.length, total: questions.length,
  }),
}))

const bank: SpecialQuestion[] = [...'日月星辰'].map(char => ({
  key: char, answer: char, unit: 1, before: '', after: '', title: '练习', kind: 'character',
}))

type ReviewProgress = { practiced?: Record<string, boolean>; results?: Record<string, string> }

function reviewQuery(data: ReviewProgress | null) {
  return {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data }),
  }
}

function historyDb(rows: { id: string; created_at: string; cells: unknown }[], progress: ReviewProgress | null = null) {
  const review = reviewQuery(progress)
  const from = (table: string) => table === 'chinese_final_review' ? review : {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    returns: async () => ({ data: table === 'chinese_special_history' ? rows :
      rows.map(row => ({ id: row.id, in_round: !row.cells, submitted_at: row.cells ? row.created_at : null, saved: null })) }),
  }
  return { from, rpc: async () => ({ data: {} }) } as unknown as SupabaseClient
}

it('只补旧题漏练的必写格，后来的辅助和待批不抵消正式判错', async () => {
  const question = { ...bank[0], key: 'g2a:poem:mei', kind: 'poem', answer: '墙角数枝梅' }
  const rows = [
    ['skipped', 'incorrect', 'skipped', 'skipped', 'skipped'],
    ['skipped', 'assisted', 'skipped', 'pending', 'skipped'],
  ].map((outcomes, index) => ({
    id: String(index), book: 'g2a', question, created_at: '2026-12-0' + (index + 1),
    cells: outcomes.map(outcome => ({ outcome })),
  }))
  const db = historyDb(rows)
  expect(await readFormalHistory(db, 'child')).toMatchObject({
    completed: 1, pendingCount: 1, mistakes: [{ id: '0', indices: [1] }], missed: [{ id: '1', indices: [2] }],
  })
  rows[1].cells[1].outcome = 'correct'
  rows[1].cells[2].outcome = 'correct'
  rows[1].cells[3].outcome = 'incorrect'
  expect(await readFormalHistory(db, 'child')).toMatchObject({
    pendingCount: 0, mistakes: [{ id: '1', indices: [3] }], missed: [],
  })
})

it('必写格全部独立完成才共享已练状态，选写格可跳过', async () => {
  const rows = [
    ['correct', 'incorrect'], ['pending', 'practice'], ['correct', 'skipped'],
    ['correct', 'assisted'], ['correct', 'unanswered'], ['correct'], ['skipped', 'skipped'],
    ['correct', 'skipped'],
  ].map((outcomes, index) => ({
    id: String(index), book: 'g2a', created_at: '2026-12-01',
    question: { ...bank[0], key: String(index), kind: 'word', scopeSkipPracticed: true,
      answer: index === 7 ? '海湾' : '日月' },
    cells: outcomes.map(outcome => ({ outcome })),
  }))
  const result = await readFormalHistory(historyDb(rows), 'child')
  expect(result.sharedIds.sort()).toEqual(['review-0', 'review-1', 'review-7'])
  expect(result.pendingCount).toBe(1)
  expect(result.mistakes).toMatchObject([{ id: '0', indices: [1] }])
})

it('已由自测完成的预留题不再优先续练，也不计为正式提交', async () => {
  const rows = bank.slice(0, 2).map((question, index) => ({
    id: String(index), created_at: '2026-12-0' + (index + 1), book: 'g2a', question, cells: null,
  }))
  const db = historyDb(rows, { practiced: { 'review-月': true } })
  expect(await readFormalHistory(db, 'child')).toMatchObject({ resumeId: '0', completed: 0, sharedIds: [] })
})

async function pause(skipPracticed: boolean, progress: ReviewProgress | null = null) {
  const id = crypto.randomUUID()
  const pass = crypto.randomUUID()
  const question = { ...bank[2], scopeUnits: [1], scopeKinds: ['character'], scopeOrder: 'lesson',
    scopeSkipPracticed: skipPracticed, scopePass: skipPracticed ? undefined : pass }
  const row = { id, question, cells: null, version: null, book: 'g2a', writing_draft: null }
  const dbQuery = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValueOnce({ data: row }).mockResolvedValueOnce({ data: { id } })
      .mockResolvedValueOnce({ data: null }),
  }
  const run = { latest: pass, done: [0, 1] }
  const rpc = vi.fn(async (name: string) => {
    if (name === 'chinese_review_holds') return { data: {} }
    if (name === 'chinese_special_latest_pass') return { data: run.latest }
    if (name === 'chinese_special_scope_indexes') return { data: run.done }
    if (name === 'advance_chinese_special_practice') return { data: { completed_indexes: run.done, next_row: null } }
    throw new Error(name)
  })
  const review = reviewQuery(progress)
  const db = { from: (table: string) => table === 'chinese_final_review' ? review : dbQuery, rpc } as unknown as SupabaseClient
  const draft = { ...emptyWriting(question), version: crypto.randomUUID() }
  expect(await saveWritingDraft(db, 'child', { id, draft, base: null })).toEqual({ status: 'saved' })
  const patch = dbQuery.update.mock.calls[0][0]
  expect(Object.keys(patch)).toEqual(['writing_draft'])
  dbQuery.maybeSingle.mockResolvedValueOnce({ data: { ...row, ...patch } })
  const open = (overrides = {}) => startQuestion(db, 'child', {
    book: 'g2a', requestId: crypto.randomUUID(), units: [1], kinds: ['character'], skipPracticed,
    resumePending: true, ...overrides,
  })
  return { id, open, run, rpc, dbQuery, review, key: patch.writing_draft.scopeKey }
}

describe('专项计划进度续练', () => {
  it.each([true, false])('resumes on question 3 with only 2 completed, skipPracticed=%s', async skip => {
    const { open, id, dbQuery, key } = await pause(skip)
    const { attempt } = await open()
    expect(dbQuery.eq).toHaveBeenCalledWith('writing_draft->>scopeKey', key)
    expect(attempt).toMatchObject({ id, cells: null, question: { key: '星' }, progress: { completed: 2, total: 4 } })
  })

  it('ignores a bookmark from a previous pass', async () => {
    const { open, run } = await pause(false)
    run.latest = crypto.randomUUID()
    expect((await open()).attempt).toBeNull()
  })

  it('does not replay a question already counted on another device', async () => {
    const { open, run } = await pause(true)
    run.done.push(2)
    expect((await open()).attempt).toBeNull()
  })

  it('跳过已自测的题，把过滤后的完成位置还原到原题库再判断暂存题', async () => {
    const { open, rpc, review } = await pause(true, { practiced: { 'review-日': true, 'review-月': false } })
    // 过滤「日」后，已交位置 0、1 对应「月、星」，不能再恢复「星」。
    expect(await open()).toMatchObject({ attempt: null, progress: { completed: 3, total: 4 } })
    expect(review.select).toHaveBeenCalledWith('practiced,results')
    expect(review.eq).toHaveBeenCalledWith('user_id', 'child')
    expect(review.eq).toHaveBeenCalledWith('book', 'g2a')
    expect(rpc).toHaveBeenCalledWith('advance_chinese_special_practice', expect.objectContaining({
      p_keys: ['月', '星', '辰'], p_candidates: bank.slice(1),
    }))
  })

  it('自测错题同样算已练，关闭跳过时不读取自测记录', async () => {
    const progress = { results: { 'ex-review-星': 'wrong' } }
    const skip = await pause(true, progress)
    expect((await skip.open()).attempt).toBeNull()
    expect(skip.rpc).toHaveBeenCalledWith('advance_chinese_special_practice', expect.objectContaining({
      p_keys: ['日', '月', '辰'], p_candidates: [bank[0], bank[1], bank[3]],
    }))
    const repeat = await pause(false, progress)
    expect((await repeat.open()).attempt?.id).toBe(repeat.id)
    expect(repeat.review.select).not.toHaveBeenCalled()
  })

  it('does not reuse a different order or check bookmarks on a restart', async () => {
    const other = await pause(true)
    expect((await other.open({ order: 'kind' })).attempt).toBeNull()
    const fresh = await pause(true)
    await fresh.open({ restart: true })
    expect(fresh.dbQuery.order).not.toHaveBeenCalled()
  })
})
