import { entryHref, homeworkPeriod, periodCourseGroups, type Homework } from '@rosie/tasks'
import { isMultiweekCycle } from './cycleHomework'
import { keepsPastPractice } from './practice'
import { dayOf, shift, type PeriodicProgress, type TreeData, type WorkStep } from './types'
import { createWindowHomework, weeklyOccurrence } from './weeklyHomework'

type PeriodicHomework = Homework & { completion_mode: PeriodicProgress['mode'] }
type Window = NonNullable<ReturnType<typeof homeworkPeriod>>
type ExistingWindow = { start: string; end: string; peers: WorkStep[] }

export function usesPeriodicHomework(t: Homework): t is PeriodicHomework {
  return t.subject !== 'life' && (t.cycle === 'weekly' || isMultiweekCycle(t.cycle)) &&
    (t.completion_mode === 'count' || t.completion_mode === 'checklist')
}

export function periodicOccurrence(t: Homework, start: string) {
  return t.cycle === 'weekly' ? weeklyOccurrence(t.id, start) : [t.id, t.cycle, start, 'period'].join('/')
}

/** A partial check, timed receipt or a legacy split that started protects the whole window. */
export function hasHomeworkProgress(step: WorkStep) {
  return !!(step.start || step.end || step.skipped || step.settled || step.audit.length || step.returned || step.boardProgress?.length ||
    step.flowers?.availableFrom || step.flowers?.elapsedMs || step.flowers?.collected || step.flowers?.answered?.length ||
    step.practice?.questions || step.stages.some(stage => stage > 0) || step.periodic?.checked.length ||
    step.periodic?.removedChecked?.length || step.periodic?.repetitions.length || step.periodic?.completed.length || step.periodic?.atDeadline)
}

const daysBetween = (later: string, earlier: string) => Math.round((Date.parse(later) - Date.parse(earlier)) / 86400000)
const cycleDays = (t: Homework) => t.cycle === 'biweekly' ? 14 : t.cycle === 'three_weekly' ? 21 : 7

function firstWindow(t: Homework, date: string) {
  const day = t.start_date && t.start_date > date ? t.start_date : date
  const p = homeworkPeriod(t, day)
  if (p && day > p.end) return homeworkPeriod(t, shift(p.start, cycleDays(t)))
  return p
}

function occupiesWindow(old: ExistingWindow, window: Window, t: PeriodicHomework, effective: string) {
  // The same occurrence key cannot be reused, even when an edit extends its deadline.
  if (old.start === window.start && old.peers[0].occurrence.split('/')[1] === t.cycle) return true
  return old.start <= window.end && old.end >= window.start && old.end >= effective
}

function courseAnchor(tree: TreeData, t: PeriodicHomework, protectedWindows: ExistingWindow[]) {
  const binding = t.practice_binding
  const key = JSON.stringify([binding?.key, t.completion_mode, t.cycle, t.start_weekday, t.end_weekday, t.start_date])
  const saved = tree.periodicCourseAnchors?.[t.id]
  const authored = binding?.progression?.anchorDate ??
    (saved?.key === key ? saved.effective ?? saved.start : dayOf(t.updated_at))
  const effective = [tree.firstDay, dayOf(t.created_at), authored].sort().at(-1)!
  let first = firstWindow(t, effective)
  if (saved?.key === key) {
    // Recover a postponed first window while it is still open and its future courses are untouched.
    if (!first || saved.start <= first.start || tree.today > first.end ||
      protectedWindows.some(w => w.start >= saved.start && w.peers.some(s =>
        s.periodic && s.practice?.key === binding?.key && hasHomeworkProgress(s)))) {
      // Older schedules counted every batch from their window start.
      return { start: saved.start, effective: saved.effective ?? saved.start }
    }
  }
  // An edited template may have old in-progress work, including early work in a future window.
  while (first) {
    const window = first
    const blocked = protectedWindows.some(old => occupiesWindow(old, window, t, effective) &&
      !old.peers.some(s => s.periodic?.mode === t.completion_mode && s.practice?.key === binding?.key &&
        s.occurrence === periodicOccurrence(t, window.start)))
    if (!blocked) break
    first = homeworkPeriod(t, shift(window.start, cycleDays(t)))
  }
  if (!first) return null
  const anchors = tree.periodicCourseAnchors ??= {}
  const anchor = { key, start: first.start, effective }
  anchors[t.id] = anchor
  return anchor
}

function curriculum(t: PeriodicHomework, anchor: string, effective: string) {
  const binding = t.practice_binding
  const catalog = binding ? periodCourseGroups(binding.rows, binding.startId) : []
  const index = catalog.findIndex(group => group.rows.some(row => row.id === binding?.startId))
  const rule = binding?.progression
  const weekly = rule?.enabled && rule.mode === 'weekly'
  const amount = rule?.amount ?? 1
  const stride = weekly ? 7 : cycleDays(t)
  // A reset in week two or three starts with the selected course in that week's batch.
  const firstBatch = shift(anchor, Math.max(0, Math.floor(daysBetween(effective, anchor) / stride)) * stride)

  return (start: string, end: string) => {
    const groups: PeriodicProgress['groups'] = []
    const items: NonNullable<NonNullable<WorkStep['practice']>['items']> = []
    if (binding && index >= 0) {
      for (let day = start; day <= end; day = shift(day, stride)) {
        if (day < firstBatch) continue
        const offset = rule?.enabled ? Math.floor(daysBetween(day, firstBatch) / stride) : 0
        const begin = index + offset * amount
        const availableFrom = day < effective ? effective : day
        for (const group of catalog.slice(begin, begin + amount)) {
          groups.push({ id: group.id, label: group.label, rowIds: group.rows.map(row => row.id), availableFrom })
          for (const row of group.rows) items.push({ row: structuredClone(row), href: entryHref(binding.path, row.values) })
        }
      }
    }
    const first = items[0]
    const exhausted = !!binding?.rows.length && !first
    const practice = binding ? {
      key: binding.key, name: binding.name, row: first?.row ?? null, items, calendarBased: true, exhausted,
      href: first?.href ?? (exhausted ? null : entryHref(binding.path, {})),
    } : null
    return { groups, practice }
  }
}

function existingWindows(steps: WorkStep[], templateId: string) {
  const windows = new Map<string, ExistingWindow>()
  for (const step of steps) {
    const [id, cycle, start] = step.occurrence.split('/')
    if (id !== templateId || !start) continue
    const key = [cycle, start].join('/')
    const group = windows.get(key) ?? { start, end: step.deadline, peers: [] }
    if (step.deadline > group.end) group.end = step.deadline
    group.peers.push(step)
    windows.set(key, group)
  }
  return [...windows.values()]
}

export function previewPeriodicHomeworkPlan(tree: TreeData, t: PeriodicHomework, window: Window) {
  const existing = existingWindows(tree.steps, t.id)
  const anchor = courseAnchor({ ...tree, periodicCourseAnchors: { ...tree.periodicCourseAnchors } }, t,
    protectedCourseWindows(existing, t, tree.today))
  if (!anchor || window.start < anchor.start) return null
  return curriculum(t, anchor.start, anchor.effective)(window.start, window.end)
}

export function previewPeriodicPractice(tree: TreeData, t: PeriodicHomework, window: Window) {
  const plan = previewPeriodicHomeworkPlan(tree, t, window)
  if (!plan) return null
  const { practice, groups } = plan
  if (!practice || !groups.length) return practice
  const available = new Set(groups.filter(group => group.availableFrom <= tree.today).flatMap(group => group.rowIds))
  const items = practice.items.filter(item => available.has(item.row.id))
  return { ...practice, items, row: items[0]?.row ?? null, href: items[0]?.href ?? null }
}

function protectedCourseWindows(windows: ExistingWindow[], template: Homework, today: string) {
  return windows.filter(w => w.peers.some(step =>
    hasHomeworkProgress(step) || ((!step.periodic || step.deadline < today) &&
      keepsPastPractice(step, today, template.practice_binding))))
}

function refreshCurrentChecklist(tree: TreeData, t: PeriodicHomework) {
  const binding = t.practice_binding
  const reset = binding?.progression?.anchorDate
  if (t.completion_mode !== 'checklist' || !binding || binding.checklistResetKey !== binding.key || !reset || reset > tree.today) return
  const window = homeworkPeriod(t, reset)
  if (!window || window.end < tree.today) return
  const occurrence = periodicOccurrence(t, window.start)
  const step = tree.steps.find(s => s.occurrence === occurrence && s.deadline === window.end &&
    !s.end && !s.skipped && !s.settled && s.periodic?.mode === 'checklist')
  const progress = step?.periodic
  if (!step || !progress || progress.atDeadline || step.practice?.key === binding.key || !hasHomeworkProgress(step)) return

  const { groups, practice } = curriculum(t, window.start, reset)(window.start, window.end)
  if (!practice || !groups.length) return
  const checked = new Map(progress.removedChecked?.map(row => [row.id, row.label]))
  const labels = new Map(step.practice?.items?.map(({ row }) => [row.id, row.label]))
  for (const id of progress.checked) checked.set(id, labels.get(id) ?? checked.get(id) ?? id)
  const activeIds = new Set(groups.flatMap(group => group.rowIds))
  progress.removedChecked = [...checked].filter(([id]) => !activeIds.has(id)).map(([id, label]) => ({ id, label }))
  progress.completed = groups.filter(group => progress.completed.includes(group.id) && group.rowIds.every(id => checked.has(id)))
    .map(group => group.id)
  // Finishing the last course explicitly settles this occurrence and its rewards.
  if (progress.completed.length === groups.length) progress.completed.pop()
  progress.groups = groups
  progress.target = groups.length
  step.practice = practice
  step.practiceEntryName = practice.name
  step.name = t.name
}

/** Refresh whole untouched windows and keep all peers of a started window, including legacy receipts. */
export function schedulePeriodicHomework(tree: TreeData, t: PeriodicHomework, from: string, through: string, fill: boolean) {
  if (!fill) refreshCurrentChecklist(tree, t)
  // Allow an already-started, unbound weekly goal to switch to counting in place.
  // Its timed sessions and paid flowers remain on the original dated receipts.
  if (!fill && t.cycle === 'weekly' && t.completion_mode === 'count' && !t.practice_binding) {
    const window = homeworkPeriod(t, tree.today)
    const current = window && tree.steps.find(step => step.occurrence === weeklyOccurrence(t.id, window.start) &&
      step.deadline === window.end && step.deadline >= tree.today && !step.periodic && !step.end && !step.skipped &&
      !step.practice && !step.practiceBindingKey && !step.practiceEntryName)
    if (current) {
      current.periodic = { mode: 'count', target: t.times_per_week ?? 1, groups: [], repetitions: [], checked: [], completed: [] }
      current.flowers ??= { collected: 0, elapsedMs: 0, complete: false }
    }
  }
  const existing = existingWindows(tree.steps, t.id)
  const protectedWindows = protectedCourseWindows(existing, t, tree.today)
  const anchor = courseAnchor(tree, t, protectedWindows)
  if (!anchor) return
  const { effective } = anchor
  const resolve = curriculum(t, anchor.start, effective)
  const removed = new Set<string>()
  let lastDay = through
  const windows = new Map<string, { window: Window; previous?: ExistingWindow }>()
  const occupied = new Set<string>()
  for (const old of existing) {
    const p = homeworkPeriod(t, old.start)
    const matches = p?.start === old.start && old.peers[0].occurrence.split('/')[1] === t.cycle
    if (fill || old.end < tree.today || protectedWindows.includes(old)) {
      if (matches) occupied.add(old.start)
      continue
    }
    for (const peer of old.peers) removed.add(peer.id)
    if (matches && p && p.end >= tree.today) windows.set(p.start, { window: p, previous: old })
    else if (old.end > lastDay) lastDay = old.end
  }
  const firstDay = [from, effective, anchor.start].sort().at(-1)!
  let p = firstWindow(t, firstDay)
  while (p && p.start <= lastDay) {
    if (!windows.has(p.start)) windows.set(p.start, { window: p })
    p = homeworkPeriod(t, shift(p.start, cycleDays(t)))
  }
  const added: WorkStep[] = []
  for (const { window, previous } of windows.values()) {
    const { start, end } = window
    if (start < anchor.start || occupied.has(start) ||
      protectedWindows.some(old => occupiesWindow(old, window, t, effective))) continue
    const { groups, practice } = resolve(start, end)
    if (practice?.exhausted || (t.completion_mode === 'checklist' && !groups.length)) continue
    const occurrence = periodicOccurrence(t, start)
    const previousStep = previous?.peers.find(step => step.occurrence === occurrence)
    const planned = previousStep?.planned && previousStep.planned >= effective
      ? previousStep.planned : [start, from, effective].sort().at(-1)!
    const step = createWindowHomework(t, occurrence, end, planned)
    step.scheduled = previousStep?.scheduled && previousStep.scheduled >= effective ? previousStep.scheduled : planned
    step.slot = previousStep?.slot ?? null
    step.practice = practice
    step.practiceEntryName = practice?.name
    step.planNote = [...new Set(previous?.peers.map(peer => peer.planNote).filter(Boolean))].join('\n') || undefined
    step.flowers = { collected: 0, elapsedMs: 0, complete: false }
    step.stages = []
    const times = (t.cycle === 'weekly' ? t.times_per_week : t.times_per_cycle) ?? 1
    step.periodic = { mode: t.completion_mode, target: t.completion_mode === 'count' ? times : groups.length,
      groups, repetitions: [], completed: [], checked: [] }
    added.push(step)
  }
  const released = new Set(tree.steps.filter(step => removed.has(step.id)).map(step => step.occurrence))
  for (const cursor of Object.values(tree.practiceProgress ?? {})) {
    if (cursor.activeOccurrence && released.has(cursor.activeOccurrence)) cursor.activeOccurrence = null
  }
  tree.steps = [...tree.steps.filter(step => !removed.has(step.id)), ...added]
}
