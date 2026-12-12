import type { AiSubject } from '../types'

export interface AiConversationMetricRow {
  role: string
  sources: unknown
}

export interface AiTeachingMetricRow {
  subject: AiSubject
  status: string
  hint_level: number
  attempt_count: number
  state: unknown
}

export interface AiQualityMetrics {
  assistantResponses: number
  chat: {
    prepared: number
    cacheHits: number
    modelCalls: number
    successfulCalls: number
    fallbackResponses: number
    failures: Record<string, number>
    inputTokens: number
    outputTokens: number
    callsWithTokenCounts: number
  }
  knowledgeHitRate: number
  noSourceRate: number
  teachingSessions: number
  teachingCompletionRate: number
  verifiedSessions: number
  averageHintLevel: number
  averageAttempts: number
  bySubject: Record<AiSubject, { sessions: number; completed: number; verified: number }>
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

export function aggregateAiQualityMetrics(
  conversations: AiConversationMetricRow[],
  sessions: AiTeachingMetricRow[],
): AiQualityMetrics {
  const assistant = conversations.filter((row) => row.role === 'assistant')
  let knowledgeHits = 0
  const chat: AiQualityMetrics['chat'] = {
    prepared: 0, cacheHits: 0, modelCalls: 0, successfulCalls: 0, fallbackResponses: 0,
    failures: {}, inputTokens: 0, outputTokens: 0, callsWithTokenCounts: 0,
  }
  for (const { sources } of assistant) {
    if (!Array.isArray(sources)) continue
    if (sources.some((s) => isRecord(s) && typeof s.sourceRef === 'string')) knowledgeHits++
    const usage = sources.at(-1)?.chatUsage
    if (!isRecord(usage)) continue
    if (usage.mode === 'prepared') chat.prepared++
    if (usage.mode === 'cache') chat.cacheHits++
    if (usage.mode === 'glm') {
      chat.modelCalls++
      chat.successfulCalls++
    }
    if (usage.mode === 'fallback') {
      chat.fallbackResponses++
      const reason = usage.failure
      if (typeof reason === 'string' &&
        ['unconfigured', 'daily_limit', 'quota', 'rate_limit', 'timeout', 'unavailable'].includes(reason)) {
        chat.failures[reason] = (chat.failures[reason] ?? 0) + 1
        if (reason !== 'daily_limit' && reason !== 'unconfigured') chat.modelCalls++
      }
    }
    if (typeof usage.inputTokens === 'number' && typeof usage.outputTokens === 'number' &&
      Number.isSafeInteger(usage.inputTokens) && usage.inputTokens >= 0 &&
      Number.isSafeInteger(usage.outputTokens) && usage.outputTokens >= 0) {
      chat.inputTokens += usage.inputTokens
      chat.outputTokens += usage.outputTokens
      chat.callsWithTokenCounts++
    }
  }
  const bySubject: AiQualityMetrics['bySubject'] = {
    english: { sessions: 0, completed: 0, verified: 0 },
    math: { sessions: 0, completed: 0, verified: 0 },
    chinese: { sessions: 0, completed: 0, verified: 0 },
  }
  let completed = 0
  let verified = 0
  let hintTotal = 0
  let attemptTotal = 0
  for (const row of sessions) {
    const subject = bySubject[row.subject]
    subject.sessions += 1
    hintTotal += row.hint_level
    attemptTotal += row.attempt_count
    if (row.status === 'completed') {
      completed += 1
      subject.completed += 1
    }
    if (isRecord(row.state) && isRecord(row.state.verification)) {
      verified += 1
      subject.verified += 1
    }
  }
  const responseCount = assistant.length
  const sessionCount = sessions.length
  return {
    assistantResponses: responseCount,
    chat,
    knowledgeHitRate: responseCount ? knowledgeHits / responseCount : 0,
    noSourceRate: responseCount ? (responseCount - knowledgeHits) / responseCount : 0,
    teachingSessions: sessionCount,
    teachingCompletionRate: sessionCount ? completed / sessionCount : 0,
    verifiedSessions: verified,
    averageHintLevel: sessionCount ? hintTotal / sessionCount : 0,
    averageAttempts: sessionCount ? attemptTotal / sessionCount : 0,
    bySubject,
  }
}
