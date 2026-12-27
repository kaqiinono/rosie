import type { GradedCell } from './special/types'
import type { Result } from './final-review/useReviewProgress'

export type WritingResult = 'correct' | 'wrong' | 'pending' | 'practice'
export type ReviewResult = Result | 'pending'

// 一道词语题只记一次。选写字不参与判断，未判完的题先留在待批区。
export function writingResult(cells: readonly Pick<GradedCell, 'outcome'>[]): WritingResult {
  if (cells.some(c => c.outcome === 'pending')) return 'pending'
  if (cells.some(c => c.outcome === 'incorrect')) return 'wrong'
  if (cells.some(c => c.outcome === 'unanswered')) return 'practice'
  return cells.some(c => c.outcome === 'correct') ? 'correct' : 'practice'
}

export function practiceCounts(results: readonly (WritingResult | ReviewResult)[]) {
  const counts = { correct: 0, graded: 0, pending: 0, unscored: 0, self: 0, weak: 0 }
  for (const value of results) {
    if (value === 'correct') counts.correct++
    if (value === 'correct' || value === 'wrong') counts.graded++
    else if (value === 'practice') counts.unscored++
    else counts[value]++
  }
  return counts
}

// 云端的 done 同时代表答对、自评和送批。仅保留本机每个题单最近一轮的原始判定。
export type ReviewLog = { key: string; run: number; marks: Record<string, ReviewResult> }
export function recordReview(key: string, run: number, id: string, value: ReviewResult, memory?: ReviewLog): ReviewLog {
  const marks: Record<string, ReviewResult> = memory?.key === key && memory.run === run ? { ...memory.marks } : {}
  try {
    const cached = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (cached?.run === run && cached.marks && typeof cached.marks === 'object') {
      for (const [name, mark] of Object.entries(cached.marks)) {
        if (mark === 'correct' || mark === 'wrong' || mark === 'pending' || mark === 'self' || mark === 'weak') {
          marks[name] = mark
        }
      }
    }
  } catch { /* 当前页面内仍可汇总。 */ }
  marks[id] = value
  const log = { key, run, marks }
  try { localStorage.setItem(key, JSON.stringify(log)) } catch { /* 不影响交题。 */ }
  return log
}
