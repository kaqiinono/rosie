import { describe, expect, it } from 'vitest'
import { EMPTY_HOMEWORK, type Homework } from '../../../packages/tasks/src/homework'
import { act, newTree, roll } from '@/lib/time-tree/engine'
import { schedule } from '@/lib/time-tree/schedule'

const monday = '2026-11-16'
const now = monday + 'T02:00:00Z'

function weekly(overrides: Partial<Homework> = {}): Homework {
  return {
    ...EMPTY_HOMEWORK, id: 'writing', name: '看图写话', user_id: 'child',
    cycle: 'weekly', completion_mode: 'count', estimated_minutes: 0, times_per_week: 3,
    start_weekday: 1, end_weekday: 1, created_at: now, updated_at: now, ...overrides,
  }
}

describe('周期作业完成目标', () => {
  it('counts several repetitions on one day and preserves the deadline result during makeup', () => {
    const tree = newTree(monday)
    schedule(tree, [weekly()], monday, '2026-11-23')
    const [step, nextWeek] = tree.steps
    const repeat = (expectedCount: number, at: string) =>
      act(tree, { id: step.id, kind: 'periodicProgress', periodicEdit: 'repeat', expectedCount }, at)
    expect(() => act(tree, { id: step.id, kind: 'completeUntimed' }, now)).toThrow()
    repeat(0, now)
    expect(() => repeat(0, now)).toThrow()
    repeat(1, now)
    expect(step.end).toBeNull()
    roll(tree, '2026-11-17')
    repeat(2, '2026-11-17T02:00:00Z')
    expect(step.periodic?.atDeadline?.repetitions).toBe(2)
    expect(step.end).toBe('2026-11-17')
    expect(step.flowers?.complete).toBe(true)
    expect(nextWeek.periodic?.repetitions).toEqual([])
  })

  it('freezes two weeks of lesson rows, unlocks the next lesson on its date, and settles after the final confirmation', () => {
    const tree = newTree(monday)
    const homework = weekly({
      cycle: 'biweekly', completion_mode: 'checklist', times_per_week: null, times_per_cycle: 1,
      start_date: monday, start_weekday: null, end_weekday: null, subject: 'english',
      practice_binding: {
        key: 'reading', entryId: 'sentences', name: '逐句听读', path: '/english/{key}',
        rows: ['a1', 'b1', 'a2'].map(id => ({
          id, label: id, values: { key: id[0], sentenceId: id[1], stage: '5A', lesson: id[0] },
        })), startId: 'a1',
        progression: { enabled: true, mode: 'weekly', amount: 1, weekday: 1, anchorDate: monday, skipWeekends: false },
      },
    })
    schedule(tree, [homework], monday, monday)
    const step = tree.steps[0]
    const [first, second] = step.periodic!.groups
    expect(first.rowIds).toEqual(['a1', 'a2'])
    const mark = (rowId: string, periodicEdit: 'check' | 'finishGroup') =>
      act(tree, { id: step.id, kind: 'periodicProgress', rowId, periodicEdit }, tree.today + 'T02:00:00Z')
    mark('a2', 'check')
    expect(() => mark(first.id, 'finishGroup')).toThrow()
    expect(() => mark('b1', 'check')).toThrow()
    mark('a1', 'check')
    mark(first.id, 'finishGroup')
    expect(step.end).toBeNull()
    roll(tree, '2026-11-23')
    mark('b1', 'check')
    mark(second.id, 'finishGroup')
    expect(step.flowers?.complete).toBe(true)
    expect(step.periodic?.completed).toEqual([first.id, second.id])
  })
})
