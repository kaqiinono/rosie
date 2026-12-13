import type { TodayPlanSubjectKey } from '@rosie/core'
import type { Homework, PracticeEntryRow } from '@rosie/tasks'
import { homeworkDayPlans } from '@/components/homework-board/dailyPlan'
import { makeFormalBoardTasks } from '@/components/homework-board/formalPlan'
import { isDailyEnglishPlanPath, weeklyPlanForDate, weeklyPlanPracticeTarget } from '@/components/time-tree/weeklyPlanPractice'
import { boardRepetitions } from './homeworkBoardUnits'
import type { PlanProgress } from './planProgress'
import { previewPractice } from './practicePreview'
import { dayOf, type TreeData, type WorkStep } from './types'

type Item = { href?: string | null; row?: PracticeEntryRow | null }
type Target = {
  subject: TodayPlanSubjectKey
  id: string
  done: boolean
  date?: string
  part?: string
  required?: string[]
}
type Matches = {
  actions: { id: string; unitIds: string[] }[]
  completed: Partial<Record<TodayPlanSubjectKey, string[]>>
}

function relevantStep(step: WorkStep, today: string) {
  if (step.crown || step.skipped || !step.planned || step.subject === 'life') return false
  if (step.start && (!Number.isFinite(Date.parse(step.start)) || dayOf(step.start) !== today)) return false
  if (step.end && (!Number.isFinite(Date.parse(step.end)) || dayOf(step.end) !== today) &&
    !step.boardProgress?.some(receipt => receipt.day === today)) return false
  // A postponed daily occurrence retains its original practice, even after a timer rollover.
  const [, cycle, day] = step.occurrence.split('/')
  if (cycle === 'daily' && (day !== today || step.scheduled !== today)) return false
  return step.planned === today || (step.scheduled <= today && today <= step.deadline) ||
    Object.values(step.boardSchedule ?? {}).some(placement => placement.date === today)
}

export function planTemplateIds(tree: TreeData, requested: TodayPlanSubjectKey[]) {
  const subjects = new Set(requested.map(key => key === 'calc' ? 'math' : key))
  return [...new Set(tree.steps.flatMap(step =>
    step.subject !== 'life' && subjects.has(step.subject) && relevantStep(step, tree.today) &&
    (step.practice || step.practiceBindingKey || step.practiceEntryName)
      ? [step.occurrence.split('/')[0]] : []))]
}

function localUrl(href?: string | null) {
  if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//') || /[\\\s{}]/.test(href)) return
  try {
    const url = new URL(href, 'https://rosie.invalid')
    url.pathname = url.pathname.replace(/\/$/, '')
    return url
  } catch { return }
}

function planEntry(step: WorkStep, item: Item): { subject: TodayPlanSubjectKey; url: URL } | undefined {
  const url = localUrl(item.href)
  if (!url) return
  const path = url.pathname
  if (step.subject === 'math') {
    if ((path === '/calc' && !url.search) || (path === '/calc/session' && url.searchParams.get('mode') === 'daily'))
      return { subject: 'calc', url }
    if (path === '/math/ny/plan/practice' || (path.startsWith('/math/ny/') && item.row?.values.problemId))
      return { subject: 'math', url }
  }
  if (step.subject === 'english' && (isDailyEnglishPlanPath(item.href) || weeklyPlanPracticeTarget(item) ||
    /^\/english\/words\/adaptive\/[^/]+\/practice$/.test(path))) return { subject: 'english', url }
  if (step.subject === 'chinese' && (/^\/chinese\/[^/]+\/(daily|special)$/.test(path) ||
    (/^\/chinese\/[^/]+\/chars\/practice$/.test(path) && url.searchParams.has('planId')))) return { subject: 'chinese', url }
}

/** A confirmed manual change only invalidates the plan linked to that step. */
export function homeworkPlanSubjects(step: WorkStep): TodayPlanSubjectKey[] {
  const practice = step.practice
  if (!practice || practice.exhausted) return []
  const items = practice.items?.length ? practice.items : [practice]
  const keys = new Set<TodayPlanSubjectKey>()
  for (const item of items) {
    const entry = planEntry(step, item)
    if (entry) keys.add(entry.subject)
  }
  return [...keys]
}

/** Exclude unrelated subjects before loading any learner progress. */
export function boundPlanSubjects(tree: TreeData, templates: Homework[]) {
  const byId = new Map(templates.map(template => [template.id, template]))
  const subjects = new Set<TodayPlanSubjectKey>()
  const englishIds = new Set<string>()
  let daily = false
  let adaptive = false
  for (const step of tree.steps) {
    if (!relevantStep(step, tree.today)) continue
    const template = byId.get(step.occurrence.split('/')[0])
    if (!template?.enabled || (!step.practice && !template.practice_binding)) continue
    const content = previewPractice(tree, step, template)
    if (!content || content.exhausted) continue
    for (const item of content.items?.length ? content.items : [content]) {
      const entry = planEntry(step, item)
      if (!entry) continue
      subjects.add(entry.subject)
      if (entry.subject === 'english') {
        const target = weeklyPlanPracticeTarget(item)
        if (target) englishIds.add(target.planId)
        else if (isDailyEnglishPlanPath(item.href)) daily = true
        else adaptive = true
      }
    }
  }
  return { subjects, englishIds: daily ? undefined : [...englishIds], adaptive }
}

function chineseTarget(url: URL, plan: NonNullable<PlanProgress['chinese']>): boolean {
  const path = `/chinese/${plan.book}`
  if (url.pathname === path + '/daily') return true
  const params = url.searchParams
  if (plan.kind === 'special') {
    const expected = localUrl(plan.specialHref)
    if (!expected) return false
    for (const query of [params, expected.searchParams]) {
      query.delete('start')
      query.sort()
    }
    return url.pathname === expected.pathname && params.toString() === expected.searchParams.toString()
  }
  return url.pathname === path + '/chars/practice' && params.get('planId') === plan.id &&
    !!plan.lessonKeys?.length && params.get('lessons') === plan.lessonKeys.join(',') &&
    !!plan.quizTypes?.length && params.get('types') === plan.quizTypes.join(',') &&
    !params.has('track') && !params.has('chars')
}

/** Each math assignment is distinct, even when two plans include the same question. */
function planTargets(progress: PlanProgress, today: string) {
  const math = new Map<string, Target & { required: string[] }>()
  for (const problem of progress.math) {
    const plan = math.get(problem.planId)
    if (plan) {
      plan.done &&= problem.done
      plan.required.push(problem.assignmentId)
    } else math.set(problem.planId, { subject: 'math', id: problem.planId, done: problem.done, required: [problem.assignmentId] })
  }
  const daily = weeklyPlanForDate(progress.english, today)
  const english = new Map(progress.english.map(plan => [plan.id, plan]))

  return (step: WorkStep, item: Item): Target[] => {
    const entry = planEntry(step, item)
    if (!entry) return []
    const { subject, url } = entry
    const path = url.pathname
    if (subject === 'english') {
      if (progress.adaptive && path === `/english/words/adaptive/${encodeURIComponent(progress.adaptive.id)}/practice`)
        return [{ subject: 'english', ...progress.adaptive }]
      const target = weeklyPlanPracticeTarget(item) ??
        (isDailyEnglishPlanPath(item.href) && step.scheduled === today ? { planId: daily?.id, date: today } : null)
      if (!target?.planId) return []
      const plan = english.get(target.planId)
      const words = plan?.days.find(day => day.date === target.date)?.newWordKeys
      return plan?.id && words?.length
        ? [{ subject, id: plan.id, done: plan.done, date: target.date, required: words }] : []
    }
    if (subject === 'chinese') return progress.chinese && chineseTarget(url, progress.chinese)
      ? [{ subject, id: progress.chinese.id, done: progress.chinese.done }] : []
    if (subject === 'calc')
      return progress.calc && progress.calc.target > 0 ? [{ subject, id: 'daily', done: progress.calc.done }] : []

    const values = item.row?.values
    const params = url.searchParams
    const planPractice = path === '/math/ny/plan/practice'
    if (planPractice && !url.search) return [...math.values()]
    const matches = progress.math.filter(problem => planPractice
      ? problem.planId === params.get('plan') && problem.assignmentId === params.get('assignment')
      : values && values.problemId === problem.problemId && values.section === problem.section &&
        `${values.grade}-${values.seq}` === problem.lessonId)
    if (matches.length !== 1) return []
    const problem = matches[0]
    return [{ ...math.get(problem.planId)!, part: problem.assignmentId }]
  }
}

/** Resolve a board unit to its actual content. A mixed or ambiguous unit stays manual. */
function unitTargets(step: WorkStep, items: { rowId?: string; targets: Target[] }[], words: boolean) {
  const byUnit = new Map<string, Target[]>()
  for (const item of items) if (item.rowId) byUnit.set('row:' + item.rowId, item.targets)
  if (words) {
    if (items.some(item => !item.targets.length)) return
    for (const { targets } of items) for (const target of targets) for (const part of target.required ?? []) {
      const key = 'word:' + part
      byUnit.set(key, byUnit.has(key) ? [] : [{ ...target, part }])
    }
    if (step.boardWords) {
      const stored = new Set(step.boardWords)
      if (step.boardWords.some(word => !byUnit.has('word:' + word)) ||
        items.some(item => item.targets.some(target => target.required?.some(word => !stored.has(word))))) return
    }
  }
  for (const group of step.periodic?.groups ?? []) {
    const rows = group.rowIds.map(id => byUnit.get('row:' + id) ?? [])
    if (rows.every(row => row.length)) byUnit.set('group:' + group.id, rows.flat())
  }
  return (unit: string) => unit === 'item' || unit.startsWith('minute:') || unit.startsWith('repeat:')
    ? items.length === 1 ? items[0].targets : []
    : byUnit.get(unit) ?? []
}

/** Use the board's effective dates (including moves) and only its still-open units.
 * Reverse credit is display-only and needs the entire day's assigned content. */
export function matchPlanHomework(tree: TreeData, templates: Homework[], progress: PlanProgress): Matches {
  const { today } = tree
  const matches: Matches = { actions: [], completed: {} }
  const resolve = planTargets(progress, today)
  const byId = new Map(templates.map(template => [template.id, template]))
  // Keep all peers of an eligible occurrence: split assignments depend on the
  // original part count and weekly sessions keep their schedule on the first row.
  const occurrences = new Set(tree.steps.filter(step => relevantStep(step, today) && (step.subject === 'math'
    ? progress.calc || progress.math.length : step.subject === 'english'
      ? progress.adaptive || progress.english.length : progress.chinese)).map(step => step.occurrence))
  const steps = tree.steps.filter(step => occurrences.has(step.occurrence))
  const board = makeFormalBoardTasks(templates, { ...tree, steps }, progress.english)
  const days = homeworkDayPlans(board)
  const recorded = new Map<string, Set<string>>()
  const confirmedOpen = new Set<string>()
  for (const task of board.tasks) for (const cell of task.cells) {
    if (!cell.boardCompleted.length) continue
    if (cell.boardAvailable?.length) confirmedOpen.add(cell.boardStepId)
    const units = recorded.get(cell.boardStepId) ?? new Set<string>()
    for (const unit of cell.boardCompleted) units.add(unit)
    recorded.set(cell.boardStepId, units)
  }
  const covered = new Map<string, Set<string>>()
  function confirm(target: Target) {
    const { subject, id, part, required } = target
    if (part && required) {
      const key = subject + '/' + id
      const parts = covered.get(key) ?? new Set<string>()
      parts.add(part)
      covered.set(key, parts)
      if (!required.every(item => parts.has(item))) return
    }
    const ids: string[] = matches.completed[subject] ??= []
    if (!ids.includes(id)) ids.push(id)
  }

  for (const step of steps) {
    const plan = days.get(step.id)
    const day = plan?.days.get(today)
    const template = byId.get(step.occurrence.split('/')[0])
    if (!plan || !day || !template?.enabled || !relevantStep(step, today)) continue
    const content = previewPractice(tree, step, template)
    if (!content || content.exhausted) continue
    const items = (content.items?.length ? content.items : [content]).map(item =>
      ({ rowId: item.row?.id, targets: resolve(step, item) }))
    if (!items.some(item => item.targets.length)) continue
    const targetsFor = unitTargets(step, items, day.unit === '词')
    if (!targetsFor) continue
    if (step.periodic?.mode === 'count') {
      if (day.total !== 1 || step.periodic.groups.length) continue
      const repeats = boardRepetitions(step, Array.from({ length: step.periodic.target }, (_, index) => `repeat:${index}`))
      if (day.done ? repeats.get(day.unitIds[0])?.day !== today : step.periodic.repetitions.some(item => item.day === today)) continue
    }

    const available = new Set(day.available)
    // Embedded math can already have marked the last answer before the daily
    // plan settles. Let the board finish the open task without crediting it twice.
    if (confirmedOpen.has(step.id) && !step.periodic && day.unit === '题' && plan.done === plan.total &&
      (step.practice?.questions?.completed.length || step.flowers?.answered?.length))
      for (const unit of day.unitIds) available.add(unit)
    if (step.planUndo?.day === today && step.planUndo.key === step.practice?.key)
      for (const id of step.planUndo.unitIds) available.delete(id)
    const receiptDates = new Map(step.boardProgress?.map(item => [item.unitId, item.day]))
    const finished = step.end && Number.isFinite(Date.parse(step.end)) ? dayOf(step.end) : undefined
    const splitIncomplete = (day.unit === 'm' || day.unitIds.includes('item')) && steps.some(peer => {
      if (peer.occurrence !== step.occurrence) return false
      const slice = days.get(peer.id)?.days.get(today)
      return slice && (slice.done !== slice.total || !relevantStep(peer, today) ||
        peer.boardProgress?.some(receipt => receipt.day !== today && slice.unitIds.includes(receipt.unitId)))
    })
    const unitIds: string[] = []
    for (const unit of day.unitIds) {
      const targets = targetsFor(unit)
      if (!targets.length || targets.some(target => target.date && target.date !== today)) continue
      if (available.has(unit) && targets.every(target => target.done)) unitIds.push(unit)
      if (splitIncomplete || !recorded.get(step.id)?.has(unit)) continue
      if ((receiptDates.get(unit) ?? finished ?? today) !== today) continue
      for (const target of targets) confirm(target)
    }
    if (unitIds.length) matches.actions.push({ id: step.id, unitIds })
  }
  return matches
}
