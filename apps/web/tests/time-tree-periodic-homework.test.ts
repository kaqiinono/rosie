import { describe, expect, it } from 'vitest'
import { EMPTY_HOMEWORK, type Homework } from '../../../packages/tasks/src/homework'
import { act, newTree, roll } from '@/lib/time-tree/engine'
import { schedule } from '@/lib/time-tree/schedule'
import { periodicProgressLabel } from '@/components/time-tree/kidStepCopy'
import { sceneState } from '@/components/time-tree/sceneState'
import { savedCountFlowerToday } from '@/lib/time-tree/flowers'
import { boardProgressRecorded } from '@/lib/time-tree/homeworkBoardUnits'
import { nextPeriodicCourseStart, reviseCustomHomeworkStart } from '@/lib/time-tree/periodicHomework'
import { makeFormalBoardTasks } from '@/components/homework-board/formalPlan'
import { homeworkDayPlans } from '@/components/homework-board/dailyPlan'

const monday = '2026-11-16'
const now = monday + 'T02:00:00Z'

function weekly(overrides: Partial<Homework> = {}): Homework {
  return {
    ...EMPTY_HOMEWORK, id: 'writing', name: '看图写话', user_id: 'child',
    cycle: 'weekly', completion_mode: 'count', estimated_minutes: 0, times_per_week: 3,
    start_weekday: 1, end_weekday: 1, created_at: now, updated_at: now, ...overrides,
  }
}

function workbook(): Homework {
  return weekly({
    subject: 'english', cycle: 'custom', completion_mode: 'checklist', times_per_week: null,
    start_date: monday, end_date: '2026-11-22', estimated_minutes: 30,
    practice_binding: {
      key: 'workbook', entryId: 'workbook', name: 'Workbook', path: '/english/{key}',
      rows: ['A', 'B', 'C'].map(id => ({ id, label: id, values: { key: id } })), startId: 'A',
      progression: { enabled: true, mode: 'daily', amount: 1, weekday: 1, anchorDate: monday, skipWeekends: false },
    },
  })
}

describe('周期作业完成目标', () => {
  it('starts a new custom workbook on the last day of a closed weekly window', () => {
    const previousStart = '2026-12-02'
    const tuesday = '2026-12-08'
    const wednesday = '2026-12-09'
    const tree = newTree(previousStart)
    const weeklyTask = weekly({ start_weekday: 3, end_weekday: 2, times_per_week: 1 })
    schedule(tree, [weeklyTask], previousStart, wednesday)
    const previous = tree.steps.find(step => step.scheduled === previousStart)!
    const stale = tree.steps.find(step => step.scheduled === wednesday)!
    previous.end = '2026-12-05'
    previous.settled = true
    delete previous.periodic
    roll(tree, tuesday)
    const history = structuredClone(previous)

    const custom = { ...workbook(), start_date: tuesday, end_date: wednesday }
    schedule(tree, [custom], tuesday, wednesday)

    expect(tree.steps.find(step => step.id === previous.id)).toEqual(history)
    expect(tree.steps.some(step => step.id === stale.id)).toBe(false)
    const active = tree.steps.find(step => !step.end)!
    expect(active).toMatchObject({ scheduled: tuesday, planned: tuesday, deadline: wednesday })
    expect(active.periodic?.groups[0].availableFrom).toBe(tuesday)
  })

  it('moves only unfinished workbook units after a start date edit and keeps their occurrence and receipts', () => {
    const task = workbook()
    const tree = newTree(monday)
    const tuesday = '2026-11-17'
    const wednesday = '2026-11-18'
    schedule(tree, [task], monday, wednesday)
    const step = tree.steps[0]
    act(tree, { kind: 'boardProgress', id: step.id, boardProgress: { unitIds: ['group:A'], complete: true } }, now)
    step.boardSchedule = { 'group:B': { date: wednesday } }
    const receipts = structuredClone(step.boardProgress)
    const balance = { sun: tree.sun, water: tree.water }
    roll(tree, tuesday)

    const updated = { ...task, start_date: tuesday }
    schedule(tree, [updated], tuesday, wednesday)
    expect(tree.steps.map(item => item.id)).toEqual([step.id])
    expect(step.deadline).toBe(task.end_date)
    expect(step.boardProgress).toEqual(receipts)
    expect(step.periodic?.completed).toEqual(['A'])
    expect(tree).toMatchObject(balance)
    const plan = homeworkDayPlans(makeFormalBoardTasks([updated], tree)).get(step.id)
    expect(plan?.days.get(monday)).toMatchObject({ done: 1 })
    expect(plan?.days.get(tuesday)?.available).toEqual(['group:B'])
    expect(plan?.days.get(wednesday)).toMatchObject({ total: 1, done: 0 })

    // A later sync must not reapply this edit on top of an explicit board placement.
    step.boardSchedule!['group:B'] = { date: wednesday }
    schedule(tree, [updated], tuesday, wednesday)
    expect(step.boardSchedule!['group:B']).toEqual({ date: wednesday })
  })

  it('waits for the custom workbook timer to stop before applying its edited start', () => {
    const task = workbook()
    const tree = newTree(monday)
    const tuesday = '2026-11-17'
    schedule(tree, [task], monday, tuesday)
    const step = tree.steps[0]
    act(tree, { kind: 'start', id: step.id }, now)
    const updated = { ...task, start_date: tuesday }
    schedule(tree, [updated], monday, tuesday)
    expect(step.start).toBe(now)
    expect(step.periodic?.groups[0].availableFrom).toBe(monday)
    expect(step.periodic?.reviseStartAfterTimer).toBe(true)

    act(tree, { kind: 'stop', id: step.id, start: now }, monday + 'T02:05:00Z')
    reviseCustomHomeworkStart(tree, updated)
    expect(step.start).toBeNull()
    expect(step.planned).toBe(tuesday)
    expect(step.periodic?.groups[0].availableFrom).toBe(tuesday)
    expect(step.periodic?.reviseStartAfterTimer).toBeUndefined()
  })

  it('previews the upcoming course, the active final course, and the exhausted schedule', () => {
    const rows = ['A', 'B'].map(id => ({ id, label: id, values: { key: id, sentenceId: id } }))
    const start = '2026-11-20'
    const template = weekly({ cycle: 'three_weekly', start_date: start, times_per_cycle: 1,
      practice_binding: { key: 'courses', entryId: 'english', name: '英语', path: '/lesson/{key}', rows, startId: 'A',
        progression: { enabled: true, mode: 'homework', amount: 1, weekday: 1, anchorDate: monday, skipWeekends: false } },
    })
    const tree = newTree(monday)
    expect(nextPeriodicCourseStart(tree, template)?.date).toBe(start)
    expect(nextPeriodicCourseStart({ ...tree, today: start }, template)?.date).toBe('2026-12-11')
    expect(nextPeriodicCourseStart({ ...tree, today: '2026-12-12' }, template)).toEqual({ date: null, currentCourses: 1 })
    expect(nextPeriodicCourseStart({ ...tree, today: '2027-01-01' }, template)).toEqual({ date: null, currentCourses: 0 })

    const final = { ...template, practice_binding: { ...template.practice_binding!, startId: 'B' } }
    expect(nextPeriodicCourseStart(tree, final)?.date).toBe(start)
    expect(nextPeriodicCourseStart({ ...tree, today: start }, final)).toEqual({ date: null, currentCourses: 1 })
    expect(tree.periodicCourseAnchors).toBeUndefined()

    const friday = { ...final, cycle: 'weekly' as const, start_date: null, start_weekday: 5, end_weekday: 3 }
    expect(nextPeriodicCourseStart({ ...tree, today: '2026-11-19' }, {
      ...friday, practice_binding: { ...friday.practice_binding, progression: { ...friday.practice_binding.progression!, anchorDate: '2026-11-19' } },
    })?.date).toBe(start)
  })

  it('settles each board repetition through the same flower and tomato rules as the task list', () => {
    const template = weekly({ end_weekday: 5, estimated_minutes: 10 })
    const fromBoard = newTree(monday)
    schedule(fromBoard, [template], monday, monday)
    const fromList = structuredClone(fromBoard)
    for (let expectedCount = 0; expectedCount < 3; expectedCount++) {
      const step = fromList.steps.find(item => !item.end && item.periodic)!
      act(fromList, { kind: 'periodicProgress', periodicEdit: 'saveRepeat', id: step.id, expectedCount }, now)
    }

    const [original] = fromBoard.steps
    const unitIds = ['repeat:1', 'repeat:2', 'repeat:0']
    const checkIn = { kind: 'boardProgress', id: original.id, boardProgress: { unitIds, complete: true } } as const
    act(fromBoard, checkIn, now)
    expect(boardProgressRecorded(original, fromBoard.steps, unitIds, true)).toBe(true)
    expect(fromBoard.steps.map(step => step.stages.length)).toEqual([1, 1, 1])
    expect(fromBoard.sun).toBe(fromList.sun)
    expect(fromBoard.water).toBe(fromList.water)
    expect(fromBoard.tomatoWallet).toEqual(fromList.tomatoWallet)
    expect(() => act(fromBoard, checkIn, now)).toThrow('已结算')
  })

  it.each([
    { deadlineWeekday: 5, elapsedMinutes: 0, expected: 16 },
    { deadlineWeekday: 5, elapsedMinutes: 50, expected: 16 },
    { deadlineWeekday: 5, elapsedMinutes: 25, expected: 16 },
    { deadlineWeekday: 1, elapsedMinutes: 20, expected: 16 },
    { deadlineWeekday: 1, elapsedMinutes: 19, expected: 8 },
    { deadlineWeekday: 1, elapsedMinutes: 40, expected: 8 },
  ])('awards whole-task tomatoes once for $deadlineWeekday / $elapsedMinutes minutes', ({ deadlineWeekday, elapsedMinutes, expected }) => {
    const tree = newTree(monday)
    schedule(tree, [weekly({ subject: 'english', estimated_minutes: 40, times_per_week: 2, end_weekday: deadlineWeekday })], monday, monday)
    const step = tree.steps[0]
    if (elapsedMinutes) act(tree, { kind: 'start', id: step.id }, now)
    const end = new Date(Date.parse(now) + elapsedMinutes * 60_000).toISOString()
    const repeat = (expectedCount: number) => act(tree, { kind: 'periodicProgress', periodicEdit: 'repeat', expectedCount, id: step.id }, end)
    repeat(0)
    expect(tree.tomatoWallet?.earned).toBe(0)
    repeat(1)
    expect(step.tomatoes).toBe(expected)
    expect(tree.tomatoWallet?.earned).toBe(expected)
    act(tree, { kind: 'sync' }, end)
    expect(tree.tomatoWallet?.earned).toBe(expected)
  })

  it('keeps flowers on an unfinished leaf across midnight and ripens it when the final fixed task is made up', () => {
    const tree = newTree(monday)
    const fixed = weekly({ id: 'words', subject: 'english', cycle: 'daily', completion_mode: null, estimated_minutes: 10 })
    schedule(tree, [fixed, { ...fixed, id: 'review' }, weekly({ subject: 'math' })], monday, monday)
    const tasks = tree.steps.filter(step => step.occurrence.includes('/daily/'))
    const period = tree.steps.find(step => step.periodic)!
    act(tree, { kind: 'completeUntimed', id: tasks[0].id, popOnFinish: true }, now)
    roll(tree, '2026-11-17')
    expect(period.planned).toBe('2026-11-17')
    expect(sceneState(tree).flowers[0].dateKey).toBe(monday)
    expect(tree.apples).toHaveLength(0)
    act(tree, { kind: 'completeUntimed', id: tasks[1].id, popOnFinish: true }, '2026-11-17T03:00:00Z')
    expect(tree.rainbowLeafDays).toEqual([monday])
    expect(tree.apples.some(apple => apple.kind === 'rainbow' && apple.dateKey === monday)).toBe(true)
    expect(period.end).toBeNull()
  })

  it('places a moved task and a carried cycle session on their new leaf', () => {
    const tree = newTree(monday)
    const next = '2026-11-17'
    const at = next + 'T03:00:00Z'
    const fixed = weekly({ id: 'words', subject: 'english', cycle: 'daily', completion_mode: null, estimated_minutes: 10 })
    schedule(tree, [fixed, weekly({ subject: 'math', times_per_week: 1 })], monday, monday)
    const period = tree.steps.find(step => step.periodic)!
    const words = tree.steps.find(step => !step.periodic)!
    roll(tree, next)
    act(tree, { kind: 'move', id: words.id, day: next }, at)
    act(tree, { kind: 'periodicProgress', id: period.id, periodicEdit: 'repeat', expectedCount: 0 }, at)
    expect(sceneState(tree).flowers.map(f => f.dateKey)).toEqual([next])
    act(tree, { kind: 'completeUntimed', id: words.id, popOnFinish: true }, at)
    expect(tree.rainbowLeafDays).toEqual([next])
    expect(tree.apples.every(apple => apple.dateKey === next)).toBe(true)
  })

  it('keeps removed answers in history and counts only rows in the explicitly reset checklist', () => {
    const tree = newTree(monday)
    const rows = Array.from({ length: 15 }, (_, index) => {
      const id = 'H' + (index + 1)
      return { id, label: '第' + (index + 1) + '题', values: { grade: '2', seq: '14', section: 'homework', problemId: id } }
    })
    const binding = {
      key: 'original', entryId: 'math', name: '课后巩固', path: '/math/{problemId}', rows, startId: 'H1',
      progression: { enabled: true, mode: 'weekly' as const, weekday: 1, anchorDate: monday, skipWeekends: false },
    }
    const homework = weekly({ subject: 'math', completion_mode: 'checklist', practice_binding: binding })
    schedule(tree, [homework], monday, monday)
    const id = tree.steps[0].id
    act(tree, { kind: 'periodicProgress', periodicEdit: 'check', id, rowId: 'H7' }, now)
    const trimmed = { ...binding, key: 'trimmed', rows: rows.slice(7), startId: 'H8' }
    schedule(tree, [{ ...homework, practice_binding: trimmed }], monday, monday)
    expect(periodicProgressLabel(tree.steps[0])).toContain('1/15 题')
    const reset = { ...homework, practice_binding: { ...trimmed, key: 'reset', checklistResetKey: 'reset' } }
    schedule(tree, [reset], monday, monday)
    schedule(tree, [reset], monday, monday)
    const [step] = tree.steps
    expect(step.id).toBe(id)
    expect(step.practice?.items?.map(item => item.row.id)).toEqual(rows.slice(7).map(row => row.id))
    expect(periodicProgressLabel(step)).toContain('0/8 题')
    expect(step.periodic?.removedChecked).toEqual([{ id: 'H7', label: '第7题' }])
    act(tree, { kind: 'periodicProgress', periodicEdit: 'check', id, rowId: 'H8' }, now)
    schedule(tree, [{ ...homework, practice_binding: { ...binding, key: 'restored', checklistResetKey: 'restored' } }], monday, monday)
    expect(periodicProgressLabel(tree.steps[0])).toContain('2/15 题')
    expect(tree.steps[0].periodic?.removedChecked).toEqual([])
  })

  it.each([false, true])('starts a Friday–Wednesday checklist on the reset Sunday (already postponed: %s)', postponed => {
    const friday = '2026-11-27'
    const sunday = '2026-11-29'
    const nextFriday = '2026-12-04'
    const tree = newTree(friday)
    const daily = weekly({ cycle: 'daily', completion_mode: null, include_weekends: true })
    schedule(tree, [daily], friday, sunday)
    roll(tree, sunday)
    const history = structuredClone(tree.steps.filter(step => step.deadline < sunday))
    const homework = weekly({
      subject: 'math', name: '纳约作业', start_weekday: 5, end_weekday: 3, completion_mode: 'checklist',
      practice_binding: {
        key: 'reset', entryId: 'lessons', name: '数学课堂讲解', path: '/math/{seq}',
        rows: ['14', '15'].map(seq => ({ id: seq, label: seq, values: { grade: '2', seq, section: 'lesson' } })),
        startId: '14', progression: { enabled: true, mode: 'weekly', amount: 1, weekday: 5, anchorDate: sunday, skipWeekends: false },
      },
    })
    if (postponed) {
      // Previous releases persisted only next Friday's first course and no task for Sunday.
      const later = newTree(nextFriday)
      schedule(later, [homework], nextFriday, nextFriday)
      const { key, start } = later.periodicCourseAnchors![homework.id]
      tree.periodicCourseAnchors = { [homework.id]: { key, start } }
      tree.steps = [...tree.steps.filter(step => step.deadline < sunday), ...later.steps]
    }
    schedule(tree, [homework], sunday, nextFriday)
    schedule(tree, [homework], sunday, nextFriday)
    expect(tree.steps.filter(step => step.deadline < sunday)).toEqual(history)
    const current = tree.steps.filter(step => step.planned === sunday)
    expect(current).toHaveLength(1)
    expect(current[0]).toMatchObject({
      name: '纳约作业', deadline: '2026-12-02', practice: { row: { id: '14' } },
      periodic: { groups: [{ availableFrom: sunday }] },
    })
    expect(tree.steps.filter(step => step.planned === nextFriday).map(step => step.practice?.row?.id)).toEqual(['15'])
  })

  it('keeps the current daily session if it already started on the reset day', () => {
    const today = '2026-11-29'
    const tree = newTree(today)
    const daily = weekly({ cycle: 'daily', completion_mode: null, include_weekends: true, estimated_minutes: 20 })
    schedule(tree, [daily], today, today)
    const session = tree.steps[0]
    session.start = today + 'T02:00:00Z'
    const started = structuredClone(session)
    const homework = weekly({ start_weekday: 5, end_weekday: 3, updated_at: today + 'T03:00:00Z' })
    schedule(tree, [homework], today, '2026-12-04')
    expect(tree.steps.filter(step => step.planned === today)).toEqual([started])
    expect(tree.steps.filter(step => step.periodic).map(step => step.planned)).toEqual(['2026-12-04'])
  })

  it('starts with the selected course in the remaining week of a two-week window', () => {
    const tree = newTree(monday)
    const reset = '2026-11-25'
    roll(tree, reset)
    const homework = weekly({
      cycle: 'biweekly', completion_mode: 'checklist', start_date: monday, times_per_cycle: 1,
      practice_binding: {
        key: 'reading', entryId: 'sentences', name: '逐句听读', path: '/english/{key}',
        rows: ['a', 'b', 'c'].map(key => ({ id: key, label: key, values: { key, sentenceId: '1' } })),
        startId: 'a', progression: { enabled: true, mode: 'weekly', amount: 1, weekday: 1, anchorDate: reset, skipWeekends: false },
      },
    })
    schedule(tree, [homework], reset, '2026-11-30')
    expect(tree.steps.map(step => step.periodic?.groups.map(group => [group.rowIds[0], group.availableFrom]))).toEqual([
      [['a', reset]], [['b', '2026-11-30'], ['c', '2026-12-07']],
    ])
  })

  it('carries a started weekly goal into three dated flower saves and pays tomatoes only once', () => {
    const tree = newTree(monday)
    const template = weekly({ end_weekday: 7, estimated_minutes: 10 })
    schedule(tree, [{ ...template, completion_mode: null }], monday, monday)
    const id = tree.steps[0].id
    act(tree, { kind: 'start', id }, now)
    schedule(tree, [template], monday, monday)
    const save = (expectedCount: number, at: string) => {
      const step = tree.steps.find(item => !item.end && item.periodic)!
      const action = { kind: 'periodicProgress', periodicEdit: 'saveRepeat', expectedCount, id: step.id } as const
      act(tree, action, at)
      expect(step.stages).toEqual([0])
      expect(() => act(tree, action, at)).toThrow()
      return step
    }
    const first = save(0, monday + 'T02:04:00Z')
    expect(first.id).toBe(id)
    expect(first.flowers?.elapsedMs).toBe(240000)
    let active = tree.steps.find(step => !step.end)!
    expect(savedCountFlowerToday(active, monday)).toBe(true)
    expect(active.slot).toBeNull()
    expect(sceneState(tree).buds.some(bud => bud.id === active.id)).toBe(false)
    save(1, monday + 'T04:00:00Z')
    expect(tree.tomatoWallet?.earned).toBe(0)
    const nextDay = '2026-11-17'
    roll(tree, nextDay)
    act(tree, { kind: 'school' }, nextDay + 'T01:00:00Z')
    active = tree.steps.find(step => !step.end)!
    expect(savedCountFlowerToday(active, nextDay)).toBe(false)
    expect(active.slot).not.toBeNull()
    const final = save(2, nextDay + 'T02:00:00Z')
    expect(final.periodic?.repetitions.map(item => item.day)).toEqual([monday, monday, nextDay])
    expect(final.flowers?.complete).toBe(true)
    expect(tree.steps.some(step => !step.end)).toBe(false)
    expect(tree.tomatoWallet?.earned).toBe(4)
  })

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
