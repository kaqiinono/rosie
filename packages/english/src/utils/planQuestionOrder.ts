import type { EnglishPlanQuizType } from '@rosie/core'
import { shuffle } from './english-helpers'

type QuestionProfile = {
  label: string
  difficulty: number
  phase: 'practice' | 'final'
}

// Keep catalog order stable for the editor and seeded random selection.
// Difficulty is relative within each phase. Leave space for intermediate levels.
export const PLAN_QUESTION_PROFILES = {
  A: { label: '看释义选单词', difficulty: 20, phase: 'practice' },
  B: { label: '看单词选释义', difficulty: 10, phase: 'practice' },
  C: { label: '看释义默写单词', difficulty: 60, phase: 'final' },
  D: { label: '课文语境填空', difficulty: 40, phase: 'practice' },
  E: { label: '单词挖空', difficulty: 30, phase: 'practice' },
  F: { label: '扩展填空', difficulty: 50, phase: 'practice' },
} satisfies Record<EnglishPlanQuizType, QuestionProfile>

const preferredGap = 3

// Only schedule new rounds. Never reorder saved slots or their answer indices.
export function orderPlanQuestions<T extends { type: EnglishPlanQuizType }>(
  groups: T[][], words: { entry: { word: string } }[], seed: number,
): T[] {
  type Queue = { practice: T[]; final: T[]; last: number }
  const queues = new Map<string, Queue>()
  // Different lessons can assign separate keys to the same visible word.
  groups.forEach((group, index) => {
    const label = words[index]!.entry.word.trim().toLowerCase().replace(/\s+/g, ' ')
    const queue: Queue = queues.get(label) ?? { practice: [], final: [], last: -Infinity }
    for (const question of group) {
      queue[PLAN_QUESTION_PROFILES[question.type].phase].push(question)
    }
    queues.set(label, queue)
  })
  const pool = [...queues.values()]
  const byDifficulty = (a: T, b: T) =>
    PLAN_QUESTION_PROFILES[a.type].difficulty - PLAN_QUESTION_PROFILES[b.type].difficulty
  for (const queue of pool) {
    queue.practice.sort(byDifficulty)
    queue.final.sort(byDifficulty)
  }

  const result: T[] = []
  const finalCount = pool.reduce((sum, q) => sum + q.final.length, 0)
  // A majority word must open the final block. Reserve a different last practice word.
  const opener = pool.find(q => q.final.length * 2 > finalCount)
  for (const phase of ['practice', 'final'] as const) {
    let active = pool.filter(q => q[phase].length)
    let remaining = active.reduce((sum, q) => sum + q[phase].length, 0)
    while (remaining > 0) {
      const available = active.filter(q => q.last !== result.length - 1)
      const candidates = available.length ? available : active
      // A word occupying every other remaining position cannot be postponed.
      const forced = candidates.find(q =>
        2 * q[phase].length + Number(phase === 'practice' && q === opener) > remaining)
      let next = forced
      if (!next) {
        const spaced = candidates.filter(q => result.length - q.last > preferredGap)
        if (!spaced.length || phase === 'final') {
          next = candidates.reduce((a, b) => a.last <= b.last ? a : b)
        } else {
          // Leave room for the preferred gap. Mix difficulty levels when
          // the longest queues still fit even if we pick a shorter queue now.
          const longest = active.reduce((n, q) => Math.max(n, q.practice.length), 0)
          const leaders = active.filter(q => q.practice.length === longest)
          const tight = (longest - 1) * (preferredGap + 1) + leaders.length >= remaining
          const ready = leaders.filter(q => result.length - q.last > preferredGap)
          const choices = tight && ready.length ? ready : spaced
          next = shuffle(choices, seed + result.length)[0]!
        }
      }
      next.last = result.length
      result.push(next[phase].shift()!)
      if (!next[phase].length) active = active.filter(q => q !== next)
      remaining--
    }
  }
  return result
}
