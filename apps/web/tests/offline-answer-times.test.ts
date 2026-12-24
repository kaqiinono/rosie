import { beforeEach, expect, it, vi } from 'vitest'
import type { OfflineOperation, OfflineState } from '@/lib/offline/store'
import { syncOfflineQueue } from '@/lib/offline/sync'

const { rpc, read, savePlan, active, update } = vi.hoisted(() => ({
  rpc: vi.fn(), read: vi.fn(), savePlan: vi.fn(), active: vi.fn(), update: vi.fn(),
}))
vi.mock('@/lib/offline/store', () => ({
  getOfflineOwner: () => 'child', readOfflineState: read, updateOfflineState: update,
}))
vi.mock('@rosie/calc', () => ({ settleOfflineCalc: vi.fn() }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(),
  isActiveAccount: active,
  refreshSessionStore: vi.fn(),
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'child' } } } }) },
    rpc,
    from: () => ({
      select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      maybeSingle: async () => ({ data: { plan_data: [] } }),
    }),
  },
}))
vi.mock('@rosie/english/utils/saveConfiguredPlanProgress', () => ({
  validateConfiguredPlanAttempts: vi.fn(), saveConfiguredPlanProgress: savePlan,
}))

const before = '2026-12-12T15:59:50.000Z'
const after = '2026-12-12T16:00:05.000Z'
const day = '2026-12-12'
const word = { id: 'entry', word: 'cat', practiceSenseId: 'sense', unit: 'U', lesson: 'L', explanation: '猫' }
const english: Extract<OfflineOperation, { kind: 'english' }> = {
  kind: 'english', id: 'round', day, answers: ['cat', 'cat'], finishedAt: after,
  round: {
    id: 'round', day, planId: 'plan', name: 'words',
    questions: ['first', 'second'].map(id => ({ id, type: 'A' as const, word, prompt: '猫', answer: 'cat' })),
  },
}
const math: Extract<OfflineOperation, { kind: 'math' }> = {
  kind: 'math', id: 'operation', day, questionId: 'lesson12-q1', section: 'lesson',
  answer: '2', correct: true, planId: 'math-plan',
}

beforeEach(() => {
  vi.clearAllMocks()
  active.mockReturnValue(true)
  rpc.mockResolvedValue({ error: null })
})

function load(...queue: OfflineOperation[]) {
  read.mockResolvedValue({ queue, tasks: {} } satisfies OfflineState)
}

it('keeps the original queue if an account switch interrupts settlement', async () => {
  load({ ...english, round: { ...english.round, configured: true } }, math)
  rpc.mockImplementationOnce(async () => {
    active.mockReturnValue(false)
    return { error: null }
  })
  await syncOfflineQueue('child')
  expect(rpc).toHaveBeenCalledTimes(1)
  expect(savePlan).not.toHaveBeenCalled()
  expect(update).not.toHaveBeenCalled()
})

it('retains each question time across midnight and replays the identical receipt after failure', async () => {
  load({
    ...english, round: { ...english.round, configured: true },
    answeredAtByQuestion: { second: after, first: before },
  })
  rpc.mockRejectedValueOnce(new Error('offline'))
  expect(await syncOfflineQueue('child')).toBe('offline')
  expect(await syncOfflineQueue('child')).toBeUndefined()
  expect(rpc.mock.calls[1]).toStrictEqual(rpc.mock.calls[0])
  expect(rpc.mock.calls[1][1]).toMatchObject({
    p_day: day, p_operation: 'round',
    p_attempts: [{ id: 'first', answeredAt: before }, { id: 'second', answeredAt: after }],
  })
  expect(savePlan.mock.calls[0][3]).toMatchObject([
    { id: 'first', at: before, day }, { id: 'second', at: after, day: '2026-12-13' },
  ])
})

it('keeps legacy receipt payloads unchanged and never invents a time for a resumed old answer', async () => {
  const legacy = {
    wordEntryId: 'entry', targetId: 'sense', skill: 'meaning', correct: true, independent: true,
  }
  load(english)
  await syncOfflineQueue('child')
  expect(rpc.mock.calls[0][1].p_attempts).toStrictEqual([
    { id: 'first', ...legacy }, { id: 'second', ...legacy },
  ])
  load({ ...english, answeredAtByQuestion: { second: after } })
  await syncOfflineQueue('child')
  expect(rpc.mock.calls[1][1].p_attempts).toStrictEqual([
    { id: 'first', ...legacy }, { id: 'second', ...legacy, answeredAt: after },
  ])
})

it('restores old packs and queued receipts without granting spelling credit for a gap or guided answer', async () => {
  const { exchangeOfflineEnglishCodes } = await vi.importActual<typeof import('@/lib/offline/store')>('@/lib/offline/store')
  const round = {
    ...english.round, configured: true,
    questions: [
      { id: 'gap', type: 'E', word, prompt: '猫', answer: 'cat', mask: 'c_t', options: ['a', 'o'], spellingLevel: 2 },
      { id: 'passage', type: 'D', word, prompt: 'my ___', answer: 'cat', choices: ['cat', 'dog'] },
      { id: 'guided', type: 'C', word: { ...word, spellingGroupId: 'spelling' }, prompt: '猫', answer: 'cat', spellingLevel: 4 },
    ],
  }
  // Stored question discriminants predate the runtime D/E change.
  const stored = {
    pack: { day, savedAt: before, cards: [], english: round }, tasks: {},
    queue: [{ ...english, round, answers: ['cat', 'cat', 'cat'], answeredAtByQuestion: { gap: before, passage: after } }],
  } as unknown as OfflineState
  const restored = exchangeOfflineEnglishCodes(stored)
  expect(restored.pack?.english?.questions).toMatchObject([
    { type: 'D', mask: 'c_t' }, { type: 'E', choices: ['cat', 'dog'] }, { type: 'C' },
  ])
  expect(exchangeOfflineEnglishCodes(restored)).toStrictEqual(stored)
  load(...restored.queue)
  expect(await syncOfflineQueue('child')).toBeUndefined()
  expect(rpc.mock.calls[0][1].p_attempts).toMatchObject([
    { id: 'passage', skill: 'usage', answeredAt: after }, { id: 'guided', skill: 'spelling', independent: false },
  ])
  expect(savePlan.mock.calls[0][3]).toMatchObject([
    { id: 'gap', task: 'D', spellingLevel: 2, at: before }, { id: 'passage', task: 'E', at: after },
    { id: 'guided', task: 'C', spellingLevel: 4, independent: false },
  ])
})

it('passes the math submission timestamp separately from the assigned day', async () => {
  load(math, { ...math, id: 'new', answeredAt: after })
  await syncOfflineQueue('child')
  expect(rpc.mock.calls[0][1]).toMatchObject({ p_day: day, p_answered_at: null })
  expect(rpc.mock.calls[1][1]).toMatchObject({ p_day: day, p_answered_at: after })
})
