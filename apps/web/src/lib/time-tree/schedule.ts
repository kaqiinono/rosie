import { homeworkDayCount, homeworkIncludesWeekends, homeworkOccurrenceWindow, homeworkPeriod as period, isHomeworkWeekend as isWeekend,
  nextHomeworkDate, scheduledPracticeRow, type Homework } from '@rosie/tasks'
import { flowersForMinutes } from '@/components/tree-demo/garden/model'
import { dayOf, isExhaustedPendingStep, PRACTICE_SCHEDULE_VERSION, shift, type TreeData, type WorkStep } from './types'
import { planMathQuestions } from './mathQuestions'
import { bindPractice, calendarPractice, isPastPracticeStep, keepsPastPractice, legacyPracticeCursor, practiceDateForStep } from './practice'
import { weeklyHomeworkStart } from './flowers'
import { createWeeklyHomework, syncWeeklyHomework, usesWeeklyHomework, weeklyOccurrence } from './weeklyHomework'
import { homeworkCycleKey, isCycleHomework, isMultiweekCycle, taskLeafDay } from './cycleHomework'
import { hasHomeworkProgress, schedulePeriodicHomework, usesPeriodicHomework } from './periodicHomework'

function usesFlowerSessions(template: Homework): boolean {
  return template.subject !== 'life' && template.estimated_minutes > 0 && isMultiweekCycle(template.cycle)
}

function homeworkParts(minutes: number, segmented: boolean) {
  return minutes > 60 && !segmented ? [60, minutes - 60] : [minutes]
}

/** Apply changes to and from zero only before any part of the occurrence starts. */
function syncUntimedHomework(tree: TreeData, templates: Homework[]) {
  const byId = new Map(templates.filter(template => template.subject !== 'life').map(template => [template.id, template]))
  const sync = (steps: WorkStep[]) => {
    const groups = new Map<string, WorkStep[]>()
    for (const step of steps) {
      const group = groups.get(step.occurrence) ?? []
      group.push(step)
      groups.set(step.occurrence, group)
    }
    const removed = new Set<string>()
    const added: WorkStep[] = []
    for (const [occurrence, peers] of groups) {
      const [templateId, cycle] = occurrence.split('/')
      const template = byId.get(templateId)
      if (!template || peers.some(step => step.periodic || step.start || step.end || step.skipped || step.settled || step.boardProgress?.length ||
        step.audit.length || step.flowers?.availableFrom || keepsPastPractice(step, tree.today, template.practice_binding))) continue
      const untimed = template.estimated_minutes === 0
      if (untimed === (peers[0].minutes === 0)) continue
      const [first, ...rest] = peers.sort((a, b) => a.id.localeCompare(b.id))
      const segmented = !untimed && (!!weeklyHomeworkStart(first) || isMultiweekCycle(cycle))
      const parts = homeworkParts(template.estimated_minutes, segmented)
      first.planNote = [...new Set(peers.map(step => step.planNote).filter(Boolean))].join('\n') || undefined
      first.minutes = parts[0]
      first.name = parts.length === 1 ? template.name : `${template.name}（1/2）`
      first.stages = segmented ? [] : Array.from({ length: flowersForMinutes(template.subject, first.minutes) }, () => 0)
      if (segmented) first.flowers = { collected: 0, elapsedMs: 0, complete: false }
      else delete first.flowers
      for (const peer of rest) removed.add(peer.id)
      if (parts.length === 2) {
        const second = structuredClone(first)
        second.id = occurrence + '/1'
        second.name = `${template.name}（2/2）`
        second.minutes = parts[1]
        second.stages = Array.from({ length: flowersForMinutes(template.subject, second.minutes) }, () => 0)
        second.slot = null
        delete second.planNote
        added.push(second)
      }
    }
    return removed.size || added.length ? [...steps.filter(step => !removed.has(step.id)), ...added] : steps
  }
  tree.steps = sync(tree.steps)
  if (tree.weekendExcludedSteps) tree.weekendExcludedSteps = sync(tree.weekendExcludedSteps)
}

/** Template metadata follows unfinished work. Practice resets start at today's planned tasks. */
function syncHomeworkContent(tree: TreeData, templates: Homework[]) {
  const byId = new Map(templates.map(template => [template.id, template]))
  const groups = new Map<string, WorkStep[]>()
  for (const step of [...tree.steps, ...(tree.weekendExcludedSteps ?? [])]) {
    const peers = groups.get(step.occurrence) ?? []
    peers.push(step)
    groups.set(step.occurrence, peers)
  }
  for (const [occurrence, peers] of groups) {
    const template = byId.get(occurrence.split('/')[0])
    if (!template) continue
    const binding = template.practice_binding
    const earliest = peers.reduce((first, step) => step.scheduled < first.scheduled ? step : first)
    const day = practiceDateForStep(tree, earliest, template)
    const pending = peers.filter(step => !step.end && !step.skipped && !step.settled)
    const boardStarted = peers.some(step => step.boardProgress?.length)
    const repairCustomDrift = template.cycle === 'custom' && day !== earliest.scheduled && !peers.some(hasHomeworkProgress)
    for (const step of pending) {
      if (step.periodic) continue
      const past = isPastPracticeStep(step, tree.today)
      if (keepsPastPractice(step, tree.today, binding) || (past && isExhaustedPendingStep(tree, step))) continue
      // The next session inherits the exact same work, even after template edits.
      if (step.flowers && (step.start || step.flowers.availableFrom || template.subject === 'life')) continue
      const index = Number(step.id.split('/').at(-1))
      step.name = peers.length === 1 ? template.name : `${template.name}（${index + 1}/${peers.length}）`
      step.notes = template.notes
      step.priority = template.priority
      if (boardStarted) continue
      step.subject = template.subject
      if (step.minutes > 0 && template.estimated_minutes > 0 && weeklyHomeworkStart(step) && usesWeeklyHomework(template))
        step.minutes = template.estimated_minutes
      if (past) continue
      step.practiceBindingKey = binding?.progression ? undefined : binding?.key
      step.practiceEntryName = binding?.name
      // A stable binding keeps its authored date snapshot, including after manual moves.
      if (binding && step.practice?.key === binding.key) {
        if (repairCustomDrift && step.practice.calendarBased && binding.progression?.enabled && binding.progression.mode !== 'homework') {
          try {
            const legacy = scheduledPracticeRow(binding, earliest.scheduled, occurrence).rows
            const saved = step.practice.items?.map(item => item.row) ?? (step.practice.row ? [step.practice.row] : [])
            if (legacy.length === saved.length && legacy.every((row, index) => row.id === saved[index].id)) {
              const correct = calendarPractice(binding, day, occurrence)
              const corrected = correct.items ?? []
              if (corrected.length !== saved.length || corrected.some(({ row }, index) => row.id !== saved[index].id)) {
                step.practice = correct
              }
            }
          } catch { /* Keep the legacy snapshot when its course settings can no longer be resolved. */ }
        }
        continue
      }
      const previous = step.practice && tree.practiceProgress?.[step.practice.key]
      if (previous?.activeOccurrence === occurrence && !peers.some(peer => isPastPracticeStep(peer, tree.today) &&
        !peer.end && !peer.skipped && peer.practice?.key === step.practice?.key)) previous.activeOccurrence = null
      if (!binding) step.practice = null
      else if (binding.progression) step.practice = calendarPractice(binding, day, occurrence)
      else delete step.practice
    }
    // A running legacy task must keep a valid reservation for completion. Pending
    // legacy work continues to bind lazily, rather than reserving every future day.
    for (const step of pending) {
      if (step.start && step.practice === undefined && !isPastPracticeStep(step, tree.today)) bindPractice(tree, step, template)
    }
  }
}

/** Upgrade untouched occurrences once, preserving their frozen course and notes. */
function syncFlowerSessions(tree: TreeData, templates: Homework[]) {
  const byId = new Map(templates.filter(template => template.enabled && usesFlowerSessions(template))
    .map(template => [template.id, template]))
  const groups = new Map<string, WorkStep[]>()
  for (const step of tree.steps) {
    const peers = groups.get(step.occurrence) ?? []
    peers.push(step)
    groups.set(step.occurrence, peers)
  }
  const mergedIds = new Set<string>()
  for (const [occurrence, peers] of groups) {
    const [templateId, cycle, cycleStart, ordinalText] = occurrence.split('/')
    const template = byId.get(templateId)
    if (!template || cycle !== template.cycle || !cycleStart) continue
    if (peers.some(step => step.flowers || step.start || step.end || step.skipped || step.settled || step.boardProgress?.length ||
      step.audit.length || step.returned || step.practice?.questions || step.stages.some(stage => stage > 0) ||
      step.scheduled < tree.today || step.planned !== step.scheduled)) continue
    const window = period(template, cycleStart)
    const ordinal = Number(ordinalText)
    if (!window || window.start !== cycleStart || !Number.isInteger(ordinal) || ordinal < 0 ||
      ordinal >= window.count || peers.some(step => step.deadline !== window.end)) continue
    peers.sort((a, b) => a.id.localeCompare(b.id))
    const first = peers[0]
    if (peers.some(step => step.practice?.key !== first.practice?.key)) continue
    const includeWeekends = homeworkIncludesWeekends(template)
    const windowStart = homeworkOccurrenceWindow(window, includeWeekends, ordinal).start
    const start = nextHomeworkDate([windowStart, tree.firstDay, dayOf(template.created_at), tree.today].sort().at(-1)!, includeWeekends)
    if (start > first.deadline) continue
    first.minutes = peers.reduce((sum, step) => sum + step.minutes, 0)
    first.planNote = [...new Set(peers.map(step => step.planNote).filter(Boolean))].join('\n') || undefined
    first.name = template.name
    first.scheduled = start
    first.planned = start
    first.slot = null
    first.stages = []
    first.flowers = { collected: 0, elapsedMs: 0, complete: false }
    for (const peer of peers.slice(1)) mergedIds.add(peer.id)
  }
  if (mergedIds.size) tree.steps = tree.steps.filter(step => !mergedIds.has(step.id))
}

/** Apply weekend changes to pending assignments while preserving historical and started work. */
function syncWeekendTasks(tree: TreeData, templates: Homework[]) {
  const byId = new Map(templates.map((template) => [template.id, template]))
  const archived = tree.weekendExcludedSteps ?? []
  const retained: WorkStep[] = []
  const ids = new Set(tree.steps.map((step) => step.id))
  for (const step of archived) {
    const template = byId.get(step.occurrence.split('/')[0])
    if (template?.enabled && template.cycle === step.occurrence.split('/')[1] && homeworkIncludesWeekends(template) && step.scheduled >= tree.today) {
      delete step.weekdaysOnly
      if (!ids.has(step.id)) { tree.steps.push(step); ids.add(step.id) }
    } else retained.push(step)
  }
  const groups = new Map<string, WorkStep[]>()
  for (const step of tree.steps) {
    const group = groups.get(step.occurrence) ?? []
    group.push(step)
    groups.set(step.occurrence, group)
  }
  const excluded = new Set<string>()
  for (const [occurrence, steps] of groups) {
    const [templateId, cycle, originalDay] = occurrence.split('/')
    const template = byId.get(templateId)
    if (!template?.enabled || template.cycle !== cycle || !originalDay || steps.some(hasHomeworkProgress)) continue
    const includeWeekends = homeworkIncludesWeekends(template)
    if (includeWeekends) {
      for (const step of steps) delete step.weekdaysOnly
      continue
    }
    if (steps.some(step => !step.planned || step.deadline < tree.today)) continue
    if (cycle === 'daily') {
      for (const step of steps) step.weekdaysOnly = true
      if (!isWeekend(originalDay) || originalDay < tree.today ||
        steps.some(step => step.scheduled < tree.today || step.planned! < tree.today || !isWeekend(step.planned!))) continue
    }
    if (cycle !== 'daily') {
      for (const step of steps) step.weekdaysOnly = true
      const placements = steps.map(step => nextHomeworkDate(step.planned! < tree.today ? tree.today : step.planned!, false))
      if (placements.every((day, index) => day <= steps[index].deadline)) {
        steps.forEach((step, index) => {
          if (step.scheduled >= tree.today && isWeekend(step.scheduled)) step.scheduled = placements[index]
          if (isWeekend(step.planned!)) { step.planned = placements[index]; step.slot = null }
        })
        continue
      }
      // An open flexible task keeps its receipt and deadline when the next weekday is after it.
      if (steps.some(isCycleHomework) && steps.some(step => step.scheduled < tree.today)) continue
    }
    excluded.add(occurrence)
    for (const step of steps) {
      step.slot = null
      // Release legacy preview reservations without consumption. Calendar snapshots
      // are already authored for this occurrence and survive disabling weekends.
      if (!step.practice?.calendarBased) delete step.practice
      retained.push(step)
    }
    for (const progress of Object.values(tree.practiceProgress ?? {})) {
      if (progress.activeOccurrence === occurrence) progress.activeOccurrence = null
    }
  }
  if (excluded.size) tree.steps = tree.steps.filter((step) => !excluded.has(step.occurrence))
  if (retained.length || tree.weekendExcludedSteps) tree.weekendExcludedSteps = retained
}

/** Spread occurrences across their window. Keys survive revisiting overlapping seven-day views. */
export function schedule(tree: TreeData, templates: Homework[], from: string, through: string, fillCurrentWindow = false) {
  const enabledLife = new Set(templates.filter(t => t.enabled && t.subject === 'life').map(t => t.id))
  const removed = new Set<string>()
  const retain = (step: WorkStep) => {
    if (step.subject !== 'life' || step.end) return true
    if (step.crown) return step.scheduled === tree.today
    const keep = enabledLife.has(step.occurrence.split('/')[0]) && step.scheduled === tree.today &&
      step.occurrence.split('/')[1] === 'daily' && step.id.endsWith('/0')
    if (!keep) removed.add(step.occurrence)
    else {
      step.start = null
      delete step.pausedAt
      step.stages = [0]
      step.minutes = 0
    }
    return keep
  }
  tree.steps = tree.steps.filter(retain)
  tree.weekendExcludedSteps = tree.weekendExcludedSteps?.filter(retain)
  for (const progress of Object.values(tree.practiceProgress ?? {})) {
    if (progress.activeOccurrence && removed.has(progress.activeOccurrence)) progress.activeOccurrence = null
  }
  templates = templates.map(t => t.subject === 'life'
    ? { ...t, cycle: 'daily', include_weekends: homeworkIncludesWeekends(t), estimated_minutes: 0, practice_binding: null }
    : t)
  const periodic = templates.filter(usesPeriodicHomework)
  const regular = templates.filter(t => !usesPeriodicHomework(t))
  if (!fillCurrentWindow) {
    // Leaving a periodic schedule retires only untouched snapshots. Saved work keeps its original rules.
    const regularIds = new Set(regular.map(t => t.id))
    if (tree.periodicCourseAnchors) {
      for (const id of regularIds) delete tree.periodicCourseAnchors[id]
    }
    const protectedOccurrences = new Set(tree.steps.filter(hasHomeworkProgress).map(s => s.occurrence))
    tree.steps = tree.steps.filter(step => !step.periodic || !regularIds.has(step.occurrence.split('/')[0]) ||
      step.deadline < tree.today || protectedOccurrences.has(step.occurrence))
  }
  for (const template of periodic) {
    if (template.enabled) schedulePeriodicHomework(tree, template, from, through, fillCurrentWindow)
  }
  templates = regular
  if (!fillCurrentWindow) {
    syncWeekendTasks(tree, templates)
    syncWeeklyHomework(tree, templates)
    syncUntimedHomework(tree, templates)
    syncFlowerSessions(tree, templates)
    syncHomeworkContent(tree, templates)
    tree.practiceScheduleVersion = PRACTICE_SCHEDULE_VERSION
  }
  for (const step of tree.steps) {
    if (!fillCurrentWindow && !step.skipped && !step.end && !step.start && !step.planned && step.scheduled) step.planned = step.scheduled
  }
  const existing = new Set([
    ...tree.steps,
    ...(tree.weekendExcludedSteps ?? []),
  ].map((s) => s.occurrence))
  const cycleTargets = new Map<string, number>()
  for (const step of tree.steps) {
    const key = homeworkCycleKey(step)
    if (key && step.cycleTarget) cycleTargets.set(`${key}/${step.deadline}`, step.cycleTarget)
  }
  // Legacy receipts continue to occupy their week even when there is no remaining task to consolidate.
  for (const occurrence of [...existing]) {
    const [id, cycle, start] = occurrence.split('/')
    if (cycle === 'weekly' && start) existing.add(weeklyOccurrence(id, start))
  }
  const load = new Map<string, number>()
  for (const s of tree.steps)
    if (!s.skipped && s.planned && !isExhaustedPendingStep(tree, s)) load.set(s.planned, (load.get(s.planned) ?? 0) + s.stages.length)
  const active = templates
    .filter((t) => t.enabled)
    .sort((a, b) => a.priority.localeCompare(b.priority) || a.id.localeCompare(b.id))
  for (const t of active.sort(
    (a, b) => Number(b.cycle === 'daily') - Number(a.cycle === 'daily'),
  )) {
    const includeWeekends = homeworkIncludesWeekends(t)
    const binding = t.practice_binding
    // Keep the original catalog for legacy makeup even if the entry changes before its first use.
    if (binding && !binding.progression && legacyPracticeCursor(tree, binding).exhausted) continue
    const segmented = usesFlowerSessions(t)
    const currentWindow = isMultiweekCycle(t.cycle) ? period(t, tree.today) : null
    const scheduleThrough = !fillCurrentWindow && currentWindow && currentWindow.end > through ? currentWindow.end : through
    const mathCanRefill = t.subject === 'math' && !segmented && binding?.progression?.enabled && binding.progression.mode !== 'homework' &&
      binding.rows.some(row => row.values.problemId)
    const first = dayOf(t.created_at) > tree.firstDay ? dayOf(t.created_at) : tree.firstDay
    const retainedPeriods = tree.steps.filter(step => step.periodic && step.occurrence.startsWith(t.id + '/'))
    for (let day = from; day <= scheduleThrough; day = shift(day, 1)) {
      if (!includeWeekends && isWeekend(day)) continue
      if (t.subject === 'life' && (day !== tree.today || tree.steps.some(s =>
        s.occurrence.startsWith(t.id + '/') && s.scheduled === day && s.end))) continue
      if (day < first) continue
      const p = period(t, day)
      if (!p || day > p.end) continue
      if (retainedPeriods.some(step => step.occurrence.split('/')[2] <= p.end && step.deadline >= p.start)) continue
      if (usesWeeklyHomework(t)) {
        const occurrence = weeklyOccurrence(t.id, p.start)
        if (existing.has(occurrence) || day !== nextHomeworkDate([p.start, first, from].sort().at(-1)!, includeWeekends)) continue
        const step = createWeeklyHomework(t, p.start, p.end, day)
        if (isExhaustedPendingStep(tree, step)) continue
        existing.add(occurrence)
        tree.steps.push(step)
        continue
      }
      const days = homeworkDayCount(p.start, p.end, includeWeekends)
      const count = Math.min(days, cycleTargets.get(`${t.id}/${t.cycle}/${p.start}/${p.end}`) ?? p.count)
      if (!count) continue
      const ordinal = Math.ceil(homeworkDayCount(p.start, day, includeWeekends) * count / days) - 1
      const { start: windowStart, end: windowEnd } = homeworkOccurrenceWindow(p, includeWeekends, ordinal, count)
      if (day !== windowStart && day !== nextHomeworkDate(first, includeWeekends) &&
        !(fillCurrentWindow && day === nextHomeworkDate(from, includeWeekends))) continue
      const occurrence = [t.id, t.cycle, p.start, ordinal].join('/')
      if (existing.has(occurrence)) continue
      const practice = binding?.progression ? calendarPractice(binding, day, occurrence) : undefined
      if (practice?.exhausted && !mathCanRefill) continue
      existing.add(occurrence)
      const parts = homeworkParts(t.estimated_minutes, segmented)
      parts.forEach((minutes, index) => {
        const flowers =
          t.subject === 'life' && index < parts.length - 1
            ? 0
            : flowersForMinutes(t.subject, minutes)
        let planned: string | null = null
        let lowestLoad = Infinity
        for (let d = day; d <= windowEnd && d <= through; d = shift(d, 1)) {
          if (!includeWeekends && isWeekend(d)) continue
          const used = load.get(d) ?? 0
          if (used < lowestLoad) {
            planned = d
            lowestLoad = used
          }
        }
        if (isMultiweekCycle(t.cycle)) planned = day
        if (planned && !practice?.exhausted) load.set(planned, (load.get(planned) ?? 0) + flowers)
        const step: WorkStep = {
          ...(!includeWeekends ? { weekdaysOnly: true as const } : {}),
          ...(segmented ? { flowers: { collected: 0, elapsedMs: 0, complete: false } } : {}),
          ...(isMultiweekCycle(t.cycle) ? { cycleTarget: count } : {}),
          ...(practice ? { practice: structuredClone(practice) } : {}),
          id: occurrence + '/' + index,
          occurrence,
          practiceBindingKey: binding?.progression ? undefined : binding?.key,
          practiceEntryName: binding?.name,
          name: parts.length === 1 ? t.name : t.name + '（' + (index + 1) + '/2）',
          notes: t.notes,
          subject: t.subject,
          priority: t.priority,
          minutes,
          scheduled: planned ?? day,
          planned,
          deadline: p.end,
          start: null,
          end: null,
          settled: false,
          popped: false,
          slot: null,
          returned: null,
          sun: 0,
          water: 0,
          stages: Array.from({ length: segmented ? 0 : flowers }, () => 0),
          audit: [],
        }
        tree.steps.push(step)
      })
    }
  }
  for (const template of templates) planMathQuestions(tree, template)
  const multiweekTemplates = new Map(active.filter(t => isMultiweekCycle(t.cycle)).map(t => [t.id, t]))
  // Carry each unfinished cycle occurrence forward without changing its course or deadline.
  for (const step of tree.steps) {
    const [templateId, cycle, start] = step.occurrence.split('/')
    const template = multiweekTemplates.get(templateId)
    if (!step.periodic && !step.cycleTarget && step.deadline >= tree.today && homeworkCycleKey(step) && template?.cycle === cycle) {
      const window = period(template, start)
      if (window && window.start === start && window.end === step.deadline)
        step.cycleTarget = cycleTargets.get(`${templateId}/${cycle}/${start}/${step.deadline}`) ?? window.count
    }
    if (step.planned && !step.end && !step.skipped && isCycleHomework(step))
      step.planned = taskLeafDay(step, tree.today)
  }
}
