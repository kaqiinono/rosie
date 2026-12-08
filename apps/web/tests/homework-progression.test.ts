import { describe, expect, it } from 'vitest'
import { EMPTY_HOMEWORK, type Homework } from '../../../packages/tasks/src/homework'
import { homeworkScheduleSnapshot } from '../../../packages/tasks/src/homeworkSchedule'
import { refreshPracticeBinding } from '../../../packages/tasks/src/periodCourseGroups'
import { defaultPracticeProgression, practiceAmountCalculation, scheduledPracticeRow, suggestedPracticeAmount } from '../../../packages/tasks/src/practiceProgression'
import type { PracticeBinding, PracticeEntry } from '../../../packages/tasks/src/practiceEntries'
import { newTree } from '@/lib/time-tree/engine'
import { bindPractice, calendarPractice } from '@/lib/time-tree/practice'
import { schedule } from '@/lib/time-tree/schedule'
import { previewHomeworkCard, previewPractice } from '@/lib/time-tree/practicePreview'
import { makeFormalBoardTasks } from '@/components/homework-board/formalPlan'

function homework(overrides: Partial<Homework> = {}, anchor = '2026-11-16'): Homework {
  const task: Homework = {
    ...EMPTY_HOMEWORK, id: 'homework', user_id: 'child', name: '阅读',
    created_at: `${anchor}T00:00:00Z`, updated_at: `${anchor}T00:00:00Z`, ...overrides,
  }
  task.practice_binding = {
    key: '11111111-1111-4111-8111-111111111111', entryId: 'entry', name: '阅读', path: '/english/{key}',
    rows: Array.from({ length: 12 }, (_, index) => ({ id: String(index + 1), label: `课程 ${index + 1}`, values: { key: String(index + 1) } })),
    startId: '1', progression: {
      ...defaultPracticeProgression(anchor), mode: 'homework', schedule: homeworkScheduleSnapshot(task),
    },
  }
  return task
}

const rowOn = (task: Homework, day: string, occurrence?: string) =>
  scheduledPracticeRow(task.practice_binding!, day, occurrence).row?.id

it('uses the first weekday of a weekly window and preserves its boundaries', () => {
  const start = '2026-11-21'
  const end = '2026-11-27'
  const task = homework({ cycle: 'weekly', start_weekday: 6, end_weekday: 5, times_per_week: 1,
    schedule_include_weekends: false }, start)
  const tree = newTree(start)
  schedule(tree, [task], start, end)
  expect(tree.steps.map(step => [step.occurrence, step.scheduled, step.deadline])).toEqual([
    [`homework/weekly/${start}/week`, '2026-11-23', end],
  ])
})

describe('自定义区间内的一份作业', () => {
  it('skips weekends in course releases and board placements without changing the deadline', () => {
    const start = '2026-11-20'
    const end = '2026-11-29'
    const task = homework({ cycle: 'custom', completion_mode: 'checklist', start_date: start, end_date: end,
      schedule_include_weekends: false }, start)
    const binding = task.practice_binding!
    binding.progression = { ...defaultPracticeProgression(start), mode: 'daily', amount: 2 }
    expect(practiceAmountCalculation(binding, homeworkScheduleSnapshot(task), start)?.batches).toBe(6)

    const tree = newTree(start)
    schedule(tree, [task], start, end)
    expect(tree.steps).toHaveLength(1)
    expect(tree.steps[0].deadline).toBe(end)
    expect(makeFormalBoardTasks([task], tree).tasks[0].cells.map(cell => cell.date)).toEqual([
      '2026-11-20', '2026-11-23', '2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27',
    ])
  })

  const start = '2026-11-16'
  const end = '2026-11-30'
  it.each([
    ['daily', ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20', '2026-11-21'], 15],
    ['weekly', ['2026-11-16', '2026-11-18', '2026-11-25'], 3],
  ] as const)('opens consecutive pairs on the %s schedule inside a single occurrence', (mode, dates, batches) => {
    const task = homework({ cycle: 'custom', completion_mode: 'checklist', start_date: start, end_date: end })
    const binding = task.practice_binding!
    binding.progression = { ...defaultPracticeProgression(start), mode, weekday: 3, amount: 2 }
    expect(practiceAmountCalculation(binding, homeworkScheduleSnapshot(task), start)?.batches).toBe(batches)
    const tree = newTree(start)
    schedule(tree, [task], start, end)
    schedule(tree, [task], start, end)
    expect(tree.steps).toHaveLength(1)
    const [step] = tree.steps
    expect(step.deadline).toBe(end)
    expect(step.periodic?.groups.map(group => group.availableFrom)).toEqual(dates.flatMap(date => [date, date]))
    const [board] = makeFormalBoardTasks([task], tree).tasks
    expect(board.cells.map(cell => cell.originalDate)).toEqual(dates)
    expect(board.cells.map(cell => cell.boardAvailable?.length)).toEqual(dates.map((_, i) => i === 0 ? 2 : 0))
  })

  it('creates one unbound task and keeps its deadline when later dates are loaded', () => {
    const task = homework({ cycle: 'custom', completion_mode: 'count', start_date: start, end_date: end })
    task.practice_binding = null
    const tree = newTree(start)
    schedule(tree, [task], start, start)
    schedule(tree, [task], '2026-11-23', end)
    expect(tree.steps).toHaveLength(1)
    expect(tree.steps[0]).toMatchObject({ deadline: end, periodic: { mode: 'count', target: 1 } })
  })

  it('retains started legacy work and reserves its content when the template is resaved', () => {
    const task = homework({ cycle: 'custom', start_date: start, end_date: end, times_per_week: 1 })
    const tree = newTree(start)
    schedule(tree, [task], start, end)
    const first = tree.steps[0]
    first.start = start + 'T02:00:00Z'
    const frozen = structuredClone(first)
    task.completion_mode = 'checklist'
    task.times_per_week = null
    task.practice_binding!.progression = { ...defaultPracticeProgression(start), amount: 1 }
    schedule(tree, [task], start, end)
    expect(tree.steps.find(step => step.id === first.id)).toEqual(frozen)
    expect(tree.steps).toHaveLength(2)
    expect(tree.steps.find(step => step.periodic)?.practice?.row?.id).toBe('2')
  })
})

describe('suggested homework progression amount', () => {
  it('keeps the selected sentence as the first assigned row and counts it after syncing row IDs', () => {
    const day = '2026-12-08'
    const task = homework({ cycle: 'custom', start_date: day, end_date: '2026-12-15', times_per_week: 7 }, day)
    const binding = task.practice_binding!
    binding.rows = Array.from({ length: 23 }, (_, index) => ({
      id: `old-${index + 1}`, label: `句子 ${index + 1}`, values: { key: 'lesson', sentenceId: String(index + 1) },
    }))
    binding.progression = { ...binding.progression!, mode: 'daily', amount: 3 }
    const entry: PracticeEntry = {
      id: binding.entryId, user_id: task.user_id, name: binding.name, subject: 'english',
      path: binding.path, updated_at: task.updated_at,
      rows: binding.rows.map((row, index) => ({ ...row, id: `new-${index + 1}` })),
    }
    const schedule = homeworkScheduleSnapshot(task)

    for (const start of [1, 2]) {
      const refreshed = refreshPracticeBinding({ ...binding, startId: `old-${start}` }, entry, false)
      expect(refreshed.startId).toBe(`new-${start}`)
      expect(scheduledPracticeRow(refreshed, day).rows.map(row => row.id))
        .toEqual([`new-${start}`, `new-${start + 1}`, `new-${start + 2}`])
      expect(practiceAmountCalculation(refreshed, schedule, day)?.remaining).toBe(24 - start)
    }

    const missing = refreshPracticeBinding({ ...binding, startId: 'old-2' }, {
      ...entry, rows: entry.rows.filter(row => row.id !== 'new-2'),
    }, false)
    expect(missing.startId).toBeNull()
    expect(practiceAmountCalculation(missing, schedule, day)).toBeNull()
  })

  it('spreads the remaining rows across the custom date range', () => {
    const task = homework({ cycle: 'custom', start_date: '2026-11-16', end_date: '2026-11-27', times_per_week: 2 })
    const binding = task.practice_binding!
    binding.startId = '3'
    binding.progression!.amountSource = 'auto'
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot(task), '2026-11-16')).toBe(3)
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot(task), '2026-11-20')).toBe(4)
  })

  it('reports all available batches even when a manual amount is in use', () => {
    const task = homework({ cycle: 'custom', start_date: '2026-11-16', end_date: '2026-11-20', times_per_week: 5 })
    const binding = task.practice_binding!
    binding.startId = '11'
    binding.progression = { ...binding.progression!, amount: 2, amountSource: 'manual' }
    const schedule = homeworkScheduleSnapshot(task)
    expect(practiceAmountCalculation(binding, schedule, '2026-11-16')).toEqual({ remaining: 2, batches: 5, amount: 1 })
    expect(suggestedPracticeAmount(binding, schedule, '2026-11-16')).toBe(2)
  })

  it('uses the remaining courses and weeks in a three-week checklist', () => {
    const task = homework({ cycle: 'three_weekly', start_date: '2026-11-16', times_per_cycle: 1, completion_mode: 'checklist' })
    const binding = task.practice_binding!
    binding.rows = binding.rows.map((row, index) => ({
      ...row, values: { key: `lesson-${Math.floor(index / 2)}`, sentenceId: row.id },
    }))
    binding.startId = '3'
    binding.progression = { ...binding.progression!, mode: 'weekly', amountSource: 'auto' }
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot(task), '2026-11-16')).toBe(2)
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot(task), '2026-11-23')).toBe(3)
  })

  it('uses consecutive assignment days for daily progression within a custom range', () => {
    const task = homework({ cycle: 'custom', start_date: '2026-11-16', end_date: '2026-11-20', times_per_week: 5 })
    const binding = task.practice_binding!
    binding.progression = { ...binding.progression!, mode: 'daily', amountSource: 'auto' }
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot(task), '2026-11-16')).toBe(3)
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot({ ...task, times_per_week: 2 }), '2026-11-16')).toBe(12)
  })

  it('reports calendar days separately from scheduled daily batches', () => {
    const day = '2026-12-08'
    const task = homework({ cycle: 'custom', start_date: day, end_date: '2026-12-15', times_per_week: 1 }, day)
    const binding = task.practice_binding!
    binding.rows = Array.from({ length: 23 }, (_, index) => ({ id: String(index + 1), label: `句子 ${index + 1}`, values: {} }))
    binding.progression = { ...binding.progression!, mode: 'daily', amountSource: 'auto' }

    expect(practiceAmountCalculation(binding, homeworkScheduleSnapshot(task), day))
      .toEqual({ remaining: 23, calendarDays: 8, batches: 1, amount: 23 })
    expect(practiceAmountCalculation(binding, homeworkScheduleSnapshot({ ...task, times_per_week: 7 }), day))
      .toEqual({ remaining: 23, calendarDays: 8, batches: 8, amount: 3 })
  })

  it('keeps a manual amount when the schedule or the progression switch changes', () => {
    const task = homework()
    const binding = task.practice_binding!
    binding.progression = { ...binding.progression!, amount: 4, amountSource: 'manual' }
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot(task), '2026-11-16')).toBe(4)
    binding.progression.enabled = false
    expect(suggestedPracticeAmount(binding, homeworkScheduleSnapshot(task), '2026-11-17')).toBe(4)
  })
})

describe('homework occurrence progression', () => {
  it('resets a moved custom occurrence from the selected row at its original date', () => {
    const day = '2026-12-08'
    const task = homework({ cycle: 'custom', start_date: day, end_date: '2026-12-15', times_per_week: 1, estimated_minutes: 120 }, day)
    const binding = task.practice_binding!
    binding.progression = { ...binding.progression!, mode: 'daily', amount: 3 }
    const tree = newTree(day)
    schedule(tree, [task], day, '2026-12-14')
    expect(tree.steps).toHaveLength(2)
    for (const step of tree.steps) step.scheduled = step.planned = '2026-12-12'

    task.practice_binding = { ...binding, key: '22222222-2222-4222-8222-222222222222', startId: '2' }
    schedule(tree, [task], day, '2026-12-14')
    expect(previewHomeworkCard(tree, task)?.content?.rows?.map(row => row.id)).toEqual(['2', '3', '4'])
    expect(tree.steps.map(step => step.planned)).toEqual(['2026-12-12', '2026-12-12'])

    for (const step of tree.steps) delete step.practice
    expect(previewPractice(tree, tree.steps[0], task)?.row?.id).toBe('2')
    bindPractice(tree, tree.steps[0], task)
    expect(tree.steps.map(step => step.practice?.row?.id)).toEqual(['2', '2'])
  })

  it('repairs a cached late custom batch on sync while keeping work with board progress', () => {
    const day = '2026-12-08'
    const task = homework({ cycle: 'custom', start_date: day, end_date: '2026-12-15', times_per_week: 1 }, day)
    const binding = task.practice_binding!
    binding.rows = Array.from({ length: 23 }, (_, index) => ({ id: String(index + 1), label: `句子 ${index + 1}`, values: { key: String(index + 1) } }))
    binding.progression = { ...binding.progression!, mode: 'daily', amount: 3 }
    const tree = newTree(day)
    schedule(tree, [task], day, '2026-12-14')
    const [step] = tree.steps
    step.scheduled = step.planned = '2026-12-12'
    step.practice = calendarPractice(binding, step.scheduled, step.occurrence)
    const started = structuredClone(tree)
    started.steps[0].boardProgress = [{ unitId: 'minute:0', day }]

    schedule(tree, [task], day, '2026-12-14')
    schedule(started, [task], day, '2026-12-14')
    expect(step.practice?.row?.id).toBe('1')
    expect(started.steps[0].practice?.row?.id).toBe('13')
  })

  it('keeps the completed current assignment on the card when an earlier one is still pending', () => {
    const task = homework({ include_weekends: true })
    const tree = newTree('2026-11-16')
    schedule(tree, [task], tree.today, '2026-11-19')
    tree.today = '2026-11-18'
    const current = tree.steps.find(step => step.scheduled === tree.today)!
    current.end = '2026-11-18T04:00:00Z'
    current.practice!.items![0].row.label = '已分配的课程'
    const preview = previewHomeworkCard(tree, task)
    expect(preview?.step?.id).toBe(current.id)
    expect(preview?.content?.items?.[0].row.label).toBe('已分配的课程')
  })

  it('uses the generated weekly start when deriving a missing weekly card snapshot', () => {
    const task = homework({ cycle: 'weekly', start_weekday: 1, end_weekday: 5, times_per_week: 1 })
    task.practice_binding!.progression!.mode = 'daily'
    const tree = newTree('2026-11-19')
    expect(previewHomeworkCard(tree, task)?.content?.row?.id).toBe('1')
  })

  it('advances on weekday assignments only, including a weekend anchor', () => {
    const task = homework({}, '2026-11-21')
    expect(rowOn(task, '2026-11-23')).toBe('1')
    expect(rowOn(task, '2026-11-27')).toBe('5')
    expect(rowOn(task, '2026-11-30')).toBe('6')
  })

  it('groups two course batches into each weekly occurrence and preserves them after rescheduling', () => {
    const task = homework({ cycle: 'weekly', start_weekday: 1, end_weekday: 5, times_per_week: 2 })
    const tree = newTree('2026-11-16')
    schedule(tree, [task], tree.today, '2026-11-27')
    expect(tree.steps.map(step => [step.scheduled, step.practice?.items?.map(item => item.row.id)])).toEqual([
      ['2026-11-16', ['1', '2']], ['2026-11-23', ['3', '4']],
    ])
    const second = tree.steps[1]
    const savedPractice = structuredClone(second.practice)
    second.scheduled = second.planned = '2026-12-03'
    delete second.practice
    expect(previewPractice(tree, second, task)?.rows?.map(row => row.id)).toEqual(['3', '4'])
    schedule(tree, [task], tree.today, '2026-11-27')
    expect(tree.steps).toHaveLength(2)
    expect(second.practice).toEqual(savedPractice)
  })

  it('starts at the active window when saved midway through a period', () => {
    const task = homework({ cycle: 'weekly', start_weekday: 1, end_weekday: 5, times_per_week: 2 }, '2026-11-19')
    expect(rowOn(task, '2026-11-19', 'homework/weekly/2026-11-16/1')).toBe('1')
    expect(rowOn(task, '2026-11-23', 'homework/weekly/2026-11-23/0')).toBe('2')
  })

  it('starts at the next window when saved outside the weekly schedule', () => {
    const task = homework({ cycle: 'weekly', start_weekday: 1, end_weekday: 5, times_per_week: 2 }, '2026-11-21')
    expect(rowOn(task, '2026-11-23')).toBe('1')
    expect(rowOn(task, '2026-11-25')).toBe('2')
  })

  it('advances once per three-week assignment, not once per execution day', () => {
    const task = homework({ cycle: 'three_weekly', start_date: '2026-11-04', times_per_cycle: 1 }, '2026-11-18')
    expect(rowOn(task, '2026-11-24')).toBe('1')
    expect(rowOn(task, '2026-11-25')).toBe('2')
    expect(rowOn(task, '2026-12-15')).toBe('2')
    expect(rowOn(task, '2026-12-16')).toBe('3')
  })

  it('handles calendar months and a shortened final custom period', () => {
    const monthly = homework({ cycle: 'monthly', times_per_cycle: 2 }, '2026-11-20')
    expect(rowOn(monthly, '2026-11-30')).toBe('1')
    expect(rowOn(monthly, '2026-12-01')).toBe('2')
    expect(rowOn(monthly, '2026-12-16')).toBe('3')
    const custom = homework({ cycle: 'custom', start_date: '2026-11-16', end_date: '2026-11-24', times_per_week: 2 })
    expect(['2026-11-16', '2026-11-19', '2026-11-23', '2026-11-24'].map(day => rowOn(custom, day))).toEqual(['1', '2', '3', '4'])
  })

  it('preserves partial final batches and does not wrap exhausted courses', () => {
    const task = homework()
    const binding = task.practice_binding!
    binding.progression!.amount = 5
    expect(scheduledPracticeRow(binding, '2026-11-18').rows.map(row => row.id)).toEqual(['11', '12'])
    expect(scheduledPracticeRow(binding, '2026-11-19').exhausted).toBe(true)
    binding.progression!.enabled = false
    expect(rowOn(task, '2026-12-01')).toBe('1')
  })

  it('updates pending snapshots after a rule switch without regenerating or moving work', () => {
    const task = homework()
    const binding = task.practice_binding as PracticeBinding
    binding.progression!.enabled = false
    const tree = newTree('2026-11-16')
    schedule(tree, [task], tree.today, '2026-11-18')
    const ids = tree.steps.map(step => step.id)
    tree.steps[0].end = tree.today
    tree.steps[2].planned = '2026-11-24'
    const completed = structuredClone(tree.steps[0])
    binding.key = '22222222-2222-4222-8222-222222222222'
    binding.progression!.enabled = true
    schedule(tree, [task], tree.today, '2026-11-18')
    expect(tree.steps.map(step => step.id)).toEqual(ids)
    expect(tree.steps[0]).toEqual(completed)
    expect(tree.steps.slice(1).map(step => step.practice?.row?.id)).toEqual(['2', '3'])
    expect(tree.steps[2].planned).toBe('2026-11-24')
  })

  it('keeps split parts and started flower sessions on the same saved course', () => {
    const daily = homework({ estimated_minutes: 90 })
    const tree = newTree('2026-11-16')
    schedule(tree, [daily], tree.today, '2026-11-17')
    expect(tree.steps.map(step => step.practice?.row?.id)).toEqual(['1', '1', '2', '2'])
    const weekly = homework({ cycle: 'weekly', start_weekday: 1, end_weekday: 5, times_per_week: 1 })
    const flowerTree = newTree('2026-11-16')
    schedule(flowerTree, [weekly], flowerTree.today, flowerTree.today)
    const step = flowerTree.steps[0]
    step.flowers!.availableFrom = '2026-11-17'
    step.scheduled = step.planned = '2026-11-17'
    const before = structuredClone(step.practice)
    weekly.practice_binding!.key = 'changed'
    weekly.practice_binding!.startId = '5'
    schedule(flowerTree, [weekly], flowerTree.today, '2026-11-23')
    expect(step.practice).toEqual(before)
  })
})
