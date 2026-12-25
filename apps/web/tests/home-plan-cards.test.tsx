import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import {
  clearLocalPending, readLocalPending, todayStr, writeLocalPending,
} from '@rosie/core'
import {
  buildTodayPlanCards, checkedHomeworkCard, TodayPlanOverviewCards,
} from '../src/components/today/TodayPlanOverview'

vi.mock('@rosie/core', async () => ({
  ...await import('../../../packages/core/src/index'),
  useAuth: () => ({ user: { id: 'child' } }),
  isActiveAccount: () => true,
}))

function plans() {
  return buildTodayPlanCards({
    calc: { done: 0, target: 20, coins: 0, accuracy: 0, allDone: false },
    english: { doneCount: 0, total: 12, allDone: false, href: '/english/practice' },
    math: { done: 7, total: 7, allDone: true },
    chinese: { done: 10, total: 14, subtitle: '春夏秋冬', pct: 71, allDone: false, href: '/chinese/practice' },
  })
}

function draft(awaitingSettlement = false) {
  writeLocalPending('child', 'calc', 'daily', {
    version: 1, date: todayStr(), savedAt: new Date().toISOString(), stash: { index: 2 }, awaitingSettlement,
  })
}

function mount(cards = plans()) {
  render(<TodayPlanOverviewCards cards={cards} compactHome linkable allowReset />)
  return screen.getAllByRole('article').map(item => within(item))
}

beforeEach(() => { localStorage.clear() })

describe('今日计划的同排操作区', () => {
  it('没有暂存时省去整排操作区，保留进度和整卡链接', () => {
    const [calc, english, math, chinese] = mount()
    expect(screen.queryByText('开始练习')).toBeNull()
    expect(screen.queryByRole('button', { name: /清除/ })).toBeNull()
    expect(calc.getByRole('link')).toHaveAttribute('href', '/calc/session?mode=daily&start=1')
    expect(english.getByRole('link')).toHaveAttribute('href', '/english/practice')
    expect(math.getByText('已完成')).toBeInTheDocument()
    expect(chinese.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '71')
    expect(chinese.getByText('春夏秋冬')).toBeInTheDocument()
  })

  it('只给有暂存的科目显示清除，相邻卡复用练习链接，其他行只在桌面补齐操作区', () => {
    draft()
    const [calc, english, math, chinese] = mount()
    expect(calc.getByRole('link', { name: '继续口算练习' })).toBeInTheDocument()
    expect(calc.getByRole('button', { name: '清除口算暂存' })).toBeInTheDocument()
    expect(english.getByText('开始练习')).toHaveClass('flex')
    expect(english.getAllByRole('link')).toHaveLength(1)
    expect(english.queryByRole('button')).toBeNull()
    expect(math.getAllByText('已完成').some(x => x.classList.contains('md:flex'))).toBe(true)
    expect(chinese.getByText('去练习')).toHaveClass('hidden', 'md:flex')
    act(() => clearLocalPending('child', 'calc', 'daily'))
    expect(english.queryByText('开始练习')).toBeNull()
    expect(screen.queryByText('去练习')).toBeNull()
  })

  it('过滤无计划科目后，按真正相邻的科目对齐，手动打卡不会变成练习成绩', () => {
    draft()
    const [calc, , , chinese] = plans()
    const [, peer] = mount([calc, checkedHomeworkCard(chinese)])
    expect(peer.getAllByText('作业已打卡').some(x => x.classList.contains('flex'))).toBe(true)
    expect(peer.queryByRole('button')).toBeNull()
    expect(peer.queryByText('开始练习')).toBeNull()
  })

  it('待确认的成绩没有继续或清除入口', () => {
    draft(true)
    const [calc] = mount()
    expect(calc.getByText('成绩待确认')).toBeInTheDocument()
    expect(calc.queryByRole('button')).toBeNull()
    expect(calc.queryByRole('link', { name: /继续/ })).toBeNull()
  })

  it('两张相邻卡都有暂存时各自保留独立操作，清掉一份后另一份仍可继续', () => {
    draft()
    writeLocalPending('child', 'english_weekly', 'week', {
      version: 1, date: todayStr(), savedAt: new Date().toISOString(), stash: { index: 3 },
    })
    const [calc, english] = mount()
    expect(screen.getAllByRole('button', { name: /清除/ })).toHaveLength(2)
    act(() => clearLocalPending('child', 'calc', 'daily'))
    expect(calc.getByText('开始练习')).toHaveClass('flex')
    expect(calc.queryByRole('button')).toBeNull()
    expect(english.getByRole('link', { name: '继续英语练习' })).toHaveAttribute('href', '/english/practice')
    expect(english.getByRole('button', { name: '清除英语暂存' })).toBeInTheDocument()
  })

  it('附加的写作卡只在与暂存卡同排时显示操作栏', () => {
    draft()
    const cards = plans()
    const tree = (count: number) => (
      <TodayPlanOverviewCards cards={cards.slice(0, count)} compactHome linkable allowReset
        renderTrailingCard={display => <span className={display}>去写作</span>} />
    )
    const view = render(tree(1))
    expect(screen.getByText('去写作')).toHaveClass('flex')
    view.rerender(tree(4))
    expect(screen.getByText('去写作')).toHaveClass('hidden', 'lg:flex')
    act(() => clearLocalPending('child', 'calc', 'daily'))
    expect(screen.getByText('去写作')).not.toHaveAttribute('class')
  })

  it('点清除先说明范围，取消后保留原暂存', () => {
    draft()
    const [calc] = mount()
    fireEvent.click(calc.getByRole('button', { name: '清除口算暂存' }))
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText('清除口算的 1 份暂存？')).toBeInTheDocument()
    expect(dialog.getByText(/未备份，清除后无法恢复/)).toBeInTheDocument()
    fireEvent.click(dialog.getByRole('button', { name: '保留暂存' }))
    expect(readLocalPending('child', 'calc', 'daily')?.stash).toEqual({ index: 2 })
  })

  it('长标题可以查看全文，未指定恢复链接时不虚构继续入口', () => {
    const cards = plans()
    const subtitle = '二年级上册专项计划 · 第一至第三单元的易错字复习'
    cards[3] = { ...cards[3], resumeHref: null, subtitle }
    writeLocalPending('child', 'chinese', 'plan', {
      version: 1, date: todayStr(), savedAt: new Date().toISOString(), stash: { index: 3 },
    })
    const [, , , chinese] = mount(cards)
    expect(chinese.queryByRole('link', { name: /继续/ })).toBeNull()
    expect(chinese.getByRole('button', { name: '清除语文暂存' })).toBeInTheDocument()
    fireEvent.click(chinese.getByRole('button', { name: /查看语文计划详情/ }))
    expect(within(screen.getByRole('dialog')).getByText(subtitle)).toBeInTheDocument()
  })
})
