import { CORE_SUBJECTS } from '@/components/tree-demo/garden/model'
import { isFixedLearningTask, taskLeafDay } from './cycleHomework'
import { dayOf, defaultRules, isExhaustedPendingStep, type TreeData, type WorkStep } from './types'

function harvestSteps(tree: TreeData, steps: WorkStep[], dateKey: string) {
  const due = steps.filter(step => step.end && !step.settled).sort((a, b) =>
    dayOf(a.end!).localeCompare(dayOf(b.end!)) ||
    CORE_SUBJECTS.findIndex(key => key === a.subject) - CORE_SUBJECTS.findIndex(key => key === b.subject) ||
    a.id.localeCompare(b.id),
  )
  for (const step of due) {
    step.settled = step.popped = true
    step.slot = null
    if (step.subject === 'life') {
      if (step.stages.length) tree.apples.push({ id: crypto.randomUUID(), kind: 'life', dateKey })
      continue
    }
    const rules = [...tree.ruleHistory].reverse().find(rule => rule.day <= dateKey)?.rules ?? defaultRules
    tree.remainder[step.subject] += step.stages.length
    while (tree.remainder[step.subject] >= rules[step.subject]) {
      tree.remainder[step.subject] -= rules[step.subject]
      tree.appleCount++
      tree.apples.push({
        id: crypto.randomUUID(), kind: tree.appleCount % 12 === 0 ? 'rainbow' : step.subject,
        from: step.subject, dateKey,
      })
    }
  }
}

/** The command projection contains all open steps and unsettled flowers, including old leaves. */
export function harvestCompletedLeaves(tree: TreeData, completedId?: string): string[] {
  const blocked = new Set<string>()
  const flowers = new Map<string, WorkStep[]>()
  for (const step of tree.steps) {
    if (step.skipped || step.settled || isExhaustedPendingStep(tree, step)) continue
    const day = taskLeafDay(step, tree.today)
    if (!step.end) {
      if (isFixedLearningTask(step)) blocked.add(day)
      continue
    }
    const group = flowers.get(day) ?? []
    group.push(step)
    flowers.set(day, group)
  }

  const awards = tree.rainbowLeafDays ??= tree.dailyRainbowDay ? [tree.dailyRainbowDay] : []
  const newAwards: string[] = []
  for (const day of [...flowers.keys()].sort()) {
    if (blocked.has(day)) continue
    const receipts = flowers.get(day)!
    harvestSteps(tree, receipts, day)
    const fixed = receipts.filter(isFixedLearningTask)
    if (!fixed.length || awards.includes(day)) continue
    const last = [...tree.apples].reverse().find(apple => apple.dateKey === day && apple.kind !== 'life')
    const trigger = fixed.find(step => step.id === completedId) ??
      fixed.reduce((latest, step) => step.end! >= latest.end! ? step : latest)
    if (last) last.kind = 'rainbow'
    else {
      tree.appleCount++
      tree.apples.push({ id: crypto.randomUUID(), kind: 'rainbow', from: trigger.subject, dateKey: day })
    }
    awards.push(day)
    tree.dailyRainbowDay = day
    trigger.dailyRainbow = true
    newAwards.push(day)
  }
  return newAwards
}
