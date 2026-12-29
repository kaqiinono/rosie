import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { WordEntry } from '@rosie/core'
import AdaptivePlanEditor from '@rosie/english/components/words/AdaptivePlanEditor'
import EnglishWeeklyPlanEditor from '@rosie/english/components/words/EnglishWeeklyPlanEditor'
import { readEnglishPlanLevels } from '@rosie/english/utils/englishPlanLevels'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@rosie/core', async original => ({
  ...await original<typeof import('@rosie/core')>(),
  useAuth: () => ({ user: { id: 'owner' }, loading: false }),
}))
vi.mock('@rosie/english/WordsContext', () => ({
  useWordsContext: () => ({ masteryMap: {}, entryScopeReady: true }),
}))
vi.mock('@rosie/english/hooks/useWordData', () => ({ wordEntriesStore: {} }))
vi.mock('@rosie/english/hooks/useWeeklyPlan', () => ({
  englishWeeklyPlansStore: {}, useWeeklyPlan: () => ({ allPlans: [], isLoading: false }),
}))
vi.mock('@rosie/english/hooks/useAdaptiveWordPlan', () => ({
  useAdaptiveWordPlan: () => ({ isLoading: false }),
}))
vi.mock('@rosie/english/utils/englishPlanLevels', () => ({ readEnglishPlanLevels: vi.fn() }))
vi.mock('@rosie/english/utils/adaptivePlanSimulate', () => ({ simulateAdaptivePlan: () => ({ days: [] }) }))
vi.mock('@rosie/english/components/words/PlanDateRangePicker', () => ({ default: () => null }))

const vocab: WordEntry[] = [
  { id: 'a', stage: '5A', unit: 'Unit 6', lesson: 'Lesson 1', word: 'adapt', explanation: 'adjust' },
  { id: 'b', stage: '5A', unit: 'Unit 6', lesson: 'Lesson 2', word: 'marine', explanation: 'of the sea' },
  { id: 'c', stage: '5A', unit: 'Unit 7', lesson: 'Lesson 1', word: 'voyage', explanation: 'a journey' },
]
const button = (name: string) => screen.getByRole('button', { name })
const planWords = () => within(screen.getByRole('region', { name: '计划内单词' }))
function expectNoPreview() {
  expect(screen.queryByRole('region', { name: '计划内单词' })).not.toBeInTheDocument()
  expect(screen.queryByRole('radiogroup', { name: '词表展示方式' })).not.toBeInTheDocument()
}

beforeEach(() => {
  localStorage.clear()
  vi.mocked(readEnglishPlanLevels).mockReset().mockResolvedValue(new Map([
    ['entry:a', { level: 3 as const, mastered: false, at: 1, A: 0, B: 0, E: 0, F: 0 }],
  ]))
})

describe('English plan word preview', () => {
  it('shows only selected lessons and keeps the view and levels across changes to lessons and goals', async () => {
    const user = userEvent.setup()
    render(<EnglishWeeklyPlanEditor vocab={vocab} />)
    await user.click(button('Unit 6'))
    expectNoPreview()
    expect(readEnglishPlanLevels).not.toHaveBeenCalled()

    await user.click(button('Lesson 1'))
    expect(await planWords().findByRole('button', { name: 'adapt，Lv3 · U6L1' })).toBeInTheDocument()
    expect(readEnglishPlanLevels).toHaveBeenCalledWith('owner', [vocab[0]], vocab)
    expect(planWords().queryByText('marine')).not.toBeInTheDocument()
    expect(planWords().queryByText('voyage')).not.toBeInTheDocument()
    await user.click(planWords().getByRole('radio', { name: '明细' }))
    await user.click(button('预习'))
    expect(readEnglishPlanLevels).toHaveBeenCalledTimes(1)
    await user.click(button('Lesson 2'))
    expect(planWords().getByRole('region', { name: '预习词' })).toHaveTextContent('adapt')
    expect(planWords().getByRole('row', { name: 'adapt Lv3 U6L1' })).toBeInTheDocument()
    expect(await planWords().findByRole('row', { name: 'marine Lv1 U6L2' })).toBeInTheDocument()
    expect(planWords().getAllByRole('table')).toHaveLength(2)

    await user.click(button('Lesson 1'))
    expect(planWords().queryByText('adapt')).not.toBeInTheDocument()
    await user.click(button('Lesson 2'))
    expectNoPreview()
  })

  it('keeps identical daily-plan words from different textbooks distinct and removes deselected units', async () => {
    const user = userEvent.setup()
    render(<EnglishWeeklyPlanEditor createDailyPlan vocab={[vocab[0], { ...vocab[0], id: 'd', stage: '5B' }]} />)
    await user.click(button('全选 Stage'))
    await user.click(button('全选 Unit'))
    expectNoPreview()
    await user.click(button('全选 Lesson'))
    expect(await planWords().findByRole('button', { name: 'adapt，Lv3 · 5A U6L1' })).toBeInTheDocument()
    expect(planWords().getByRole('button', { name: 'adapt，Lv1 · 5B U6L1' })).toBeInTheDocument()
    expect(planWords().getAllByText('adapt')).toHaveLength(2)
    await user.click(button('5B · Unit 6'))
    expect(planWords().getAllByText('adapt')).toHaveLength(1)
    expect(await planWords().findByRole('button', { name: 'adapt，Lv3 · U6L1' })).toBeInTheDocument()
    await user.click(button('5A · Unit 6'))
    expectNoPreview()
  })

  it('uses the adaptive plan’s distinct keys and existing level snapshot', async () => {
    const user = userEvent.setup()
    render(<AdaptivePlanEditor vocab={[...vocab, { ...vocab[0] }]} />)
    await user.click(button('Unit 6'))
    expectNoPreview()
    await user.click(button('Lesson 1'))
    expect(await planWords().findByRole('button', { name: 'adapt，Lv3 · U6L1' })).toBeInTheDocument()
    expect(planWords().getAllByText('adapt')).toHaveLength(1)
    expect(planWords().queryByText('marine')).not.toBeInTheDocument()
    expect(planWords().queryByText('voyage')).not.toBeInTheDocument()
    await user.click(button('Lesson 2'))
    await user.click(button('Lesson 1'))
    expect(planWords().queryByText('adapt')).not.toBeInTheDocument()
    expect(planWords().getByText('marine')).toBeInTheDocument()
    expect(readEnglishPlanLevels).toHaveBeenCalledTimes(1)
    await user.click(button('Lesson 2'))
    expectNoPreview()
  })

  it('keeps words visible without inventing Lv1 when levels fail, then retries in place', async () => {
    const user = userEvent.setup()
    vi.mocked(readEnglishPlanLevels).mockRejectedValueOnce(new Error('offline'))
    render(<EnglishWeeklyPlanEditor vocab={vocab} />)
    await user.click(button('Unit 6'))
    await user.click(button('Lesson 1'))
    const retry = await planWords().findByRole('button', { name: /重试/ })
    expect(planWords().getByText('adapt')).toBeInTheDocument()
    expect(planWords().queryByRole('button', { name: /Lv1/ })).not.toBeInTheDocument()
    await user.click(retry)
    expect(await planWords().findByRole('button', { name: 'adapt，Lv3 · U6L1' })).toBeInTheDocument()
  })

  it('ignores late results for the previous lesson selection', async () => {
    const user = userEvent.setup()
    let finish!: () => void
    vi.mocked(readEnglishPlanLevels).mockReturnValueOnce(new Promise(resolve => {
      finish = () => resolve(new Map())
    }))
    render(<EnglishWeeklyPlanEditor vocab={vocab} />)
    await user.click(button('Unit 6'))
    await user.click(button('Lesson 1'))
    expect(planWords().getByRole('status')).toHaveTextContent('正在读取等级')
    expect(planWords().queryByRole('button', { name: /Lv1/ })).not.toBeInTheDocument()
    await user.click(button('Lesson 2'))
    const adapt = { name: 'adapt，Lv3 · U6L1' }
    expect(await planWords().findByRole('button', adapt)).toBeInTheDocument()
    await act(async () => finish())
    expect(planWords().getByRole('button', adapt)).toBeInTheDocument()
    expect(planWords().getByText('marine')).toBeInTheDocument()
  })

  it('counts the whole lesson but renders large lists in batches across both views', async () => {
    const user = userEvent.setup()
    const words = Array.from({ length: 60 }, (_, i) => ({ ...vocab[0], id: String(i), word: 'term' + i }))
    render(<EnglishWeeklyPlanEditor vocab={words} />)
    await user.click(button('Unit 6'))
    await user.click(button('Lesson 1'))
    expect(planWords().getByText('必记 · 60 词')).toBeInTheDocument()
    expect(planWords().queryByText('term59')).not.toBeInTheDocument()
    await user.click(planWords().getByRole('button', { name: /查看更多必记词/ }))
    await user.click(planWords().getByRole('radio', { name: '明细' }))
    expect(planWords().getAllByRole('rowheader')).toHaveLength(60)
    expect(planWords().getByText('term59')).toBeInTheDocument()
  })
})
