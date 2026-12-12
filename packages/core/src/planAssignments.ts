import type { MathPlanProblem } from './type'

type Assignment = Pick<MathPlanProblem, 'assignmentId' | 'key'>

export function planAssignmentId(problem: Assignment, date: string): string {
  return problem.assignmentId ?? `${date}::${problem.key}`
}

export function isPlanProblemDone(
  problem: Assignment,
  date: string,
  doneKeys: ReadonlySet<string> | string[],
): boolean {
  const done = doneKeys instanceof Set ? doneKeys : new Set(doneKeys)
  // Assignment-aware plans must never fall back to the old problem-only key:
  // the same problem can be scheduled on several dates. Legacy plans without
  // assignmentId keep the old lookup until they are normalized on load.
  return (
    done.has(planAssignmentId(problem, date)) ||
    (problem.assignmentId == null && done.has(problem.key))
  )
}
