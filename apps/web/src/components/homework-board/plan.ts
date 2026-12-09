import type { WeeklyPlan } from '@rosie/core'
import { homeworkDayCount, homeworkIncludesWeekends, homeworkPeriod, isHomeworkWeekend, nextHomeworkDate,
  WEEKLY_HOMEWORK_ORDINAL, type Homework } from '@rosie/tasks'
import { treeDates } from '@/components/time-tree/useTimeTree'
import { isDailyEnglishPlanPath, weeklyPlanForDate, weeklyPlanPracticeTarget } from '@/components/time-tree/weeklyPlanPractice'
import { previewPeriodicHomeworkPlan, usesPeriodicHomework } from '@/lib/time-tree/periodicHomework'
import { previewHomeworkPractice, previewPractice } from '@/lib/time-tree/practicePreview'
import { dayOf, shift, type TreeData, type WorkStep } from '@/lib/time-tree/types'

const subjects = {
  chinese: { label: '语文', color: 'rose' },
  math: { label: '数学', color: 'blue' },
  english: { label: '英语', color: 'emerald' },
  life: { label: '习惯', color: 'emerald' },
} as const

type Quantity = { value: number; unit: '题' | '句' | '词' | '次' | '组' | '项' }
type BoardWordPlan = Pick<WeeklyPlan, 'id' | 'weekStart' | 'days' | 'planKind'>
type Practice = Pick<NonNullable<WorkStep['practice']>, 'row' | 'items' | 'exhausted'> & { href?: string | null }
type Period = NonNullable<ReturnType<typeof homeworkPeriod>>
type BoardCell = {
  id: string
  date: string
  startDate: string
  endDate: string
  capacity: number
  minutesPerUnit: number
  completed: number
  canMakeUpNextDay?: boolean
  isStarred: boolean
  isCatchUp: boolean
}

function share(total: number, days: number, index: number) {
  const remainder = total % days
  return Math.floor(total / days) + Math.ceil(remainder * (index + 1) / days) - Math.ceil(remainder * index / days)
}

function practiceQuantity(practice: Practice | null | undefined, date: string, wordPlans?: readonly BoardWordPlan[]): Quantity | undefined {
  if (!practice) return undefined
  if (practice.exhausted) return { value: 0, unit: '项' }
  const items = practice.items?.length ? practice.items : [{ row: practice.row, href: practice.href }]
  const wordTargets = items.map(item => {
    const target = weeklyPlanPracticeTarget(item)
    if (target) return target
    return isDailyEnglishPlanPath(item.href) ? { planId: weeklyPlanForDate(wordPlans ?? [], date)?.id, date } : null
  })
  if (wordTargets.every(target => target !== null)) {
    if (!wordPlans) return undefined
    const words = new Set(wordTargets.flatMap(target =>
      wordPlans.find(plan => plan.id === target?.planId)?.days.find(day => day.date === target?.date)?.newWordKeys ?? []))
    return { value: words.size, unit: '词' }
  }

  const rows = items.flatMap(item => item.row ? [item.row] : [])
  if (!rows.length || rows.length !== items.length) return undefined
  if (rows.every(row => row.values.problemId)) {
    const problems = new Set(rows.map(({ values }) => JSON.stringify([values.grade, values.seq, values.section, values.problemId])))
    return { value: problems.size, unit: '题' }
  }
  if (rows.every(row => row.values.sentenceId)) {
    const sentences = new Set(rows.map(({ values }) => JSON.stringify([values.key, values.sentenceId])))
    return { value: sentences.size, unit: '句' }
  }
  if (rows.every(row => row.values.word)) {
    return { value: new Set(rows.map(row => row.values.word)).size, unit: '词' }
  }
  return undefined
}

function periodQuantity(homework: Homework, period: Period, start: string, steps: WorkStep[], tree: TreeData | null,
  wordPlans?: readonly BoardWordPlan[]): Quantity | undefined {
  if (homework.completion_mode === 'count') {
    if (homework.cycle === 'custom') return { value: 1, unit: '次' }
    const value = homework.cycle === 'weekly' ? homework.times_per_week : homework.times_per_cycle
    return value ? { value, unit: '次' } : undefined
  }

  if (homework.completion_mode === 'checklist' && usesPeriodicHomework(homework)) {
    const saved = steps.find(step => step.periodic?.mode === 'checklist')
    if (saved?.periodic) {
      return practiceQuantity(saved.practice, start, wordPlans) ?? { value: saved.periodic.target, unit: '项' }
    }
    const plan = tree && previewPeriodicHomeworkPlan(tree, homework, period)
    if (plan) return practiceQuantity(plan.practice, start, wordPlans) ?? { value: plan.groups.length, unit: '项' }
    if (tree && homework.practice_binding?.rows.length) return { value: 0, unit: '项' }
  }

  if (!homework.completion_mode && (homework.cycle === 'daily' || homework.cycle === 'weekly')) {
    const occurrence = [homework.id, homework.cycle, period.start, homework.cycle === 'weekly' ? WEEKLY_HOMEWORK_ORDINAL : '0'].join('/')
    const step = steps.find(item => item.occurrence === occurrence && item.practice !== undefined) ??
      steps.find(item => item.occurrence === occurrence)
    const date = step?.scheduled ?? start
    const practice = step && tree ? previewPractice(tree, step, homework)
      : previewHomeworkPractice(tree ?? {}, homework.practice_binding, date, occurrence)
    const quantity = practiceQuantity(practice, date, wordPlans)
    if (quantity) return quantity
    const path = homework.practice_binding?.path
    if (isDailyEnglishPlanPath(path)) return practiceQuantity({ row: null, href: path, exhausted: false }, date, wordPlans)
  }

  if (!homework.completion_mode && homework.cycle !== 'daily') {
    const progression = homework.practice_binding?.progression
    if (homework.cycle !== 'weekly' || (progression?.enabled && progression.mode === 'homework')) {
      return { value: period.count, unit: homework.cycle === 'weekly' ? '组' : '次' }
    }
  }
  return undefined
}

function planCell(homework: Homework, day: string, created: string, quantityForWindow: (period: Period, start: string) => Quantity | undefined) {
  const includeWeekends = homeworkIncludesWeekends(homework)
  if (day < created || !includeWeekends && isHomeworkWeekend(day)) return null
  if (homework.subject === 'life') return { capacity: 1, unit: '项', start: day, deadline: day, minutesPerUnit: 0 }

  const period = homeworkPeriod(homework, day)
  if (!period || day > period.end) return null

  const start = nextHomeworkDate(period.start < created ? created : period.start, includeWeekends)
  const days = homeworkDayCount(start, period.end, includeWeekends)
  const index = homeworkDayCount(start, day, includeWeekends) - 1
  const cycleBudget = homework.cycle === 'weekly' || !!homework.completion_mode
  const totalMinutes = homework.estimated_minutes * (cycleBudget ? 1 : period.count)
  const totalQuantity = quantityForWindow(period, start)
  if (totalQuantity) {
    const capacity = share(totalQuantity.value, days, index)
    const minutesPerUnit = totalQuantity.value > 0 ? totalMinutes / totalQuantity.value : 0
    return { capacity, unit: totalQuantity.unit, start, deadline: period.end, minutesPerUnit }
  }

  const capacity = share(totalMinutes, days, index)
  if (capacity) return { capacity, unit: 'm', start, deadline: period.end, minutesPerUnit: 1 }
  return !totalMinutes && !index ? { capacity: 1, unit: '项', start, deadline: period.end, minutesPerUnit: 0 } : null
}

export function makeBoardTasks(homework: Homework[], tree: TreeData | null, today: string, wordPlans?: readonly BoardWordPlan[]) {
  const dates = treeDates(shift(today, -2), shift(today, 18))
  const stepsByWindow = new Map<string, WorkStep[]>()
  for (const step of tree?.steps ?? []) {
    if (step.skipped) continue
    const key = step.occurrence.split('/').slice(0, 3).join('/')
    const steps = stepsByWindow.get(key) ?? []
    steps.push(step)
    stepsByWindow.set(key, steps)
  }
  const quantityCellIds: string[] = []
  const tasks = homework.flatMap(item => {
    if (!item.enabled) return []
    const created = dayOf(item.created_at)
    const byUnit = new Map<string, BoardCell[]>()
    const quantities = new Map<string, Quantity | undefined>()
    function quantityForWindow(period: Period, start: string) {
      if (!quantities.has(period.start)) {
        const steps = stepsByWindow.get(`${item.id}/${item.cycle}/${period.start}`) ?? []
        quantities.set(period.start, periodQuantity(item, period, start, steps, tree, wordPlans))
      }
      return quantities.get(period.start)
    }
    for (const date of dates) {
      const cell = planCell(item, date, created, quantityForWindow)
      if (!cell) continue
      const id = `${item.id}/${date}`
      if (cell.unit !== 'm') quantityCellIds.push(id)
      if (!cell.capacity) continue
      const cells = byUnit.get(cell.unit) ?? []
      cells.push({
        id,
        date,
        startDate: cell.start,
        endDate: cell.deadline,
        capacity: cell.capacity,
        minutesPerUnit: cell.minutesPerUnit,
        completed: 0,
        canMakeUpNextDay: item.subject !== 'life' && item.cycle === 'daily' && cell.start === cell.deadline,
        isStarred: false,
        isCatchUp: false,
      })
      byUnit.set(cell.unit, cells)
    }
    const subject = subjects[item.subject]
    return [...byUnit].map(([unit, cells]) => {
      const sizes = cells.map(cell => cell.capacity)
      const smallest = Math.min(...sizes)
      const largest = Math.max(...sizes)
      return {
        id: `${item.id}/${unit}`,
        title: item.name,
        priority: item.priority,
        optional: item.subject === 'life',
        ...(!homeworkIncludesWeekends(item) ? { weekdaysOnly: true as const } : {}),
        subject: subject.label,
        color: subject.color,
        mode: unit === 'm' ? 'duration' : 'count',
        atomicStep: unit === 'm' ? 10 : 1,
        quantityUnit: unit,
        unitPerBlock: smallest === largest ? smallest : `${smallest}–${largest}`,
        startDate: cells[0].startDate,
        endDate: cells[cells.length - 1].endDate,
        cells,
      }
    })
  })
  return { tasks, quantityCellIds }
}
