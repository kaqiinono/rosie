import type { Homework } from '@rosie/tasks'
import { schedule } from './schedule'
import { hasHomeworkProgress, usesPeriodicHomework } from './periodicHomework'
import { isExhaustedPendingStep, type TreeData, type WorkStep } from './types'

export function regenerationTargets(tree: TreeData, from: string, through: string, templates?: Homework[]) {
  const groups = new Map<string, WorkStep[]>()
  const periodicIds = new Set(templates ? templates.filter(usesPeriodicHomework).map(t => t.id) :
    Object.keys(tree.periodicCourseAnchors ?? {}))
  for (const step of [...tree.steps, ...(tree.weekendExcludedSteps ?? [])]) {
    const [id, cycle, start] = step.occurrence.split('/')
    if (step.crown || isExhaustedPendingStep(tree, step)) continue
    // A partial range cannot replace just one old ordinal with a whole-cycle occurrence.
    const key = step.periodic || periodicIds.has(id) ? [id, cycle, start].join('/') : step.occurrence
    const group = groups.get(key) ?? []
    group.push(step)
    groups.set(key, group)
  }
  const occurrences = new Set<string>()
  let count = 0
  for (const steps of groups.values()) {
    if (!steps.every(step => {
      const date = step.planned ?? step.scheduled
      return date >= tree.today && date >= from && date <= through && step.scheduled >= tree.today &&
        !hasHomeworkProgress(step)
    })) continue
    for (const step of steps) occurrences.add(step.occurrence)
    count += steps.length
  }
  return { occurrences, count }
}

export function regenerateHomework(tree: TreeData, templates: Homework[], from: string, through: string) {
  const { occurrences } = regenerationTargets(tree, from, through, templates)
  const retained = structuredClone(tree.steps.filter(step => !occurrences.has(step.occurrence)))
  const retainedIds = new Set(retained.map(step => step.id))
  tree.steps = structuredClone(retained)
  tree.weekendExcludedSteps = tree.weekendExcludedSteps?.filter(step => !occurrences.has(step.occurrence))
  for (const progress of Object.values(tree.practiceProgress ?? {})) {
    if (progress.activeOccurrence && occurrences.has(progress.activeOccurrence)) progress.activeOccurrence = null
  }
  // Include a weekly/monthly window already in progress at the selected start date.
  schedule(tree, templates, from, through, true)
  // Scheduling also refreshes template labels; preserve out-of-range/protected records exactly.
  tree.steps = [...retained, ...tree.steps.filter(step => !retainedIds.has(step.id))]
}
