import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WordEntry } from '@rosie/core'
import AdaptivePlanSession from '@rosie/english/components/words/AdaptivePlanSession'
import { ADAPTIVE_PLAN_DEFAULTS } from '@rosie/english/utils/adaptivePlanDefaults'
import type { AdaptivePlanWordProgress, AdaptiveWordPlan } from '@rosie/english/utils/adaptivePlanTypes'
import { wordKey } from '@rosie/english/utils/english-helpers'
import { settleAdaptivePracticeRound } from '@rosie/english/utils/adaptivePlanPracticeLog'

const learner = { id: 'learner' }
const plan: AdaptiveWordPlan = {
  ...ADAPTIVE_PLAN_DEFAULTS,
  id: 'plan', userId: learner.id, title: 'Test plan', status: 'active', mode: 'normal',
  scope: { spellingMode: 'smart' }, createdAt: '2026-01-01', updatedAt: '2026-01-01',
  stats: { bossFailStreak: 0, bossQuestionTier: 1, everActivatedCount: 1, totalActivatedCount: 1, lastBossActivatedCount: 0 },
}
const entry: WordEntry = {
  unit: 'U5', lesson: 'L3', word: 'tour', explanation: 'a short visit', ipa: '/tʊr/',
  example: 'We took a tour of the city.', id: 'entry', spellingGroupId: 'group', practiceSenseId: 'sense',
}
const vocab = [entry, ...['walk', 'run', 'trip'].map(word => ({
  word, explanation: 'definition of ' + word, unit: 'U5', lesson: 'L3',
}))]
const loadProgress = vi.fn<() => Promise<AdaptivePlanWordProgress[]>>()
const planStore = {
  plans: [plan], isLoading: false, loadProgress, saveProgressBatch: vi.fn(),
  updatePlan: vi.fn(), completePlanIfEligible: vi.fn(),
}

vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(),
  useAuth: () => ({ user: learner }),
  useImmersive: () => ({ isImmersive: true, setIsImmersive: vi.fn() }),
  usePracticePendingLifecycle: () => ({ flushCloudNow: vi.fn() }),
}))
vi.mock('@rosie/rewards', async original => ({
  ...await original<typeof import('@rosie/rewards')>(),
  useStarHud: () => ({ awardStars: async () => true, session: { red: 0 } }),
  StarProgressBar: () => null,
}))
vi.mock('@rosie/english/WordsContext', () => ({ useWordsContext: () => ({ vocab, masteryMap: {} }) }))
vi.mock('@rosie/english/hooks/useAdaptiveWordPlan', () => ({ useAdaptiveWordPlan: () => planStore }))
vi.mock('@rosie/english/hooks/useWeeklyPlan', () => ({ useWeeklyPlan: () => ({ weeklyPlan: null }) }))
vi.mock('@rosie/english/hooks/useWordMastery', () => ({
  wordMasteryStore: { patchSessionData: vi.fn(), refreshInBackground: vi.fn() },
}))
vi.mock('@rosie/english/utils/adaptivePlanSessionSnapshot', async original => {
  const snapshots = await original<typeof import('@rosie/english/utils/adaptivePlanSessionSnapshot')>()
  return {
    ...snapshots,
    resolveAdaptiveSessionSnapshot: async (owner: string, id: string) =>
      snapshots.readAdaptiveSessionSnapshot(owner, id),
    clearAdaptivePendingEverywhere: vi.fn(),
  }
})
vi.mock('@rosie/english/utils/adaptivePlanPracticeLog', () => ({ settleAdaptivePracticeRound: vi.fn() }))
vi.mock('@rosie/english/components/words/StudyPhase', () => ({
  default: ({ onComplete }: { onComplete: () => void }) => <button onClick={onComplete}>Start quiz</button>,
}))

// Keep the actual question views, retry handling, runner and settlement. Drive
// spelling by submitting a whole answer instead of clicking the shuffled tiles.
vi.mock('@rosie/english/components/words/SpellTiles', () => ({
  default: ({ onSubmit, word, spellingLevel, letterGap }: {
    onSubmit: (answer: string) => void; word: string; spellingLevel: number; letterGap?: { mask: string }
  }) => <>
    <button onClick={() => onSubmit(word)}>{letterGap ? 'D' : 'C'}{spellingLevel}</button>
    <button onClick={() => onSubmit('taur')}>Miss</button>
  </>,
}))

// Let the mocked progress and snapshot promises settle and flush auto-start
// before querying controls in the study view or a restored question.
async function renderSession() {
  await act(async () => {
    render(<AdaptivePlanSession planId={plan.id} autoStart onBack={vi.fn()} />)
  })
}

async function start(stage: number | 'boss') {
  loadProgress.mockResolvedValue([{
    wordKey: wordKey(entry), planId: plan.id, userId: learner.id,
    status: stage === 'boss' ? 'LEARNING_PENDING' : 'LEARNING', boxIndex: stage === 'boss' ? 5 : stage,
    introducedOn: '2026-01-01', nextReviewDate: null, targetBox: null, streakWrong: 0,
  }])
  const user = userEvent.setup()
  await renderSession()
  await user.click(screen.getByRole('button', { name: 'Start quiz' }))
  return user
}

async function settlement() {
  await waitFor(() => expect(settleAdaptivePracticeRound).toHaveBeenCalledTimes(1))
  return vi.mocked(settleAdaptivePracticeRound).mock.calls[0][0]
}

beforeEach(() => {
  localStorage.clear()
  vi.clearAllMocks()
})

describe('adaptive plan practice', () => {
  it('practises recognition and the first phonics gap in stage 2', async () => {
    const user = await start(2)
    await user.click(await screen.findByRole('button', { name: /tour$/i }))
    await user.click(await screen.findByRole('button', { name: 'D1' }))
    const saved = await settlement()
    expect(saved.outcomes.map(result => result.quizType)).toEqual(['A', 'D'])
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 3 }])
  })

  it.each([[3, 2, 4], [4, 3, 5]])('advances stage %i after two planned answers without adding another dictation', async (box, gap, spelling) => {
    const user = await start(box)
    await user.click(await screen.findByRole('button', { name: 'D' + gap }))
    await user.click(await screen.findByRole('button', { name: 'C' + spelling }))
    const saved = await settlement()
    expect(saved.outcomes).toMatchObject([
      { quizType: 'D', correct: true },
      { quizType: 'C', correct: true, plannedSpelling: true, evidence: { independent: false } },
    ])
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: box + 1, streakWrong: 0 }])
    expect(saved.masteryPatches).toEqual([])
  })

  it('keeps a corrected gap at its stage even when the subsequent spelling is correct', async () => {
    const user = await start(3)
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await user.click(await screen.findByRole('button', { name: 'D2' }))
    await user.click(await screen.findByRole('button', { name: 'C4' }))
    const saved = await settlement()
    expect(saved.outcomes[0]).toMatchObject({ quizType: 'D', usedRetry: true, correct: true })
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 3, streakWrong: 1 }])
  })

  it.each([1, 5])('logs a missed extension without blocking the core task at stage %i', async stage => {
    const user = await start(stage)
    if (stage === 1) await user.click(await screen.findByRole('button', { name: /a short visit/ }))
    const choices = await screen.findByRole('group', { name: '扩展填空选项' })
    const wrong = within(choices).getAllByRole('button').filter(button => button.textContent !== entry.word)
    await user.click(wrong[0])
    await user.click(wrong[1])
    await user.click(await screen.findByRole('button', { name: '下一题 →' }))
    if (stage === 5) await user.click(await screen.findByRole('button', { name: 'C6' }))
    const saved = await settlement()
    expect(saved.outcomes.map(result => result.quizType)).toEqual(stage === 1 ? ['B', 'F'] : ['F', 'C'])
    expect(saved.outcomes.find(result => result.quizType === 'F')).toMatchObject({
      correct: false, evidence: { skill: 'usage' },
    })
    expect(saved.progressUpdates).toMatchObject(stage === 1
      ? [{ status: 'LEARNING', boxIndex: 2, streakWrong: 0 }]
      : [{ status: 'LEARNING_PENDING', boxIndex: 5, targetBox: null }])
  })

  it('restores an interrupted correction without granting a fresh first attempt', async () => {
    const user = await start(3)
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await screen.findByText(/补齐红色空格/)
    cleanup()
    await renderSession()
    await screen.findByText(/补齐红色空格/)
    await user.click(await screen.findByRole('button', { name: 'D2' }))
    await user.click(await screen.findByRole('button', { name: 'C4' }))
    const saved = await settlement()
    expect(saved.outcomes).toHaveLength(2)
    expect(saved.outcomes[0]).toMatchObject({ quizType: 'D', correct: true, usedRetry: true })
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 3, streakWrong: 1 }])
  })

  it('restores the answer card after a second gap error without scoring it twice', async () => {
    const user = await start(3)
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await screen.findByText('正确答案')
    cleanup()
    await renderSession()
    await screen.findByText('正确答案')
    await user.click(await screen.findByRole('button', { name: '下一题 →' }))
    await user.click(await screen.findByRole('button', { name: 'C4' }))
    const saved = await settlement()
    expect(saved.outcomes.map(item => item.correct)).toEqual([false, true])
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 3, streakWrong: 1 }])
  })

  it('interleaves new words and reviews in one sequence with dictation last', async () => {
    loadProgress.mockResolvedValue(vocab.slice(0, 2).map((item, index) => ({
      wordKey: wordKey(item), planId: plan.id, userId: learner.id, streakWrong: 0, nextReviewDate: null,
      status: index ? 'NOT_STARTED' : 'LEARNING', boxIndex: index ? null : 3, targetBox: null,
      introducedOn: index ? null : '2026-01-01',
    })))
    const user = userEvent.setup()
    await renderSession()
    await user.click(screen.getByRole('button', { name: 'Start quiz' }))
    await user.click(await screen.findByRole('button', { name: 'D2' }))
    await user.click(await screen.findByRole('button', { name: /definition of walk/ }))
    await user.click(await screen.findByRole('button', { name: 'C4' }))
    const saved = await settlement()
    expect(saved.outcomes).toHaveLength(3)
    expect(saved.outcomes.filter(item => item.phase === 'step1_review').map(item => item.quizType)).toEqual(['D', 'C'])
    expect(saved.outcomes.filter(item => item.phase === 'step3_final').map(item => item.quizType)).toEqual(['B'])
    expect(saved.progressUpdates.map(item => item.boxIndex).sort()).toEqual([2, 4])
  })

  it('graduates on independent Boss spelling without adding a context task', async () => {
    const user = await start('boss')
    await user.click(await screen.findByRole('button', { name: 'C6' }))
    const saved = await settlement()
    expect(saved.bossPassed).toBe(true)
    expect(saved.outcomes).toMatchObject([
      { quizType: 'C', correct: true, evidence: { skill: 'spelling', independent: true } },
    ])
    expect(saved.progressUpdates).toMatchObject([{ status: 'MASTERED' }])
  })
})
