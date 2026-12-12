import { describe, expect, it } from 'vitest'
import { aggregateAiQualityMetrics } from '@rosie/ai'

describe('AI quality metrics', () => {
  it('distinguishes calls, saved replies and skipped calls without counting metadata as evidence', () => {
    const rows = [
      { mode: 'prepared' }, { mode: 'cache' },
      { mode: 'glm', inputTokens: 60, outputTokens: 12 },
      { mode: 'fallback', failure: 'quota' },
      { mode: 'fallback', failure: 'daily_limit' },
      { mode: 'fallback', failure: 'unconfigured' },
    ].map((chatUsage) => ({ role: 'assistant', sources: [{ chatUsage }] }))
    const result = aggregateAiQualityMetrics(rows, [])
    expect(result.knowledgeHitRate).toBe(0)
    expect(result.chat).toMatchObject({
      prepared: 1, cacheHits: 1, modelCalls: 2, successfulCalls: 1, fallbackResponses: 3,
      failures: { quota: 1, daily_limit: 1, unconfigured: 1 },
      callsWithTokenCounts: 1, inputTokens: 60, outputTokens: 12,
    })
  })

  it('aggregates only non-sensitive counters and rates', () => {
    const result = aggregateAiQualityMetrics(
      [
        { role: 'user', sources: [] },
        { role: 'assistant', sources: [{ sourceRef: 'a' }] },
        { role: 'assistant', sources: [] },
      ],
      [
        {
          subject: 'math',
          status: 'completed',
          hint_level: 2,
          attempt_count: 3,
          state: { verification: { kind: 'math_problem' } },
        },
        {
          subject: 'english',
          status: 'active',
          hint_level: 0,
          attempt_count: 1,
          state: {},
        },
      ],
    )
    expect(result).toMatchObject({
      assistantResponses: 2,
      knowledgeHitRate: 0.5,
      noSourceRate: 0.5,
      teachingSessions: 2,
      teachingCompletionRate: 0.5,
      verifiedSessions: 1,
      averageHintLevel: 1,
      averageAttempts: 2,
    })
    expect(result.bySubject.math).toEqual({ sessions: 1, completed: 1, verified: 1 })
  })
})
