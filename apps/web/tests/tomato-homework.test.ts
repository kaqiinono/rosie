import { describe, expect, it } from 'vitest'
import { EMPTY_HOMEWORK, type Homework } from '../../../packages/tasks/src/homework'
import { homeworkDayPlans } from '@/components/homework-board/dailyPlan'
import { makeFormalBoardTasks } from '@/components/homework-board/formalPlan'
import { isTodayHomework, timedTodayHomework } from '@/components/time-tree/todayHomework'
import { act, newTree } from '@/lib/time-tree/engine'
import { flowerBudget } from '@/lib/time-tree/flowers'
import { homeworkTomatoProgress } from '@/lib/time-tree/rewards'
import { applyRowChanges, rowChanges } from '@/lib/time-tree/rowChanges'
import { schedule } from '@/lib/time-tree/schedule'
import { focusStats } from '@/components/tomato/focusStats'
import { focusReceipt } from '@/lib/time-tree/focusHistory'
import { shift } from '@/lib/time-tree/types'

const today = '2026-11-16'
const at = (minute: number) => new Date(Date.parse(today + 'T02:00:00Z') + minute * 60_000).toISOString()

function homework(id: string, overrides: Partial<Homework> = {}): Homework {
  return { ...EMPTY_HOMEWORK, id, name: id, user_id: 'child', created_at: at(0), updated_at: at(0),
    estimated_minutes: 10, ...overrides }
}

describe('作业消消乐和番茄计时共用执行记录', () => {
  it('deduplicates overlapping homework receipts without merging distinct custom sessions or paying twice', () => {
    const tree = newTree(today)
    schedule(tree, [homework('阅读')], today, today)
    const step = tree.steps[0]
    act(tree, { kind: 'start', id: step.id }, at(0))
    act(tree, { kind: 'finish', id: step.id }, at(6))
    const receipt = focusReceipt(step)!
    const state = {
      history: [{ id: step.id, taskTitle: step.name, mode: 'focus', dateKey: today, timeLabel: '11-16 09:00', minutes: 10, starsEarned: 5 }],
      dailyStats: { [today]: { tomatoes: 1, minutes: 10 } },
    }
    const archive = { dates: [today, today], receipts: [receipt] }
    const read = () => focusStats(state, today, tree.steps, archive)
    expect(read().history).toMatchObject([
      { taskTitle: '阅读', minutes: 6, timeLabel: '11-16 10:06', tomatoes: 4 },
      { taskTitle: '阅读', minutes: 10, starsEarned: 5 },
    ])
    expect(read().streak).toBe(1)
    expect(state.history).toHaveLength(1)
    expect(state.dailyStats[today]).toEqual({ tomatoes: 1, minutes: 10 })
    expect(tree.tomatoWallet?.earned).toBe(4)
  })

  it('joins consecutive dates across sources beyond the detail limit and stops at a missing day', () => {
    const dates = Array.from({ length: 85 }, (_, i) => shift(today, -i - 1))
    const state = { history: [], dailyStats: { [dates[4]]: { tomatoes: 2, minutes: 20 } } }
    const archive = { dates: dates.filter(day => day !== dates[4]), receipts: [] }
    expect(focusStats(state, today, [], archive).streak).toBe(85)
    expect(focusStats(state, today, [], { ...archive, dates: dates.filter(day => day !== dates[6]) }).streak).toBe(6)
    expect(focusStats(state, shift(today, 1), [], archive).streak).toBe(0)
  })

  it('shows cumulative flower time only at settlement and leaves untimed receipts without a fabricated clock', () => {
    const step = { id: 'writing', name: '写作', start: at(0), end: at(5), elapsedMs: 15 * 60_000 }
    expect(focusReceipt(step)).toBeUndefined()
    expect(focusReceipt({ ...step, tomatoes: 3 })).toMatchObject({ minutes: 15, tomatoes: 3 })
    expect(focusReceipt({ ...step, start: null, end: today, elapsedMs: 0, tomatoes: 3 }))
      .toMatchObject({ minutes: null, timeLabel: '11-16' })
  })

  it('uses the effective day, hides settled daily units and keeps the active clock first', () => {
    const templates = [
      homework('阅读'), homework('写字', { priority: 'P0' }), homework('整理', { subject: 'life' }),
      homework('打卡', { estimated_minutes: 0 }), homework('跳过'), homework('明天'), homework('分天'),
    ]
    const tree = newTree(today)
    schedule(tree, templates, today, today)
    const step = (name: string) => tree.steps.find(item => item.name === name)!
    act(tree, { kind: 'skip', id: step('跳过').id }, at(0))
    act(tree, { kind: 'nextDay', id: step('明天').id }, at(0))
    const split = step('分天')
    split.boardSchedule = { 'minute:0': { date: '2026-11-17' } }
    const plans = () => homeworkDayPlans(makeFormalBoardTasks(templates, tree, []))
    const names = () => timedTodayHomework(tree.steps, today, plans()).map(item => item.name)
    const unitIds = plans().get(split.id)!.days.get(today)!.available
    expect(unitIds).toHaveLength(9)
    act(tree, { kind: 'boardProgress', id: split.id, boardProgress: { complete: true, unitIds } }, at(0))
    expect(isTodayHomework(split, today, plans())).toBe(true)
    expect(split.end).toBeNull()
    expect(names()).toEqual(['写字', '阅读'])
    act(tree, { kind: 'start', id: step('阅读').id }, at(1))
    expect(names()).toEqual(['阅读', '写字'])
  })

  it('freezes both views, resumes once and settles exactly once from either view', () => {
    const tree = newTree(today)
    schedule(tree, [homework('阅读'), homework('写字')], today, today)
    const [step, other] = tree.steps
    const id = step.id
    act(tree, { kind: 'start', id }, at(0))
    const before = structuredClone(tree)
    act(tree, { kind: 'pause', id, start: at(0) }, at(3))
    const remote = applyRowChanges(before, rowChanges(before, tree))
    expect(homeworkTomatoProgress(remote.steps[0], Date.parse(at(20)))).toMatchObject({ seconds: 120, started: false })
    expect(() => act(tree, { kind: 'start', id: other.id }, at(10))).toThrow()
    act(tree, { kind: 'resume', id, start: at(0) }, at(20))
    expect(step.pausedAt).toBeUndefined()
    expect(() => act(tree, { kind: 'pause', id, start: at(0) }, at(21))).toThrow()
    expect(homeworkTomatoProgress(step, Date.parse(at(23)))).toMatchObject({ round: 2, seconds: 240 })
    act(tree, { kind: 'finish', id, popOnFinish: true }, at(23))
    expect(step.tomatoes).toBe(4)
    act(tree, { kind: 'finish', id, popOnFinish: true }, at(24))
    expect(tree.tomatoWallet?.earned).toBe(4)
    expect(timedTodayHomework(tree.steps, today, new Map())).toEqual([other])
  })

  it('discards a stopped pause and excludes paused time from partial flower sessions', () => {
    const tree = newTree(today)
    schedule(tree, [homework('阅读', { cycle: 'weekly', completion_mode: 'count', times_per_week: 2,
      start_weekday: 1, end_weekday: 5, estimated_minutes: 40 })], today, today)
    const step = tree.steps[0]
    const id = step.id
    act(tree, { kind: 'start', id }, at(0))
    act(tree, { kind: 'pause', id, start: at(0) }, at(2))
    act(tree, { kind: 'stop', id, start: at(0) }, at(3))
    expect(step.pausedAt).toBeUndefined()
    act(tree, { kind: 'start', id }, at(4))
    act(tree, { kind: 'pause', id, start: at(4) }, at(10))
    expect(flowerBudget(step, Date.parse(at(22))).elapsedMs).toBe(360_000)
    act(tree, { kind: 'collectFlowers', id, flowerSelection: { complete: false } }, at(22))
    expect(step.flowers?.elapsedMs).toBe(360_000)
    expect(tree.steps.at(-1)?.pausedAt).toBeUndefined()
    expect(tree.tomatoWallet?.earned).toBe(0)
  })
})
