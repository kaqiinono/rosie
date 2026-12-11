import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import BoardView from '@/components/homework-board/BoardView'
import type { FormalBoardSeed } from '@/components/homework-board/formalPlan'

const today = '2026-12-11'
const yesterday = '2026-12-10'
const props = {
  today,
  formal: true,
  revision: 1,
  savedTasks: [],
  availableTime: null,
  onEditTime: () => {},
  onSchedule: async () => ({ ok: false }),
  getCapacities: (dates: string[]) => Object.fromEntries(dates.map(date => [date, {
    classPeriods: 0, netMinutes: 150, homeworkTime: { start: '18:00', end: '21:30' },
  }])),
  onSave: () => {},
  readRemainingTime: () => null,
}
const assignment = (title: string, date: string, completed: number): FormalBoardSeed['tasks'][number] => {
  const units = [`${title}-1`, `${title}-2`]
  return {
    id: title, title, homeworkId: title, subject: '数学', mode: 'count', quantityUnit: '题', color: 'blue',
    atomicStep: 1, priority: 'P3', optional: false, unitPerBlock: units.length, startDate: date, endDate: date,
    cells: [{ id: title, date, startDate: date, endDate: date, originalDate: date, capacity: units.length, completed,
      minutesPerUnit: 5, canMakeUpNextDay: false, isStarred: false, isCatchUp: false, boardLocked: false,
      boardUnits: units, boardCompleted: units.slice(0, completed), boardUndoable: units.slice(0, completed),
      boardStepId: title, boardSourceId: title, boardOccurrence: title, boardScheduleStepId: title }],
  }
}

function renderBoard(narrow: boolean, onProgress = vi.fn(), onDetails = vi.fn(),
  onSchedule: Parameters<typeof BoardView>[0]['onSchedule'] = props.onSchedule) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion') || (narrow && query.includes('max-width')),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))

  const seed: FormalBoardSeed = {
    tasks: [assignment('每日口算', today, 1), assignment('周四练习', yesterday, 0), assignment('词语复习', today, 2)],
    quantityCellIds: [],
  }
  render(<BoardView {...props} seed={seed} onProgress={onProgress} onDetails={onDetails} onSchedule={onSchedule} />)
}

afterEach(() => vi.unstubAllGlobals())

test('行顺延到今天和撤销各只提交一次，保存失败可以重试', async () => {
  const move = Promise.withResolvers<{ ok: boolean }>()
  const undo = Promise.withResolvers<{ ok: boolean }>()
  const onSchedule = vi.fn().mockReturnValueOnce(move.promise).mockReturnValueOnce(undo.promise)
  renderBoard(false, undefined, undefined, onSchedule)
  const rowButton = screen.getByRole('button', { name: '周四练习，过期任务顺延到今天' })
  fireEvent.click(rowButton)
  expect(rowButton).toBeDisabled()
  fireEvent.click(rowButton)
  expect(onSchedule).toHaveBeenCalledTimes(1)
  expect(onSchedule).toHaveBeenCalledWith(expect.objectContaining({ schedule: {
    today, mode: 'overdueToday', changes: [{ stepId: '周四练习', unitIds: ['周四练习-1', '周四练习-2'],
      from: { date: yesterday }, date: today, catchUp: true }],
  } }))
  await act(async () => { move.resolve({ ok: true }) })
  const undoButton = screen.getByRole('button', { name: '撤销上一步操作' })
  fireEvent.click(undoButton)
  expect(undoButton).toBeDisabled()
  expect(rowButton).toBeDisabled()
  fireEvent.click(undoButton)
  expect(onSchedule).toHaveBeenCalledTimes(2)
  expect(onSchedule.mock.calls[1][0].schedule).toMatchObject({ mode: 'undo',
    changes: [{ stepId: '周四练习', date: yesterday, from: { date: today, catchUp: true } }],
  })
  await act(async () => { undo.resolve({ ok: false }) })
  expect(undoButton).toBeEnabled()
  expect(screen.getByRole('alert')).toBeVisible()
})

test('格子顺延一天只移动未完成的部分', async () => {
  const onSchedule = vi.fn().mockResolvedValue({ ok: true })
  renderBoard(false, undefined, undefined, onSchedule)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: /每日口算.*顺延到下一天/ }))
  })
  expect(onSchedule).toHaveBeenCalledTimes(1)
  expect(onSchedule).toHaveBeenCalledWith(expect.objectContaining({ schedule: {
    today, mode: 'nextDay', changes: [{ stepId: '每日口算', unitIds: ['每日口算-2'],
      from: { date: today }, date: '2026-12-12', catchUp: true }],
  } }))
})

test('手机选择当天列表并独立标重点，完成写入时立即消除，复盘显示完成章', async () => {
  const request = Promise.withResolvers<{ ok: boolean }>()
  const onProgress = vi.fn(() => request.promise)
  renderBoard(true, onProgress)

  const dates = within(screen.getByRole('group', { name: '本周日期与负荷' }))
  const list = within(screen.getByRole('list', { name: '当天作业' }))
  expect(dates.getAllByRole('button')).toHaveLength(7)
  fireEvent.click(dates.getByRole('button', { name: /2026-12-10/ }))
  expect(list.getByText('周四练习')).toBeVisible()
  fireEvent.click(dates.getByRole('button', { name: /2026-12-11/ }))
  expect(list.getByText(/^1 \/ 2 题/)).toBeVisible()
  fireEvent.click(list.getByRole('button', { name: '标为重点 每日口算' }))
  expect(list.getByRole('button', { name: '取消重点 每日口算' })).toHaveAttribute('aria-pressed', 'true')
  expect(onProgress).not.toHaveBeenCalled()

  fireEvent.click(list.getByRole('button', { name: /完成 每日口算/ }))
  expect(screen.queryByText('每日口算')).not.toBeInTheDocument()
  expect(onProgress).toHaveBeenCalledWith(expect.objectContaining({ unitIds: ['每日口算-2'], complete: true }))
  await act(async () => { request.resolve({ ok: true }) })

  fireEvent.click(screen.getByRole('button', { name: '复盘战绩' }))
  const completed = screen.getAllByRole('listitem').find(row => row.textContent?.includes('每日口算'))
  expect(completed).toBeDefined()
  expect(within(completed!).getByRole('img', { name: '已完成' })).toBeVisible()
  expect(within(completed!).queryByRole('button', { name: /完成 每日口算/ })).not.toBeInTheDocument()
})

test('大屏保留七天矩阵，进度保存失败后恢复待做格', async () => {
  const request = Promise.withResolvers<{ ok: boolean }>()
  renderBoard(false, vi.fn(() => request.promise))

  const week = within(screen.getByRole('region', { name: '周视图作业表' }))
  expect(week.getAllByRole('columnheader')).toHaveLength(8)
  fireEvent.click(week.getByRole('button', { name: /完成 每日口算/ }))
  expect(week.queryByRole('button', { name: /完成 每日口算/ })).not.toBeInTheDocument()

  await act(async () => { request.resolve({ ok: false }) })
  expect(week.getByRole('button', { name: /完成 每日口算/ })).toBeEnabled()
  expect(screen.getByRole('alert')).toHaveTextContent('打卡未保存')
})

test('手机从周视图进入选中的日期，日视图可查看详情并盖章完成', async () => {
  const onProgress = vi.fn().mockResolvedValue({ ok: true })
  const onDetails = vi.fn()
  renderBoard(true, onProgress, onDetails)

  const dates = within(screen.getByRole('group', { name: '本周日期与负荷' }))
  fireEvent.click(dates.getByRole('button', { name: /2026-12-10/ }))
  fireEvent.click(screen.getByRole('button', { name: '日视图' }))
  const overview = within(screen.getByRole('region', { name: '当日作业概况' }))
  expect(overview.getByText('12-10')).toBeVisible()
  const list = within(screen.getByRole('list', { name: '当天待做作业' }))
  expect(list.getByRole('button', { name: '周四练习 打卡 +1 题' }).textContent).toBe('+1')
  fireEvent.click(list.getByRole('button', { name: '查看 周四练习 详情' }))
  expect(onDetails).toHaveBeenCalledWith(expect.objectContaining({ planDate: yesterday }), expect.any(Function))
  expect(onProgress).not.toHaveBeenCalled()

  await act(async () => { fireEvent.click(list.getByRole('button', { name: /完成 周四练习/ })) })
  expect(screen.getByText('当天作业清零啦！')).toBeVisible()
  expect(overview.getByText('待做 0 项')).toBeVisible()
  expect(overview.getByText('已完成 1 项')).toBeVisible()

  fireEvent.click(screen.getByRole('button', { name: '复盘战绩' }))
  expect(within(screen.getByRole('list', { name: '当天作业记录' })).getByRole('img', { name: '已完成' })).toBeVisible()
})
