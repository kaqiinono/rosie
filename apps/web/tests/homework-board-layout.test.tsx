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
  onDetails: () => {},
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

function renderBoard(narrow: boolean, onProgress = vi.fn()) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.includes('prefers-reduced-motion') || (narrow && query.includes('max-width')),
    addEventListener: () => {},
    removeEventListener: () => {},
  }))

  const seed: FormalBoardSeed = {
    tasks: [assignment('每日口算', today, 1), assignment('周四练习', yesterday, 0), assignment('词语复习', today, 2)],
    quantityCellIds: [],
  }
  render(<BoardView {...props} seed={seed} onProgress={onProgress} />)
}

afterEach(() => vi.unstubAllGlobals())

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
