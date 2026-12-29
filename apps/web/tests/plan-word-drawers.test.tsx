import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WeeklyPlan, WordEntry } from '@rosie/core'
import type { AdaptivePlanWordProgress, AdaptiveWordPlan } from '@rosie/english/utils/adaptivePlanTypes'
import { ADAPTIVE_PLAN_DEFAULTS } from '@rosie/english/utils/adaptivePlanDefaults'
import { wordKey } from '@rosie/english/utils/english-helpers'
import EnglishWeeklyPlanSession from '@rosie/english/components/words/EnglishWeeklyPlanSession'
import SavedPlanWords from '@rosie/english/components/words/SavedPlanWords'
import { buildTodayPlanCards, TodayPlanOverviewCards } from '@/components/today/TodayPlanOverview'

const day = '2026-12-29'
const owner = { id: 'learner' }
const vocab: WordEntry[] = ['adapt', 'marine', 'voyage'].map((word, i) => ({
  id: String(i), stage: '5A', unit: 'Unit 6', lesson: 'Lesson 1', word, explanation: word,
}))
const keys = vocab.map(wordKey)
const plan: WeeklyPlan = {
  id: 'week', weekStart: '2026-12-28', weekStartDay: 1, newWordsPerDay: 2, unit: 'Unit 6', lesson: 'Lesson 1',
  days: [{ date: '2026-12-28', newWordKeys: keys.slice(0, 2) }, { date: day, newWordKeys: keys.slice(1) }],
  progress: { [day]: { quizDone: true, lastScore: 95 } }, wordKinds: { [keys[2]]: 'preview' },
}
const expired: WeeklyPlan = { ...plan, name: '过期日计划', planKind: 'daily', id: 'old', weekStart: '2026-12-22',
  days: [{ date: '2026-12-22', newWordKeys: [keys[0]] }] }
const adaptive: AdaptiveWordPlan = {
  ...ADAPTIVE_PLAN_DEFAULTS, id: 'adaptive', title: '自适应挑战', scope: { stages: ['5A'] },
  userId: owner.id, status: 'active', mode: 'normal', createdAt: day, updatedAt: day,
  stats: { bossFailStreak: 0, bossQuestionTier: 1, everActivatedCount: 0, totalActivatedCount: 0, lastBossActivatedCount: 0 },
}
const rows: AdaptivePlanWordProgress[] = keys.map(key => ({
  wordKey: key, planId: adaptive.id, userId: owner.id, status: 'NOT_STARTED',
  boxIndex: null, targetBox: null, streakWrong: 0, nextReviewDate: null, introducedOn: null,
}))

const plans = [plan, expired]
const noPlans: AdaptiveWordPlan[] = []
const push = vi.fn()
const readLevels = vi.fn()
const library = vi.fn()
const loadProgress = vi.fn()
const snapshot = vi.fn()
const logs = vi.fn()
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(), useAuth: () => ({ user: owner }), useTodayStr: () => day,
}))
vi.mock('@rosie/english/WordsContext', () => ({ useWordsContext: () => ({ masteryMap: {} }) }))
vi.mock('@rosie/english/hooks/useWeeklyPlan', () => ({
  useWeeklyPlan: () => ({ allPlans: plans, weeklyPlan: plan, isLoading: false }),
}))
vi.mock('@rosie/english/hooks/useAdaptiveWordPlan', () => ({
  useAdaptiveWordPlan: () => ({ plans: noPlans, isLoading: false, loadProgress }),
}))
vi.mock('@rosie/english/hooks/useWordData', () => ({
  wordEntriesStore: { useSessionData: () => library() },
}))
vi.mock('@rosie/english/utils/englishPlanLevels', () => ({ readEnglishPlanLevels: (...args: unknown[]) => readLevels(...args) }))
vi.mock('@rosie/english/utils/adaptivePlanSessionSnapshot', () => ({
  resolveAdaptiveSessionSnapshot: (...args: unknown[]) => snapshot(...args),
}))
vi.mock('@rosie/english/utils/adaptivePlanPracticeLog', () => ({
  loadAdaptivePracticeLogs: (...args: unknown[]) => logs(...args),
}))
vi.mock('@rosie/english/components/words/OldReviewSession', () => ({ default: () => null }))
vi.mock('@rosie/english/components/words/AdaptivePlanCardCalendar', () => ({ default: () => null }))

beforeEach(() => {
  vi.clearAllMocks()
  library.mockReturnValue({ data: vocab })
  readLevels.mockResolvedValue(new Map())
  snapshot.mockResolvedValue(null)
})

describe('plan detail drawers', () => {
  it('keeps one home trigger per list and reads only today when opened, even with a score', async () => {
    const user = userEvent.setup()
    const cards = buildTodayPlanCards({
      calc: { done: 0, target: 0, coins: 0, accuracy: 0, allDone: false },
      english: { doneCount: 2, total: 2, allDone: true, lastScore: 95, href: '/english/words/weekly/week' },
      math: { done: 0, total: 6, allDone: false },
      chinese: { done: 0, total: 0, pct: 0, subtitle: '', allDone: false, href: '/' },
    })
    render(<TodayPlanOverviewCards compactHome cards={cards.slice(1, 3)} weeklyPlan={plan}
      homeDetails={{ english: <SavedPlanWords plan={plan} date={day} />, math: <p>当天题目</p> }} />)
    expect(library).not.toHaveBeenCalled()
    expect(screen.getAllByRole('button')).toHaveLength(2)
    const trigger = screen.getByRole('button', { name: /查看英语计划详情，得分 95%/ })
    await user.click(trigger)
    const drawer = within(screen.getByRole('dialog', { name: '英语 · 今日计划' }))
    expect(await drawer.findByRole('button', { name: /marine，Lv1/ })).toBeInTheDocument()
    expect(drawer.getByText('voyage')).toBeInTheDocument()
    expect(drawer.queryByText('adapt')).not.toBeInTheDocument()
    expect(drawer.getByRole('link', { name: '进入英语' })).toHaveAttribute('href', '/english/words/weekly/week')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(trigger).toHaveFocus())
    await user.click(screen.getByRole('button', { name: /查看数学计划详情/ }))
    expect(screen.getByRole('dialog', { name: '数学 · 今日计划' })).toHaveTextContent('当天题目')
    expect(screen.queryByText('marine')).not.toBeInTheDocument()
  })

  it('opens the full card roster independently from practice, including an expired daily plan', async () => {
    const user = userEvent.setup()
    render(<EnglishWeeklyPlanSession vocab={vocab} stage="5A" />)
    expect(readLevels).not.toHaveBeenCalled()
    const button = screen.getByRole('button', { name: 'U6L1的单词列表' })
    await user.click(button)
    const drawer = within(screen.getByRole('dialog', { name: '单词列表' }))
    expect(await drawer.findByRole('button', { name: /adapt，Lv1/ })).toBeInTheDocument()
    await user.click(drawer.getByRole('radio', { name: '明细' }))
    expect(drawer.getAllByRole('rowheader').map(cell => cell.textContent)).toEqual(['adapt', 'marine', 'voyage'])
    await user.click(drawer.getByRole('button', { name: '关闭' }))
    await waitFor(() => expect(button).toHaveFocus())
    await user.click(screen.getByRole('button', { name: '过期日计划的单词列表' }))
    const daily = within(screen.getByRole('dialog'))
    expect(await daily.findByRole('button', { name: /adapt，Lv1/ })).toBeInTheDocument()
    expect(daily.queryByText('marine')).not.toBeInTheDocument()
    expect(push).not.toHaveBeenCalled()
  })

  it('limits today to unlocked previews, preserves cross-book bindings and reports missing entries', async () => {
    const duplicate = { ...vocab[1], stage: '5B', id: 'other' }
    const scoped = 'entry:other::' + keys[1]
    library.mockReturnValue({ data: [...vocab, duplicate] })
    const mixed: WeeklyPlan = { ...plan, dailyWordEntryIds: { [keys[1]]: '1', [scoped]: 'other' },
      practice: { mode: 'adaptive', consolidateTypes: ['C'], previewTypes: ['A'] },
      days: [{ date: day, newWordKeys: [keys[1], scoped, keys[2], 'deleted'] }] }
    const { rerender } = render(<SavedPlanWords plan={mixed} date={day} />)
    expect(await screen.findByRole('button', { name: 'marine，Lv1 · 5A U6L1' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'marine，Lv1 · 5B U6L1' })).toBeInTheDocument()
    expect(screen.queryByText('voyage')).not.toBeInTheDocument()
    expect(screen.getByText(/未找到 1 个/)).toBeInTheDocument()
    rerender(<SavedPlanWords plan={mixed} />)
    expect(await screen.findByRole('button', { name: /voyage，Lv1/ })).toBeInTheDocument()
  })

  it('uses the saved adaptive batch, then the settled day instead of the next batch', async () => {
    snapshot.mockResolvedValueOnce({ roundReviewKeys: [keys[1]], roundActivateKeys: [keys[0]] })
    logs.mockResolvedValueOnce([{ words: [{ wordKey: keys[2] }, { wordKey: keys[2] }] }])
    const { rerender } = render(<SavedPlanWords plan={adaptive} date={day} rows={rows} />)
    expect(await screen.findByText('marine')).toBeInTheDocument()
    expect(screen.queryByText('voyage')).not.toBeInTheDocument()
    expect(snapshot).toHaveBeenCalledWith(owner.id, adaptive.id, { readOnly: true })
    rerender(<SavedPlanWords plan={adaptive} date={day} rows={rows} dayDone />)
    expect(await screen.findByText('voyage')).toBeInTheDocument()
    expect(logs).toHaveBeenCalledWith(owner.id, adaptive.id, day)
    expect(screen.queryByText('marine')).not.toBeInTheDocument()
    expect(loadProgress).not.toHaveBeenCalled()
  })

  it('shows the scheduled adaptive batch and retains the archived roster of a finished plan', async () => {
    const { rerender } = render(<SavedPlanWords plan={{ ...adaptive, newWordsPerDay: 1 }} date={day} rows={rows} />)
    expect(await screen.findByText('adapt')).toBeInTheDocument()
    expect(screen.queryByText('marine')).not.toBeInTheDocument()
    loadProgress.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(
      rows.map(row => ({ ...row, status: 'MASTERED', archivedAt: day })),
    )
    rerender(<SavedPlanWords plan={{ ...adaptive, status: 'completed' }} />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '重试' }))
    expect(await screen.findByRole('button', { name: /marine，已达标/ })).toBeInTheDocument()
    expect(screen.getByText('必记 · 3 词')).toBeInTheDocument()
  })
})
