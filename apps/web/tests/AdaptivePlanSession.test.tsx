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

async function completeSpelling(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(await screen.findByRole('button', { name }))
  expect(screen.queryByRole('button', { name: '下一题 →' })).not.toBeInTheDocument()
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
  it('pairs recognition with guided spelling at Lv1', async () => {
    const user = await start(1)
    await user.click(await screen.findByRole('button', { name: /tour$/i }))
    expect(screen.queryByText('答对了')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    await completeSpelling(user, 'C4')
    const saved = await settlement()
    expect(saved.outcomes).toMatchObject([
      { quizType: 'A', pair: { position: 1, level: 1 } },
      { quizType: 'C', pair: { position: 2, level: 1 }, plannedSpelling: true, evidence: { independent: false } },
    ])
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 2 }])
    expect(saved.masteryPatches).toEqual([])
  })

  it.each([
    { box: 2, first: 'C4', second: 'D3' },
    { box: 3, first: 'C5', second: 'C6' },
    { box: 4, first: 'D3', second: 'C6' },
  ])('advances Lv$box after a complete pair without extra dictation', async ({ box, first, second }) => {
    const user = await start(box)
    await completeSpelling(user, first)
    await completeSpelling(user, second)
    const saved = await settlement()
    expect(saved.outcomes).toMatchObject([
      { quizType: first[0], wordEntryId: entry.id, correct: true, pair: { level: box, position: 1 } },
      { quizType: second[0], wordEntryId: entry.id, correct: true, pair: { level: box, position: 2 } },
    ])
    expect(saved.outcomes[0].pair?.id).toBe(saved.outcomes[1].pair?.id)
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: box + 1, streakWrong: 0 }])
    if (box === 2) expect(saved.masteryPatches).toEqual([])
    else expect(saved.outcomes[1].evidence?.independent).toBe(true)
  })

  it('keeps a corrected gap at its stage even when the subsequent spelling is correct', async () => {
    const user = await start(4)
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await completeSpelling(user, 'D3')
    await completeSpelling(user, 'C6')
    const saved = await settlement()
    expect(saved.outcomes[0]).toMatchObject({ quizType: 'D', usedRetry: true, correct: false })
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 4, streakWrong: 1 }])
  })

  it('keeps a word at Lv5 after a missed context question and a correct C6', async () => {
    const user = await start(5)
    const choices = await screen.findByRole('group', { name: '扩展填空选项' })
    const wrong = within(choices).getAllByRole('button').filter(button => button.textContent !== entry.word)
    await user.click(wrong[0])
    expect(wrong[0]).toBeEnabled()
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    expect(wrong[0]).toBeDisabled()
    await user.click(wrong[1])
    await user.click(screen.getByRole('button', { name: '提交答案' }))
    await user.click(await screen.findByRole('button', { name: '下一题 →' }))
    await completeSpelling(user, 'C6')
    const saved = await settlement()
    expect(saved.outcomes.map(result => result.quizType)).toEqual(['F', 'C'])
    expect(saved.outcomes.find(result => result.quizType === 'F')).toMatchObject({
      correct: false, evidence: { skill: 'usage' },
    })
    expect(saved.progressUpdates).toMatchObject([{ status: 'LEARNING', boxIndex: 5, streakWrong: 1 }])
  })

  it('restores an interrupted correction without granting a fresh first attempt', async () => {
    const user = await start(4)
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await screen.findByText(/补齐红色空格/)
    cleanup()
    await renderSession()
    await screen.findByText(/补齐红色空格/)
    await completeSpelling(user, 'D3')
    await completeSpelling(user, 'C6')
    const saved = await settlement()
    expect(saved.outcomes).toHaveLength(2)
    expect(saved.outcomes[0]).toMatchObject({ quizType: 'D', correct: false, usedRetry: true })
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 4, streakWrong: 1 }])
  })

  it('automatically advances a restored correct gap without recording it twice', async () => {
    const user = await start(4)
    await user.click(await screen.findByRole('button', { name: 'D3' }))
    cleanup()
    await renderSession()
    expect(screen.queryByRole('button', { name: '下一题 →' })).not.toBeInTheDocument()
    await completeSpelling(user, 'C6')
    expect((await settlement()).outcomes.map(item => item.quizType)).toEqual(['D', 'C'])
  })

  it('restores the answer card after a second gap error without scoring it twice', async () => {
    const user = await start(4)
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await user.click(await screen.findByRole('button', { name: 'Miss' }))
    await screen.findByText('正确答案')
    expect(screen.getByText('你的答案').nextElementSibling).toHaveTextContent('taur')
    expect(screen.getByText('正确答案').nextElementSibling).toHaveTextContent('tour')
    cleanup()
    await renderSession()
    await screen.findByText('正确答案')
    expect(screen.getByText('你的答案').nextElementSibling).toHaveTextContent('taur')
    expect(screen.getByText('正确答案').nextElementSibling).toHaveTextContent('tour')
    await user.click(await screen.findByRole('button', { name: '下一题 →' }))
    await completeSpelling(user, 'C6')
    const saved = await settlement()
    expect(saved.outcomes.map(item => item.correct)).toEqual([false, true])
    expect(saved.progressUpdates).toMatchObject([{ boxIndex: 4, streakWrong: 1 }])
  })

  it('keeps both passes and their sources when mixing new words with reviews', async () => {
    loadProgress.mockResolvedValue(vocab.slice(0, 2).map((item, index) => ({
      wordKey: wordKey(item), planId: plan.id, userId: learner.id, streakWrong: 0, nextReviewDate: null,
      status: index ? 'NOT_STARTED' : 'LEARNING', boxIndex: index ? null : 3, targetBox: null,
      introducedOn: index ? null : '2026-01-01',
    })))
    const user = userEvent.setup()
    await renderSession()
    await user.click(screen.getByRole('button', { name: 'Start quiz' }))
    // Both passes shuffle. Each one must cover both words exactly once.
    const labels: string[] = []
    for (let i = 0; i < 4; i++) {
      const name = i < 2 ? /walk$|^C5$/i : /^C[46]$/
      const button = await screen.findByRole('button', { name })
      labels.push(button.textContent!.trim())
      await user.click(button)
      if (!/^C\d$/.test(labels[i])) await user.click(screen.getByRole('button', { name: '提交答案' }))
      await waitFor(() => expect(button).not.toBeInTheDocument())
    }
    expect(labels.slice(0, 2)).toContain('C5')
    expect(labels.slice(2).sort()).toEqual(['C4', 'C6'])
    const saved = await settlement()
    expect(saved.outcomes).toHaveLength(4)
    expect(saved.outcomes.filter(item => item.phase === 'step1_review').map(item => item.spellingLevel)).toEqual([5, 6])
    expect(saved.outcomes.filter(item => item.phase === 'step3_final').map(item => item.quizType)).toEqual(['A', 'C'])
    expect(saved.progressUpdates.map(item => item.boxIndex).sort()).toEqual([2, 4])
  })

  it('graduates on independent Boss spelling without adding a context task', async () => {
    const user = await start('boss')
    await completeSpelling(user, 'C6')
    const saved = await settlement()
    expect(saved.bossPassed).toBe(true)
    expect(saved.outcomes).toMatchObject([
      { quizType: 'C', correct: true, evidence: { skill: 'spelling', independent: true } },
    ])
    expect(saved.progressUpdates).toMatchObject([{ status: 'MASTERED' }])
  })
})
