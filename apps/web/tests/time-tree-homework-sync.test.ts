import { describe, expect, it } from 'vitest'
import type { PracticeBinding } from '@rosie/tasks'
import { EMPTY_HOMEWORK, type Homework } from '../../../packages/tasks/src/homework'
import { act, newTree, roll } from '@/lib/time-tree/engine'
import { homeworkBoardUnits } from '@/lib/time-tree/homeworkBoardUnits'
import { schedule } from '@/lib/time-tree/schedule'
import { bindPractice } from '@/lib/time-tree/practice'
import { previewPractice } from '@/lib/time-tree/practicePreview'

function template(): Homework {
  return {
    ...EMPTY_HOMEWORK, id: 'homework', user_id: 'child', name: '旧作业',
    created_at: '2026-11-16T00:00:00Z', updated_at: '2026-11-16T00:00:00Z',
    practice_binding: {
      key: 'old', entryId: 'entry', name: '阅读', path: '/english/{key}',
      rows: [{ id: 'a', label: '旧内容', values: { key: 'a' } }], startId: 'a',
      progression: { enabled: false, mode: 'daily', amount: 1, weekday: 1, anchorDate: '2026-11-16', skipWeekends: false },
    },
  }
}

describe('homework content synchronization', () => {
  it('records plan minutes, allows undo before settlement, and locks the completed step', () => {
    const day = '2026-11-16'
    const at = day + 'T04:00:00Z'
    const tree = newTree(day)
    const homework = { ...template(), cycle: 'daily' as const, estimated_minutes: 20, practice_binding: null }
    schedule(tree, [homework], day, day)
    const [step] = tree.steps
    const { unitIds } = homeworkBoardUnits(step, day)
    const firstTen = unitIds.slice(0, 10)
    const remaining = unitIds.slice(10)
    const submit = (unitIds: string[], complete: boolean) =>
      act(tree, { kind: 'boardProgress', id: step.id, boardProgress: { unitIds, complete } }, at)

    submit(firstTen, true)
    expect(homeworkBoardUnits(step, day)).toMatchObject({ unit: 'm', unitIds, completedUnitIds: firstTen, undoableUnitIds: firstTen })
    expect(unitIds).toHaveLength(20)
    expect(step).toMatchObject({ start: null, end: null })
    expect(tree).toMatchObject({ sun: 0, water: 0, tomatoWallet: { earned: 0 }, diary: [] })

    submit(firstTen, false)
    expect(homeworkBoardUnits(step, day)).toMatchObject({ completedUnitIds: [], undoableUnitIds: [] })
    submit(firstTen, true)
    submit(remaining, true)

    expect(step).toMatchObject({ start: null, end: day, popped: true })
    expect(homeworkBoardUnits(step, day)).toMatchObject({ locked: true, completedUnitIds: unitIds, undoableUnitIds: [] })
    expect(tree.sun).toBeGreaterThan(0)
    expect(tree.tomatoWallet?.earned).toBe(0)
    const rewards = { sun: tree.sun, water: tree.water, tomatoes: tree.tomatoWallet?.earned, diary: [...(tree.diary ?? [])] }
    expect(() => submit(remaining, true)).toThrow('已结算')
    expect(() => submit(firstTen, false)).toThrow('已结算')
    expect({ sun: tree.sun, water: tree.water, tomatoes: tree.tomatoWallet?.earned, diary: tree.diary }).toEqual(rewards)
  })

  it('pops life tasks once without timing, grants rewards and settles their fruit', () => {
    const tree = newTree('2026-11-16')
    const life: Homework = { ...template(), subject: 'life', estimated_minutes: 90 }
    schedule(tree, [life], tree.today, '2026-11-22')
    expect(tree.steps).toHaveLength(1)
    const step = tree.steps[0]
    act(tree, { kind: 'pop', id: step.id }, '2026-11-16T04:00:00Z')
    expect(step).toMatchObject({ start: null, end: '2026-11-16', popped: true, slot: null, sun: 1, water: 1 })
    const before = structuredClone(tree)
    act(tree, { kind: 'pop', id: step.id }, '2026-11-16T04:00:01Z')
    expect(tree.sun).toBe(before.sun)
    expect(tree.water).toBe(before.water)
    expect(tree.diary).toEqual(before.diary)
    roll(tree, '2026-11-17')
    expect(tree.apples).toHaveLength(1)
    expect(tree.apples[0].kind).toBe('life')
    schedule(tree, [life], tree.today, '2026-11-23')
    expect(tree.steps.filter(s => !s.end)).toHaveLength(1)
    expect(tree.steps.find(s => !s.end)?.scheduled).toBe('2026-11-17')
  })

  it('expires unpopped life tasks without reward and renews daily until disabled', () => {
    const tree = newTree('2026-11-20')
    const life: Homework = { ...template(), subject: 'life', cycle: 'weekly', start_weekday: 1, end_weekday: 5, times_per_week: 1 }
    schedule(tree, [life], tree.today, '2026-11-26')
    expect(tree.steps).toHaveLength(1)
    roll(tree, '2026-11-21')
    expect(tree.steps).toHaveLength(0)
    expect(tree.sun).toBe(0)
    expect(tree.water).toBe(0)
    expect(tree.diary).toEqual([])
    schedule(tree, [life], tree.today, '2026-11-27')
    expect(tree.steps).toHaveLength(1)
    expect(tree.steps[0].scheduled).toBe('2026-11-21')
    expect(() => act(tree, { kind: 'start', id: tree.steps[0].id }, '2026-11-21T04:00:00Z')).toThrow()
    schedule(tree, [], tree.today, '2026-11-27')
    expect(tree.steps).toHaveLength(0)
  })
  it('updates unfinished and running content without changing completed work or execution records', () => {
    const tree = newTree('2026-11-16')
    const homework = template()
    schedule(tree, [homework], '2026-11-16', '2026-11-18')
    const [completed, running, pending] = tree.steps
    completed.end = '2026-11-16'
    const completedBefore = structuredClone(completed)
    running.start = '2026-11-16T02:00:00Z'
    running.planNote = '保留本次备注'
    pending.planned = '2026-11-20'
    homework.name = '新作业'
    homework.notes = '新的说明'
    homework.practice_binding = {
      ...homework.practice_binding as PracticeBinding, key: 'new',
      rows: [{ id: 'b', label: '新内容', values: { key: 'b' } }], startId: 'b',
    }

    schedule(tree, [homework], '2026-11-16', '2026-11-18')

    expect(tree.steps).toHaveLength(3)
    expect(completed).toEqual(completedBefore)
    expect(running).toMatchObject({ name: '新作业', notes: '新的说明', start: '2026-11-16T02:00:00Z', planNote: '保留本次备注', practice: { key: 'new', row: { id: 'b' } } })
    expect(pending).toMatchObject({ planned: '2026-11-20', practice: { row: { id: 'b' } } })
    const after = structuredClone(tree)
    schedule(tree, [homework], '2026-11-16', '2026-11-18')
    expect(tree).toEqual(after)
  })

  it('resets from today by planned date and preserves wilted questions during makeup', () => {
    const tree = newTree('2026-11-16')
    const homework = template()
    schedule(tree, [homework], tree.today, '2026-11-19')
    const [movedToToday, today, wilted, future] = tree.steps
    tree.today = '2026-11-17'
    movedToToday.planned = tree.today
    wilted.planned = '2026-11-16'
    wilted.start = '2026-11-17T02:00:00Z'
    wilted.practice!.questions = { completed: ['a'], added: [] }
    const before = structuredClone(wilted)
    homework.practice_binding = { ...homework.practice_binding!, key: 'new', name: '新入口',
      startId: 'b', rows: [{ id: 'b', label: '新题', values: { key: 'b' } }] }

    schedule(tree, [homework], tree.today, '2026-11-19')
    expect(wilted).toEqual(before)
    expect(previewPractice(tree, wilted, homework)?.row?.id).toBe('a')
    bindPractice(tree, wilted, homework)
    expect(wilted).toEqual(before)
    for (const step of [movedToToday, today, future])
      expect(step.practice).toMatchObject({ key: 'new', row: { id: 'b' } })
  })

  it('uses the original entry when previewing and starting unbound legacy makeup', () => {
    const tree = newTree('2026-11-16')
    const homework = template()
    const original = homework.practice_binding!
    homework.practice_binding = { ...original, key: '11111111-1111-4111-8111-111111111111', progression: undefined }
    schedule(tree, [homework], tree.today, '2026-11-17')
    const wilted = tree.steps[0]
    tree.today = '2026-11-17'
    homework.practice_binding = { ...original, key: '22222222-2222-4222-8222-222222222222',
      startId: 'b', rows: [{ id: 'b', label: '新题', values: { key: 'b' } }] }
    schedule(tree, [homework], tree.today, tree.today)

    expect(wilted.practice).toBeUndefined()
    expect(previewPractice(tree, wilted, homework)?.row?.id).toBe('a')
    bindPractice(tree, wilted, homework)
    expect(wilted.practice).toMatchObject({ row: { id: 'a' } })
    expect(tree.steps[1].practice?.row?.id).toBe('b')
  })

  it('releases an obsolete legacy reservation when unfinished work changes to calendar content', () => {
    const tree = newTree('2026-11-16')
    const homework = template()
    schedule(tree, [homework], tree.today, tree.today)
    const step = tree.steps[0]
    step.practice = { ...step.practice!, key: 'legacy', calendarBased: false }
    tree.practiceProgress = { legacy: { binding: homework.practice_binding!, nextId: 'a', exhausted: false, activeOccurrence: step.occurrence } }
    schedule(tree, [homework], tree.today, tree.today)
    expect(tree.practiceProgress.legacy).toMatchObject({ activeOccurrence: null, nextId: 'a', exhausted: false })
    expect(step.practice).toMatchObject({ key: 'old', calendarBased: true })
  })

  it('keeps completed split parts unchanged when the remaining part changes subject and content', () => {
    const tree = newTree('2026-11-16')
    const homework = { ...template(), estimated_minutes: 90 }
    schedule(tree, [homework], tree.today, tree.today)
    const [done, pending] = tree.steps
    done.end = tree.today
    const before = structuredClone(done)
    homework.name = '新任务'
    homework.subject = 'english'
    homework.priority = 'P0'
    homework.practice_binding = null
    schedule(tree, [homework], tree.today, tree.today)
    expect(done).toEqual(before)
    expect(pending).toMatchObject({ name: '新任务（2/2）', subject: 'english', priority: 'P0', practice: null, minutes: 30 })
  })

  it('adds a newly saved template without duplicating existing occurrences', () => {
    const tree = newTree('2026-11-16')
    const homework = template()
    schedule(tree, [homework], tree.today, tree.today)
    const added = { ...homework, id: 'added', name: '新增作业' }
    schedule(tree, [homework, added], tree.today, tree.today)
    schedule(tree, [homework, added], tree.today, tree.today)
    expect(tree.steps.map(step => step.name)).toEqual(['旧作业', '新增作业'])
  })
})
