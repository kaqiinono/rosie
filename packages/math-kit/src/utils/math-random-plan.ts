import type { MathPlanProblem, MathWeeklyPlan, ProblemSet } from '@rosie/core'
import { collectPoolItems } from './math-helpers'

function shuffle<T>(values: T[]): T[] {
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const value = values[i]!
    values[i] = values[j]!
    values[j] = value
  }
  return values
}

/** Freeze the draw once. Dates are assigned only as the learner finishes each batch. */
export function drawMathPlanBatches(
  planId: string, mode: NonNullable<MathWeeklyPlan['randomMode']>, quantity: number,
  lessons: string[], sections: Record<string, string[]>, tags: Record<string, string[]>,
  sets: Record<string, ProblemSet>,
): MathPlanProblem[][] {
  if (!Number.isSafeInteger(quantity) || quantity < 1) throw new Error('随机数量必须是正整数')
  const pool = shuffle(collectPoolItems(lessons, sections, sets, tags, {}))
  // Stable sort preserves the random order of questions with the same difficulty.
  pool.sort((a, b) => a.difficulty - b.difficulty)
  const queues = new Map<string, MathPlanProblem[]>()
  const seen = new Set<string>()
  for (const { prob } of pool) {
    if (seen.has(prob.key)) continue
    seen.add(prob.key)
    const queue = queues.get(prob.lessonId) ?? []
    queue.push({ ...prob, assignmentId: `${planId}::${prob.key}` })
    queues.set(prob.lessonId, queue)
  }
  const rotation = shuffle([...queues.keys()])
  const batches: MathPlanProblem[][] = []
  while (rotation.length) {
    const count = mode === 'all' ? rotation.length : Math.min(quantity, rotation.length)
    const selected = rotation.splice(0, count)
    const batch = selected.map((lesson) => {
      const queue = queues.get(lesson)!
      const problem = queue.shift()!
      if (queue.length) rotation.push(lesson)
      return problem
    })
    batches.push(batch)
  }
  return batches
}
