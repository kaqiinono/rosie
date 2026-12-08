import { customHomeworkBatchDate, entryHref, homeworkDateAt, homeworkDayCount, homeworkIncludesWeekends, homeworkPeriod,
  isHomeworkWeekend, lastHomeworkDate, nextHomeworkDate, periodCourseGroups, type Homework } from '@rosie/tasks'
import { isMultiweekCycle } from './cycleHomework'
import { boardRepetitions, homeworkBoardUnits } from './homeworkBoardUnits'
import { keepsPastPractice } from './practice'
import { dayOf, shift, type PeriodicProgress, type TreeData, type WorkStep } from './types'
import { createWindowHomework, weeklyOccurrence } from './weeklyHomework'

type PeriodicHomework = Homework & { completion_mode: PeriodicProgress['mode'] }
type Window = NonNullable<ReturnType<typeof homeworkPeriod>>
type ExistingWindow = { start: string; end: string; peers: WorkStep[] }

export function usesPeriodicHomework(t: Homework): t is PeriodicHomework {
  return t.subject !== 'life' && (t.cycle === 'weekly' || t.cycle === 'custom' || isMultiweekCycle(t.cycle)) &&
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
  const oldCycle = old.peers[0].occurrence.split('/')[1]
  if (t.cycle === 'custom' && (isLegacyCustomWindow(old) ||
    (oldCycle !== t.cycle && old.peers.every(step => step.end || step.skipped || step.settled)))) return false
  // The same occurrence key cannot be reused, even when an edit extends its deadline.
  if (old.start === window.start && oldCycle === t.cycle) return true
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
    first = t.cycle === 'custom' ? null : homeworkPeriod(t, shift(window.start, cycleDays(t)))
  }
  if (!first) return null
  const anchors = tree.periodicCourseAnchors ??= {}
  const anchor = { key, start: first.start, effective }
  anchors[t.id] = anchor
  return anchor
}

function isLegacyCustomWindow(window: ExistingWindow) {
  const [, cycle, , ordinal] = window.peers[0].occurrence.split('/')
  return cycle === 'custom' && /^\d+$/.test(ordinal)
}

function reservedLegacyRows(windows: ExistingWindow[], t: PeriodicHomework) {
  const ids = new Set<string>()
  if (t.cycle !== 'custom') return ids
  for (const window of windows) {
    if (!isLegacyCustomWindow(window) || window.end < t.start_date! || window.start > t.end_date!) continue
    for (const step of window.peers) {
      if (step.practice?.row) ids.add(step.practice.row.id)
      for (const item of step.practice?.items ?? []) ids.add(item.row.id)
    }
  }
  return ids
}

function periodCourses(t: PeriodicHomework, anchor: string, effective: string) {
  const includeWeekends = homeworkIncludesWeekends(t)
  const binding = t.practice_binding
  const catalog = binding ? periodCourseGroups(binding.rows, binding.startId) : []
  const index = catalog.findIndex(group => group.rows.some(row => row.id === binding?.startId))
  const rule = binding?.progression
  const weekly = rule?.enabled && rule.mode === 'weekly'
  const amount = rule?.amount ?? 1
  const stride = weekly ? 7 : cycleDays(t)
  // A reset in week two or three starts with the selected course in that week's batch.
  const firstBatch = shift(anchor, Math.max(0, Math.floor(daysBetween(effective, anchor) / stride)) * stride)

  return function* (start: string, end: string) {
    if (index < 0) return
    for (let day = start; day <= end; day = shift(day, stride)) {
      if (day < firstBatch) continue
      const offset = rule?.enabled ? Math.floor(daysBetween(day, firstBatch) / stride) : 0
      const begin = index + offset * amount
      const availableFrom = nextHomeworkDate(day < effective ? effective : day, includeWeekends)
      if (availableFrom > end) continue
      for (const group of catalog.slice(begin, begin + amount)) yield { group, availableFrom }
    }
  }
}

function curriculum(t: PeriodicHomework, anchor: string, effective: string, protectedWindows: ExistingWindow[] = []) {
  const binding = t.practice_binding
  const includeWeekends = homeworkIncludesWeekends(t)
  const custom = t.cycle === 'custom'
  const courses = custom ? null : periodCourses(t, anchor, effective)
  return (start: string, end: string) => {
    const groups: PeriodicProgress['groups'] = []
    const items: NonNullable<NonNullable<WorkStep['practice']>['items']> = []
    if (binding && custom) {
      const rule = binding.progression
      const amount = rule?.amount ?? 1
      const startIndex = binding.rows.findIndex(row => row.id === binding.startId)
      const reserved = reservedLegacyRows(protectedWindows, t)
      const rows = startIndex < 0 ? [] : binding.rows.slice(startIndex).filter(row => !reserved.has(row.id))
      const first = start > effective ? start : effective
      for (const [position, row] of rows.entries()) {
        const availableFrom = customHomeworkBatchDate(first, rule, Math.floor(position / amount), includeWeekends)
        if (!availableFrom || availableFrom > end) break
        groups.push({ id: row.id, label: row.label, rowIds: [row.id], availableFrom })
        items.push({ row: structuredClone(row), href: entryHref(binding.path, row.values) })
      }
    } else if (binding && courses) {
      for (const { group, availableFrom } of courses(start, end)) {
        groups.push({ id: group.id, label: group.label, rowIds: group.rows.map(row => row.id), availableFrom })
        for (const row of group.rows) items.push({ row: structuredClone(row), href: entryHref(binding.path, row.values) })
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

function existingWindows(steps: WorkStep[], template: Homework) {
  const windows = new Map<string, ExistingWindow>()
  for (const step of steps) {
    const [id, cycle, start] = step.occurrence.split('/')
    if (id !== template.id || !start) continue
    const key = template.cycle === 'custom' && cycle === 'custom' ? step.occurrence : [cycle, start].join('/')
    const group = windows.get(key) ?? { start, end: step.deadline, peers: [] }
    if (step.deadline > group.end) group.end = step.deadline
    group.peers.push(step)
    windows.set(key, group)
  }
  return [...windows.values()]
}

export function previewPeriodicHomeworkPlan(tree: TreeData, t: PeriodicHomework, window: Window) {
  const existing = existingWindows(tree.steps, t)
  const protectedWindows = protectedCourseWindows(existing, t, tree.today)
  const anchor = courseAnchor({ ...tree, periodicCourseAnchors: { ...tree.periodicCourseAnchors } }, t, protectedWindows)
  if (!anchor || window.start < anchor.start) return null
  return curriculum(t, anchor.start, anchor.effective, protectedWindows)(window.start, window.end)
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

export function nextPeriodicCourseStart(tree: TreeData, t: Homework) {
  const binding = t.practice_binding
  if (!usesPeriodicHomework(t) || t.cycle === 'custom' || !binding?.startId ||
      !binding.progression?.enabled || binding.progression.mode !== 'homework') return null

  // A draft reset can replace the current checklist. Preview it on copies, just as saving would.
  const preview = { ...tree, periodicCourseAnchors: { ...tree.periodicCourseAnchors },
    steps: tree.steps.filter(step => step.occurrence.startsWith(t.id + '/')).map(step => ({
      ...step, periodic: step.periodic && { ...step.periodic },
    })) }
  refreshCurrentChecklist(preview, t)
  const protectedWindows = protectedCourseWindows(existingWindows(preview.steps, t), t, tree.today)
  const anchor = courseAnchor(preview, t, protectedWindows)
  if (!anchor) return null
  const courses = periodCourses(t, anchor.start, anchor.effective)
  const from = [tree.today, anchor.start, anchor.effective].sort().at(-1)!
  let window = firstWindow(t, from)
  let currentCourses = 0
  while (window) {
    const candidate: Window = window
    const occupied = protectedWindows.filter(old => occupiesWindow(old, candidate, t, anchor.effective))
    const saved = occupied.flatMap(old => old.peers).find(step =>
      step.occurrence === periodicOccurrence(t, candidate.start) && step.practice?.key === binding.key)
    const groups = occupied.length ? saved?.periodic?.groups ?? [] : [...courses(candidate.start, candidate.end)]
    const next = groups.find(group => group.availableFrom > tree.today)
    if (next) return { date: next.availableFrom, currentCourses }
    if (!groups.length && !occupied.length) break
    if (candidate.start <= tree.today && tree.today <= candidate.end) currentCourses = groups.length
    window = homeworkPeriod(t, shift(candidate.start, cycleDays(t)))
  }
  return { date: null, currentCourses }
}

function protectedCourseWindows(windows: ExistingWindow[], template: Homework, today: string) {
  return windows.filter(w => {
    if (template.cycle === 'custom' && isLegacyCustomWindow(w)) return w.end < today || w.peers.some(hasHomeworkProgress)
    return w.peers.some(step => hasHomeworkProgress(step) || step.periodic?.revisedStart || step.periodic?.reviseStartAfterTimer ||
      ((!step.periodic || step.deadline < today) &&
      keepsPastPractice(step, today, template.practice_binding)))
  })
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

  const protectedWindows = t.cycle === 'custom' ? protectedCourseWindows(existingWindows(tree.steps, t), t, tree.today) : []
  const { groups, practice } = curriculum(t, window.start, reset, protectedWindows)(window.start, window.end)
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

export function reviseCustomHomeworkStart(tree: TreeData, t: Homework) {
  if (t.cycle !== 'custom' || !t.enabled || !t.start_date || !t.end_date || !usesPeriodicHomework(t)) return
  const start = t.start_date
  const includeWeekends = homeworkIncludesWeekends(t)
  const from = nextHomeworkDate(start > tree.today ? start : tree.today, includeWeekends)
  if (from > t.end_date) return
  const window = existingWindows(tree.steps, t).find(old =>
    old.peers[0].occurrence.split('/')[1] === 'custom' && !isLegacyCustomWindow(old) &&
    old.start <= t.end_date! && old.end >= from &&
    old.peers.some(step => hasHomeworkProgress(step) || step.periodic?.revisedStart || step.periodic?.reviseStartAfterTimer) &&
    old.peers.some(step => !step.end && !step.skipped && !step.settled && step.periodic?.mode === t.completion_mode))
  const current = window?.peers.find(step => !step.end && !step.skipped && !step.settled && step.periodic?.mode === t.completion_mode)
  const progress = current?.periodic
  if (!window || !current || !progress || from > current.deadline || progress.atDeadline) return

  if ((progress.revisedStart?.templateDate ?? window.start) === start) {
    delete progress.reviseStartAfterTimer
    return
  }
  if (current.start) {
    progress.reviseStartAfterTimer = true
    return
  }

  const original = window.peers.find(step => step.id === step.occurrence + '/0') ?? window.peers[0]
  const { unitIds, definitions, completedUnitIds } = homeworkBoardUnits(current, undefined, window.peers)
  const done = new Set(completedUnitIds)
  const receipts = new Map(current.boardProgress?.map(item => [item.unitId, item.day]))
  const repetitions = progress.mode === 'count' ? boardRepetitions(current, unitIds) : undefined
  const originalDates = new Map(progress.groups.flatMap(group =>
    [group.id, ...group.rowIds].map(id => [id, group.availableFrom] as const)))
  const placements = { ...original.boardSchedule }
  const oldSpan = Math.max(1, daysBetween(original.deadline, original.scheduled) + 1)
  const newSpan = homeworkDayCount(from, current.deadline, includeWeekends)
  const last = lastHomeworkDate(current.deadline, includeWeekends)
  const pendingCount = unitIds.length - done.size
  const rule = t.practice_binding?.progression
  const amount = Math.max(1, rule?.amount ?? 1)
  const finishedGroups = new Set(progress.completed)
  const checkedRows = new Set(progress.checked)
  const available = new Map<string, string>()
  let pendingGroup = 0
  progress.groups = progress.groups.map(group => {
    const finished = finishedGroups.has(group.id) ||
      (group.rowIds.length > 0 && group.rowIds.every(id => checkedRows.has(id)))
    const batch = finished ? group.availableFrom : customHomeworkBatchDate(from, rule, Math.floor(pendingGroup++ / amount), includeWeekends)
    const availableFrom = batch && batch <= last ? batch : last
    for (const id of [group.id, ...group.rowIds]) available.set(id, availableFrom)
    return finished ? group : { ...group, availableFrom }
  })
  let pendingUnit = 0
  for (const [index, unit] of definitions.entries()) {
    const { unitId, rows, group } = unit
    if (done.has(unitId)) {
      const originalDate = group ? originalDates.get(group) : rows?.map(row => originalDates.get(row.id)).filter(Boolean).sort().at(-1)
      const date = receipts.get(unitId) ?? repetitions?.get(unitId)?.day ?? placements[unitId]?.date ??
        originalDate ?? shift(original.scheduled, Math.floor(index * oldSpan / unitIds.length))
      placements[unitId] = { ...placements[unitId], date }
      continue
    }
    const release = group ? available.get(group) : rows?.map(row => available.get(row.id)).filter(Boolean).sort().at(-1)
    const balanced = homeworkDateAt(from, Math.floor(pendingUnit++ * newSpan / pendingCount), includeWeekends)
    placements[unitId] = { date: release ?? balanced }
  }
  if (unitIds.length) original.boardSchedule = placements
  progress.revisedStart = { templateDate: start, planDate: from }
  delete progress.reviseStartAfterTimer
  current.planned = from
}

/** Refresh whole untouched windows and keep all peers of a started window, including legacy receipts. */
export function schedulePeriodicHomework(tree: TreeData, t: PeriodicHomework, from: string, through: string, fill: boolean) {
  const includeWeekends = homeworkIncludesWeekends(t)
  if (!fill) {
    reviseCustomHomeworkStart(tree, t)
    refreshCurrentChecklist(tree, t)
  }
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
  const existing = existingWindows(tree.steps, t)
  const protectedWindows = protectedCourseWindows(existing, t, tree.today)
  const anchor = courseAnchor(tree, t, protectedWindows) ??
    (t.cycle === 'custom' && t.end_date && t.start_date && t.end_date < tree.today
      ? { start: t.start_date, effective: tree.today } : null)
  if (!anchor) return
  const { effective } = anchor
  const resolve = curriculum(t, anchor.start, effective, protectedWindows)
  const removed = new Set<string>()
  let lastDay = through
  const windows = new Map<string, { window: Window; previous?: ExistingWindow }>()
  const occupied = new Set<string>()
  for (const old of existing) {
    const p = homeworkPeriod(t, old.start)
    const matches = p?.start === old.start && old.peers[0].occurrence.split('/')[1] === t.cycle &&
      !(t.cycle === 'custom' && isLegacyCustomWindow(old))
    // Keep the frozen rows and board placements when another sync reads a smaller history window.
    if (t.cycle === 'custom' && matches && old.end === p?.end && old.peers.every(step =>
      step.periodic?.mode === t.completion_mode && step.practice?.key === t.practice_binding?.key &&
      !!step.weekdaysOnly === !includeWeekends)) {
      occupied.add(old.start)
      if (!fill && old.end >= tree.today && !protectedWindows.includes(old)) {
        for (const step of old.peers) {
          step.name = t.name
          step.notes = t.notes
          step.priority = t.priority
          step.minutes = t.estimated_minutes
        }
      }
      continue
    }
    if (fill || old.end < tree.today || protectedWindows.includes(old)) {
      if (matches) occupied.add(old.start)
      if (!fill && old.end >= tree.today) {
        for (const step of old.peers) {
          if (includeWeekends) delete step.weekdaysOnly
          else {
            step.weekdaysOnly = true
            const last = lastHomeworkDate(step.deadline, false)
            for (const group of step.periodic?.groups ?? []) {
              if (group.availableFrom <= tree.today || !isHomeworkWeekend(group.availableFrom) ||
                step.periodic?.completed.includes(group.id) || group.rowIds.some(id => step.periodic?.checked.includes(id))) continue
              const next = nextHomeworkDate(group.availableFrom, false)
              if (next <= step.deadline) group.availableFrom = next
              else if (last >= tree.today) group.availableFrom = last
            }
          }
        }
      }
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
    p = t.cycle === 'custom' ? null : homeworkPeriod(t, shift(p.start, cycleDays(t)))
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
    const first = previousStep?.planned && previousStep.planned >= effective
      ? previousStep.planned : [start, from, effective].sort().at(-1)!
    const planned = nextHomeworkDate(first, includeWeekends)
    if (planned > end && !includeWeekends) continue
    const step = createWindowHomework(t, occurrence, end, planned)
    const previousDate = previousStep?.scheduled && previousStep.scheduled >= effective ? previousStep.scheduled : planned
    const scheduled = nextHomeworkDate(previousDate, includeWeekends)
    step.scheduled = scheduled <= end ? scheduled : planned
    step.slot = previousStep?.slot ?? null
    step.practice = practice
    step.practiceEntryName = practice?.name
    if (previousStep && previousStep.deadline === end && !!previousStep.weekdaysOnly === includeWeekends)
      step.boardSchedule = previousStep.boardSchedule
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
