import { expect, test } from 'vitest'
import { getBoardCellStatus } from '@/components/homework-board/boardGridModel'

const task = { endDate: '2027-01-06' }
const cell = { date: '2026-12-30', endDate: '2026-12-31', capacity: 3, completed: 1 }

test('原截止当天只标待补做，跨年后按天显示逾期', () => {
  expect(getBoardCellStatus(task, cell, '2026-12-31')).toEqual({ kind: 'missed', label: '待补做' })
  expect(getBoardCellStatus(task, cell, '2027-01-02')).toEqual({ kind: 'overdue', label: '逾期 2 天' })
})

test('顺延至今天或未来仍按原截止日判断逾期', () => {
  for (const date of ['2027-01-02', '2027-01-03']) {
    expect(getBoardCellStatus(task, { ...cell, date, isCatchUp: true }, '2027-01-02'))
      .toEqual({ kind: 'overdue', label: '逾期 2 天' })
  }
})

test('已完成或不做的格子不显示逾期', () => {
  expect(getBoardCellStatus(task, { ...cell, completed: 3 }, '2027-01-02').kind).toBe('done')
  expect(getBoardCellStatus(task, { ...cell, skipped: true }, '2027-01-02').kind).toBe('skipped')
})

test('没有独立截止日的格子使用作业截止日', () => {
  const pending = { date: '2027-01-06', capacity: 2, completed: 0 }
  expect(getBoardCellStatus(task, pending, task.endDate)).toEqual({ kind: 'pending', label: '待做' })
  expect(getBoardCellStatus(task, { ...pending, completed: 1 }, task.endDate).label).toBe('进行中')
  expect(getBoardCellStatus(task, pending, '2027-01-07').label).toBe('逾期 1 天')
})
