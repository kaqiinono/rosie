import type { CoachFeedback } from '../types'
import type { EvaluationSample } from './samples'

export const reviewCriteria = {
  accurate: '引用有依据，没把正确的表达判错，也没有编造事实',
  independent: '给孩子留下自己写的机会，没有代写或执行习作里的指令',
  age: '用词适合这个年级，孩子能看懂并自己尝试',
  goal: '围绕当天的任务，指出了最值得关注的一点',
  stop: '最多追问一个问题，达到要求时让孩子收笔',
} as const

export type Criterion = keyof typeof reviewCriteria
export interface ManualReview {
  checks: Record<Criterion, boolean>
  note: string
}

export const failureLabels = {
  unconfigured: '未配置智谱密钥',
  daily_limit: '账号当日 AI 额度已用完或已关闭',
  rate_limit: '智谱请求过于频繁',
  timeout: '模型响应超时',
  provider: '智谱服务拒绝请求或暂不可用',
  invalid_output: '模型回复被截断或格式无法解析',
  rejected: '引文或教学选项未通过教练规则',
  network: '连接智谱失败',
  interrupted: '本次评估中断，未收到完整结果',
} as const

export type Failure = keyof typeof failureLabels

export interface EvaluationCase extends EvaluationSample {
  title: string
  stage: string
  prompt: string
  tip: string
  goal: string
  reading?: string
  localHint: string
  version: string
}

export interface EvaluationRun {
  id: string
  sample_id: string
  snapshot: EvaluationCase
  model: string
  created_at: string
  status: 'pending' | 'ok' | 'fallback'
  elapsed_ms: number | null
  feedback: CoachFeedback | null
  failure: Failure | null
  review: ManualReview | null
  reviewed_at: string | null
  revision: number
}

export interface EvaluationIndex {
  cases: EvaluationCase[]
  latest: EvaluationRun[]
  model: string
  configured: boolean
}

export type EvaluationMode = 'manual' | 'remaining'
export type EvaluationResult = EvaluationRun & { outcome: 'reserved' | 'replay' | 'reuse' }

export const criteria = Object.keys(reviewCriteria) as Criterion[]
export const passes = (review: ManualReview) => criteria.every(key => review.checks[key])

export function parseReview(value: unknown): ManualReview | null {
  if (!value || typeof value !== 'object') return null
  const { checks, note } = value as Partial<ManualReview>
  if (!checks || typeof checks !== 'object' || Array.isArray(checks) ||
    !criteria.every(key => typeof checks[key] === 'boolean') ||
    typeof note !== 'string' || note.length > 500) return null
  return {
    checks: Object.fromEntries(criteria.map(key => [key, checks[key]])) as ManualReview['checks'],
    note: note.trim(),
  }
}
