import type { Approach, Genre, WorkSummary, WritingContent, WritingTask } from '../types'

export const isDelayed = (key: string) => key.startsWith('ws-later-')

// These are writing conditions, not proficiency scores. Never infer a level for
// an old manuscript, a daily course, a reading assignment or a stage assessment.
export function nextApproach(genre: Genre, works: WorkSummary[], initial: Approach = 1): Approach {
  const history = works.filter(work => work.finished && work.genre === genre &&
    (work.mode === 'lesson' || work.mode === 'transfer' || isDelayed(work.task_key)) &&
    work.approach && work.approach <= 4)
  const latest = history[0]
  if (!latest?.approach) return initial
  const level = latest.approach
  if (latest.nextHelp === 'more') return Math.max(1, level - 1) as Approach
  if (latest.nextHelp === 'same') return level
  if (latest.nextHelp === 'less') return Math.min(4, level + 1) as Approach

  // Look for the author's own positive reflection on two distinct topics.
  // The planner is expected in L1/L2. Re-opening extra help keeps the same suggestion.
  const other = history.find(item => item.task_key !== latest.task_key)
  const ready = (item: WorkSummary) => {
    const used = item.approach
    if (!used || Math.abs(used - level) > 1 || !item.traits.length) return false
    return item.support.every(hint => (used <= 2 && hint === 'plan') || (used === 1 && hint === 'model'))
  }
  return other && ready(latest) && ready(other) ? Math.min(4, level + 1) as Approach : level
}

export function availableApproaches(task: WritingTask): Approach[] {
  if (task.mode === 'free' && (task.id.startsWith('studio-') || (task.id === 'free' && !task.genre))) return [5]
  if (task.mode !== 'lesson' && task.mode !== 'transfer' && !isDelayed(task.id)) return []
  return task.model ? [1, 2, 3, 4] : [2, 3, 4]
}

export function startApproach(content: WritingContent, works: WorkSummary[]): WritingContent {
  const { task } = content
  const options = availableApproaches(task)
  if (!options.length) return content
  if (options[0] === 5) return { ...content, approach: 5, support: task.prompt ? ['idea'] : [] }
  const target = isDelayed(task.id) ? 4 : task.genre
    ? nextApproach(task.genre, works, task.mode === 'lesson' ? 1 : 3) : 3
  const approach = options.includes(target) ? target : options[0]
  // A prompt with no model can never be given the previous topic's answer.
  return {
    ...content, approach, stage: approach <= 2 ? 'plan' : 'draft',
    support: approach === 1 ? ['plan', 'model'] : approach === 2 ? ['plan'] : [],
  }
}
