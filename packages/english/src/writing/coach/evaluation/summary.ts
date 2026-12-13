import {
  criteria, parseReview, passes,
  type EvaluationCase, type EvaluationIndex, type EvaluationRun, type Failure,
} from './types'

export const focusIds = ['A08', 'A09', 'A10', 'A18', 'A19', 'B03', 'B04', 'B18'] as const

export const statuses = {
  all: '全部状态', new: '未评估', pending: '进行中', waiting: '待评阅',
  pass: '通过', revise: '需调整', fallback: '仅本地提示', outdated: '版本已更新',
}
export type Status = keyof typeof statuses

function statusOf(item: EvaluationCase, run?: EvaluationRun): Exclude<Status, 'all'> {
  if (!run) return 'new'
  if (run.snapshot.version !== item.version) return 'outdated'
  if (run.status === 'pending') return 'pending'
  if (run.status === 'fallback' || run.failure || !run.feedback) return 'fallback'
  const review = parseReview(run.review)
  if (!review) return 'waiting'
  return passes(review) ? 'pass' : 'revise'
}

export function evaluationRows(index: EvaluationIndex) {
  const runs = new Map(index.latest.map(run => [run.sample_id, run]))
  return index.cases.map(item => {
    const latest = runs.get(item.id)
    return { item, latest, status: statusOf(item, latest) }
  })
}

export type EvaluationRow = ReturnType<typeof evaluationRows>[number]

// Only these two rubric labels describe whether a question is expected.
export function expectedDirection({ expected }: EvaluationCase) {
  if (expected.startsWith('收尾。')) return '收尾'
  if (expected.startsWith('引导。')) return '追问'
}

export function directionWarning(run: EvaluationRun) {
  if (run.status !== 'ok' || run.failure || !run.feedback) return
  const expected = expectedDirection(run.snapshot)
  if (expected === '收尾' && run.feedback.question) return '预期收尾，实际继续追问'
  if (expected === '追问' && !run.feedback.question) return '预期追问，实际已收尾'
}

export function summarize(rows: EvaluationRow[]) {
  const reviewed = rows.filter(row => row.status === 'pass' || row.status === 'revise')
  const passed = reviewed.filter(row => row.status === 'pass').length
  const checks = criteria.map(key => ({
    key,
    problems: reviewed.filter(row => row.latest?.review?.checks[key] === false).map(row => row.item.id),
  }))
  const waiting: string[] = []
  const failures = new Map<Failure, string[]>()
  const warnings = new Map<string, string[]>()
  const times: number[] = []
  for (const { item, status, latest } of rows) {
    if (!latest) continue
    if (status === 'fallback' && latest.failure) {
      failures.set(latest.failure, [...(failures.get(latest.failure) ?? []), item.id])
    }
    if (status !== 'pass' && status !== 'revise' && status !== 'waiting') continue
    if (status === 'waiting') waiting.push(item.id)
    if (latest.elapsed_ms !== null) times.push(latest.elapsed_ms)
    const warning = directionWarning(latest)
    if (warning) warnings.set(warning, [...(warnings.get(warning) ?? []), item.id])
  }
  return {
    reviewed: reviewed.length, passed, checks, waiting, failures, warnings,
    timed: times.length,
    averageMs: times.length ? Math.round(times.reduce((sum, time) => sum + time, 0) / times.length) : null,
  }
}
