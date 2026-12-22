import { expect, it, vi } from 'vitest'
import {
  loadAdaptivePracticeLogs,
  saveAdaptivePracticeLog,
  settleAdaptivePracticeRound,
  type SaveAdaptivePracticeLogArgs,
} from '@rosie/english/utils/adaptivePlanPracticeLog'

const { rpc, from } = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn() }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(), supabase: { rpc, from },
}))

const day = '2026-12-22'
const wordKey = 'U1::L1::tour'
const row = {
  wordKey, planId: 'plan', userId: 'learner', status: 'LEARNING' as const, boxIndex: 3,
  targetBox: null, streakWrong: 0, nextReviewDate: null, introducedOn: null,
}
const base = { phase: 'step1_review' as const, wordKey, correct: true }
const args: SaveAdaptivePracticeLogArgs = {
  sessionId: 'session', planId: row.planId, userId: row.userId, practiceDate: day, mode: 'normal',
  startedAt: day, finishedAt: day, newWordCount: 0, reviewWordCount: 1, starsEarned: 0,
  beforeRows: [row], afterRows: [row],
  outcomes: [
    { ...base, quizType: 'D', spellingLevel: 2 },
    { ...base, quizType: 'E', correct: false, auxiliary: true },
    { ...base, quizType: 'F', auxiliary: true },
    { ...base, quizType: 'C', spellingLevel: 4, plannedSpelling: true },
    { ...base, quizType: 'C', spellingLevel: 6 },
  ],
}

it('preserves old history codes and marks planned spelling as guided for shared evidence', async () => {
  rpc.mockResolvedValueOnce({ data: {}, error: null })
  await settleAdaptivePracticeRound({
    ...args, progressUpdates: [], masteryPatches: [], newGoal: 0, reviewGoal: 1, allDone: false,
  })
  const { p_session, p_word_logs } = rpc.mock.calls[0][1]
  expect(p_session).toMatchObject({ question_count: 5, correct_count: 4 })
  expect(p_word_logs[0].outcomes).toMatchObject([
    { quizType: 'E', spellingLevel: 2 },
    { quizType: 'D', correct: false, auxiliary: true },
    { quizType: 'F', auxiliary: true },
    { quizType: 'C', spellingLevel: 4, plannedSpelling: true, usedHelp: true },
    { quizType: 'C', spellingLevel: 6, usedHelp: false },
  ])

  const upsert = vi.fn().mockResolvedValue({ error: null })
  from.mockReturnValue({ upsert })
  await saveAdaptivePracticeLog(args)
  const rows = upsert.mock.calls[1][0]
  expect(rows[0].outcomes).toEqual(p_word_logs[0].outcomes)
  rows[0].outcomes.push({ quizType: 'unknown' }, { quizType: null })
  const order = vi.fn()
    .mockResolvedValueOnce({ data: [p_session] })
    .mockResolvedValueOnce({ data: rows })
  from.mockReturnValue({
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), order,
  })
  const [session] = await loadAdaptivePracticeLogs(row.userId, row.planId)
  expect(session.words[0].outcomes.map(answer => answer.quizType)).toEqual(['D', 'E', 'F', 'C', 'C', null, null])
  expect(session.words[0].outcomes[3]).toMatchObject({ plannedSpelling: true, spellingLevel: 4, usedHelp: true })
})
