import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import TodayReport from '../src/components/today/TodayReport'

const overview = vi.hoisted(() => vi.fn())
vi.mock('../src/components/today/TodayPlanSummary', () => ({ useTodayPlanOverview: overview }))
vi.mock('../src/components/today/useTodayLabel', () => ({ dateLabel: () => '12月13日 周日' }))
vi.mock('@rosie/chinese', () => ({ formatPlanRunByType: () => [], planRunTypeLabel: String }))
vi.mock('@rosie/ui', () => ({ StickerCard: 'section', LoadingOverlay: 'aside' }))

const base = {
  today: '2026-12-13', offlineReady: true, chineseTodayRuns: [],
  activeSpecialPlan: { title: '词语练习' }, specialProgress: { completed: 3, total: 3 },
  chineseDone: true, specialPracticed: true,
  englishPlan: { planKind: 'daily' }, overviewAdaptive: null,
  configured: { requiredToday: 3, requiredPractised: 2, previewToday: 0, previewPractised: 0 },
  practiceCards: [{ key: 'english', done: 2, total: 3, allDone: false }],
  mathProblems: [{}, {}], mathDoneCount: 1, mathAllDone: false,
  calcDaily: { todayDone: 10, todayTarget: 10, todayCorrect: 10 }, calcAllDone: true,
}

describe('今日练习报告', () => {
  it('展示日计划的部分进度，四科都已练不显示全部完成', () => {
    overview.mockReturnValue(base)
    render(<TodayReport />)
    expect(screen.getByText('已练科目 4/4')).toBeTruthy()
    expect(screen.getByText('日计划')).toBeTruthy()
    expect(screen.getByText('2/3')).toBeTruthy()
    expect(screen.getByText('1/2')).toBeTruthy()
    expect(screen.queryByText('全部完成')).toBeNull()
  })

  it('专项的本轮累计不能代替今天的首次提交', () => {
    overview.mockReturnValue({ ...base, specialPracticed: false })
    render(<TodayReport />)
    expect(screen.getByText('已练科目 3/4')).toBeTruthy()
    expect(screen.getByText('3/3 题')).toBeTruthy()
    expect(screen.getByText('暂无记录')).toBeTruthy()
  })

  it('英语只手动打卡时不计为实际练习', () => {
    overview.mockReturnValue({
      ...base,
      configured: { ...base.configured, requiredPractised: 0 },
      practiceCards: [{ key: 'english', done: 0, total: 3, allDone: false }],
      overviewCards: [{ key: 'english', done: 3, total: 3, allDone: true }],
    })
    render(<TodayReport />)
    expect(screen.getByText('已练科目 3/4')).toBeTruthy()
    expect(screen.queryByText('日计划')).toBeNull()
  })
})
