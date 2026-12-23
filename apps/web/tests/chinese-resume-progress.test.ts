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
  currentWritingScope: (q: SpecialQuestion) => q,
  specialKindsForBook: () => ['character'],
  specialQuestionHeld: () => false,
  readSpecialCatalog: async () => ({}),
  buildSpecialBank: () => bank,
  resolveCharacterChoice: (q: SpecialQuestion) => q,
  specialProgress: (questions: SpecialQuestion[], done: number[]) => ({
    completed: done.length, total: questions.length,
  }),
}))

const bank: SpecialQuestion[] = [...'日月星辰'].map(char => ({
  key: char, answer: char, unit: 1, before: '', after: '', title: '练习', kind: 'character',
}))

it('只补旧题漏练的必写格，后来的辅助和待批不抵消正式判错', async () => {
  const question = { ...bank[0], key: 'g2a:poem:mei', kind: 'poem', answer: '墙角数枝梅' }
  const rows = [
    ['skipped', 'incorrect', 'skipped', 'skipped', 'skipped'],
    ['skipped', 'assisted', 'skipped', 'pending', 'skipped'],
  ].map((outcomes, index) => ({
    id: String(index), book: 'g2a', question, created_at: '2026-12-0' + (index + 1),
    cells: outcomes.map(outcome => ({ outcome })),
  }))
  const from = (table: string) => ({
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    returns: async () => ({ data: table === 'chinese_special_history' ? rows :
      rows.map(row => ({ id: row.id, in_round: false, submitted_at: row.created_at, saved: null })) }),
  })
  const db = { from, rpc: async () => ({ data: {} }) } as unknown as SupabaseClient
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

async function pause(skipPracticed: boolean) {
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
    if (name === 'advance_chinese_special_practice') return { data: { completed_indexes: [], next_row: null } }
    throw new Error(name)
  })
  const db = { from: () => dbQuery, rpc } as unknown as SupabaseClient
  const draft = { ...emptyWriting(question), version: crypto.randomUUID() }
  expect(await saveWritingDraft(db, 'child', { id, draft, base: null })).toEqual({ status: 'saved' })
  const patch = dbQuery.update.mock.calls[0][0]
  expect(Object.keys(patch)).toEqual(['writing_draft'])
  dbQuery.maybeSingle.mockResolvedValueOnce({ data: { ...row, ...patch } })
  const open = (overrides = {}) => startQuestion(db, 'child', {
    book: 'g2a', requestId: crypto.randomUUID(), units: [1], kinds: ['character'], skipPracticed,
    resumePending: true, ...overrides,
  })
  return { id, open, run, rpc, dbQuery, key: patch.writing_draft.scopeKey }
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

  it('does not reuse a different order or check bookmarks on a restart', async () => {
    const other = await pause(true)
    expect((await other.open({ order: 'kind' })).attempt).toBeNull()
    const fresh = await pause(true)
    await fresh.open({ restart: true })
    expect(fresh.dbQuery.order).not.toHaveBeenCalled()
  })
})
