import type { SupabaseClient } from '@supabase/supabase-js'
import { expect, it, vi } from 'vitest'
import { verifyTeachingSessionEvidence } from '../../../packages/ai/src/server/teaching-verification'

const since = '2026-12-13T03:00:00.000Z'
const sessionId = 'dc9954d9-5882-4dbe-b279-8f278f29bc4d'

function fixture(contentRef: string, responses: unknown[] = [], matchingEntries: { id: string }[] = []) {
  const session = { id: sessionId, content_ref: contentRef, created_at: since, updated_at: since, state: {} }
  const chain = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
    gt: vi.fn().mockReturnThis(), gte: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    data: matchingEntries,
    maybeSingle: vi.fn()
      .mockResolvedValueOnce({ data: session })
      .mockImplementation(async () => ({ data: responses.shift() ?? null })),
  }
  const from = vi.fn(() => chain)
  const db = { from } as unknown as SupabaseClient
  return { chain, from, result: verifyTeachingSessionEvidence(db, 'child', sessionId) }
}

it('does not accept a recent edit of an old correct total as a new answer', async () => {
  const { result, from, chain } = fixture('chinese_char_entries:春')
  expect(await result).toMatchObject({ verified: false, reason: 'no_new_evidence' })
  expect(from).toHaveBeenCalledWith('learning_correct_evidence')
  expect(from).not.toHaveBeenCalledWith('chinese_char_mastery')
  expect(chain.eq).toHaveBeenCalledWith('target', '春')
  expect(chain.eq).toHaveBeenCalledWith('user_id', 'child')
  expect(chain.gt).toHaveBeenCalledWith('answered_at', since)
  expect(chain.gt).not.toHaveBeenCalledWith('recorded_at', since)
  expect(chain.update).not.toHaveBeenCalled()
})

it('ignores a math submission synced later without a newer answer', async () => {
  const { result, from, chain } = fixture('math:problem:q1')
  expect(await result).toMatchObject({ verified: false, reason: 'no_new_evidence' })
  expect(from).toHaveBeenCalledWith('math_practice_attempts')
  expect(chain.eq).toHaveBeenCalledWith('problem_id', 'q1')
  expect(chain.eq).toHaveBeenCalledWith('status', 'completed')
  expect(chain.eq).toHaveBeenCalledWith('correct', true)
  expect(chain.gt).toHaveBeenCalledWith('answered_at', since)
  expect(chain.gte).not.toHaveBeenCalledWith('attempted_at', since)
  expect(chain.update).not.toHaveBeenCalled()
})

it('uses the original answer timestamp for shared and legacy vocabulary', async () => {
  const { result, chain } = fixture('word_entries:entry', [null, { unit: 'U', lesson: 'L', word: 'apple' }, null])
  expect(await result).toMatchObject({ verified: false })
  expect(chain.eq).toHaveBeenCalledWith('target', 'U::L::apple')
  expect(chain.gt.mock.calls).toEqual([['answered_at', since], ['answered_at', since]])
  expect(chain.update).not.toHaveBeenCalled()
})

it('does not credit a legacy word key shared by multiple stages', async () => {
  const { result, chain } = fixture('word_entries:entry', [
    null, { unit: 'U', lesson: 'L', word: 'apple' }, { answered_at: '2026-12-13T03:01:00.000Z' },
  ], [{ id: 'entry' }, { id: 'another-stage' }])
  expect(await result).toMatchObject({ verified: false })
  expect(chain.limit).toHaveBeenCalledWith(2)
  expect(chain.update).not.toHaveBeenCalled()
})

it('completes a session on a later independent vocabulary answer without legacy lookup', async () => {
  const { result, from, chain } = fixture('word_entries:entry', [
    { answered_at: '2026-12-13T03:04:05.000Z' }, { id: sessionId },
    { id: sessionId, status: 'completed', created_at: since },
  ])
  expect(await result).toMatchObject({ verified: true, session: { status: 'completed' } })
  expect(from).not.toHaveBeenCalledWith('word_entries')
  expect(chain.eq).toHaveBeenCalledWith('updated_at', since)
  expect(chain.update).toHaveBeenCalledTimes(1)
})

it('requires a scored correct answer on a lesson started after teaching', async () => {
  const { result, chain } = fixture('chinese_lessons:g2a::lesson1')
  expect(await result).toMatchObject({ verified: false })
  expect(chain.gt).toHaveBeenCalledWith('correct', 0)
  expect(chain.gte).toHaveBeenCalledWith('started_at', since)
  expect(chain.update).not.toHaveBeenCalled()
})
