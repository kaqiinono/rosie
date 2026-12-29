import { early, earlyCompare, earlyUse } from './early'
import { late, lateCompare, lateUse } from './late'
import { original } from './original'
import { papers } from './papers'
import type { Section } from './catalog'
import type { Question } from './question'
export type { Question } from './question'

const compare = [...earlyCompare, ...lateCompare]
const bank = {
  original,
  variant: [...early, ...late],
  use: [...earlyUse, ...lateUse],
  compare: [0, 1, 2].map(round => Array.from({ length: 8 }, (_, i) =>
    compare.filter(q => q.unit === i + 1)[round])),
  exam: papers,
}

export function questionsFor({ kind, number }: Section): Question[] {
  return bank[kind][number - 1]
}

export function reference(q: Question) {
  return q.kind === 'fill' ? q.blanks.join('、') : q.options[q.correct]
}
