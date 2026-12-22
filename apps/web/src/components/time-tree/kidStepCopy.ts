import type { PracticePreview } from '@/lib/time-tree/practicePreview'
import type { Homework, PracticeEntryRow } from '@rosie/tasks'
import { completionReward } from '@/lib/time-tree/rewards'
import { weeklyHomeworkStart } from '@/lib/time-tree/flowers'
import { homeworkBoardUnits } from '@/lib/time-tree/homeworkBoardUnits'
import { elapsed, isInstantHomework, type TreeData, type WorkStep } from '@/lib/time-tree/types'

export function isDailyCalcHomework(step: WorkStep, content: PracticePreview | WorkStep['practice'], template?: Homework) {
  const href = content?.href
  const calcLink = href === '/calc' || (!!href && href.split('?')[0] === '/calc/session' &&
    new URLSearchParams(href.split('?')[1]).get('mode') === 'daily')
  // Older daily calc tasks may have only the homework name and no practice binding.
  const namedCalc = step.name.trim() === '每日口算' && !content && !step.practiceEntryName && !template?.practice_binding
  return !step.periodic && (!!step.start || !isInstantHomework(step)) && step.subject === 'math' &&
    !step.end && !step.skipped && (calcLink || namedCalc)
}

/** 孩子卡片上的说明：这次备注优先，否则用作业说明。 */
export function kidNote(step: WorkStep): string {
  return step.planNote?.trim() || step.notes.trim()
}

export function kidTime(step: WorkStep, now: number): string {
  if (step.skipped) return '这次先休息，不用做啦'
  if (step.flowers) {
    const weekly = weeklyHomeworkStart(step)
    if (step.end) return step.flowers.complete ? weekly ? '本周作业做完啦' : '整份做完啦' : '本次已收工'
    if (step.start) return `本次已做 ${Math.max(0, Math.floor((now - Date.parse(step.start)) / 60000))} 分钟`
    return `${weekly ? '周目标' : '整份预计'} ${step.minutes} 分钟`
  }
  if (step.end) {
    if (!step.start) return '做完啦，这次没计时'
    const delta = elapsed(step.start, step.end) - step.minutes
    if (delta < 0) return `比预计少用了 ${-delta} 分钟，真棒！`
    if (delta === 0) return '时间刚好，真棒！'
    return `比预计多用了 ${delta} 分钟`
  }
  if (step.start) {
    const spent = Math.max(0, Math.floor((now - Date.parse(step.start)) / 60000))
    const left = step.minutes - spent
    if (spent === 0) return `刚刚开始，还剩 ${step.minutes} 分钟！`
    if (left > 0) return `已经做了 ${spent} 分钟，还剩 ${left} 分钟！`
    if (left === 0) return `已经做了 ${spent} 分钟，时间刚好！`
    return `已经做了 ${spent} 分钟，比预计多了 ${-left} 分钟`
  }
  return `预计 ${step.minutes} 分钟`
}

export function kidReward(tree: TreeData, step: WorkStep, now: number) {
  if (step.skipped) return null
  if (step.end) {
    return { flowers: step.stages.length, sun: step.sun, water: step.water }
  }
  const early = !step.start || now - Date.parse(step.start) < step.minutes * 60000
  return { flowers: step.stages.length, ...completionReward(tree, step, tree.today, early) }
}


export function periodicProgressLabel(step: WorkStep, view: 'detail' | 'bubble' | 'deadline' = 'detail', pendingCount?: number): string {
  const progress = step.periodic
  if (!progress) return ''
  const snapshot = view === 'deadline' ? progress.atDeadline : undefined
  if (progress.mode === 'count') return `${snapshot?.repetitions ?? pendingCount ?? progress.repetitions.length}/${progress.target} 次`
  const rows = step.practice?.items?.map(item => item.row) ?? []
  const rowUnit = periodicRowUnit(rows)
  const checked = new Set(snapshot?.checked ?? progress.checked)
  const rowIds = progress.groups.flatMap(group => group.rowIds)
  const items = `${rowIds.filter(id => checked.has(id)).length}/${rowIds.length} ${rowUnit}`
  if (view === 'bubble' || step.occurrence.split('/')[1] === 'custom') return items
  return `${snapshot?.completed?.length ?? pendingCount ?? progress.completed.length}/${progress.groups.length} ${rowUnit === '题' ? '讲' : '课'} · ${items}`
}

export function boardPlanProgress(step: WorkStep, peers: readonly WorkStep[]) {
  if (!step.boardProgress?.length || step.periodic || step.skipped || (step.end && (!step.flowers || step.flowers.complete))) return
  const { unit, unitIds, completedUnitIds } = homeworkBoardUnits(step, undefined, peers)
  const total = unitIds.length
  const done = completedUnitIds.length
  if (!done || done >= total) return
  return { unit, label: `计划完成 ${done}/${total}${unit}` }
}

export function periodicRowUnit(rows: PracticeEntryRow[]): string {
  if (rows.length && rows.every(row => row.values.problemId)) return '题'
  if (rows.length && rows.every(row => row.values.sentenceId)) return '句'
  return '项'
}

export function availableCourseContent<T extends Pick<PracticePreview, 'row' | 'href' | 'items'>>(
  step: WorkStep | undefined, content: T | null | undefined, today: string,
): T | null {
  const groups = step?.periodic?.groups
  if (!groups?.length || !content || groups.every(group => group.availableFrom <= today)) return content ?? null
  const available = new Set(groups.filter(group => group.availableFrom <= today).flatMap(group => group.rowIds))
  const items = content.items?.filter(item => available.has(item.row.id)) ?? []
  if (!items.length) return null
  return { ...content, items, rows: items.map(item => item.row), row: items[0].row, href: items[0].href }
}
