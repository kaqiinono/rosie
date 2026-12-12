// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { runChatStream } from '../../../../packages/ai/src/server/chat'
import { resolveChineseStudy } from '../../src/lib/ai-chinese-study'

function fixture(cached?: string, allowed = true) {
  const reserveModelCall = vi.fn().mockResolvedValue(allowed)
  const request = vi.fn<typeof fetch>()
  vi.stubGlobal('fetch', request)
  vi.stubEnv('ZHIPU_API_KEY', 'fake')
  const db = {
    rpc: vi.fn().mockResolvedValue({ data: {}, error: null }),
    from: vi.fn().mockReturnThis(), insert: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(), gte: vi.fn().mockReturnThis(), contains: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(), limit: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockResolvedValue({ data: cached ? { content: cached } : null }),
    single: vi.fn().mockResolvedValue({ data: { id: 'reply' } }),
  }
  const supabase = db as unknown as SupabaseClient
  async function ask(message: string) {
    const events = runChatStream({
      user: { id: 'learner' } as User, supabase, message, reserveModelCall,
      context: { subject: 'chinese', chineseStudyRef: 'chinese:poem:g2a:deng-guan-que-lou' },
      resolveChineseStudy: (query) => resolveChineseStudy(supabase, query),
    })
    let result = ''
    for await (const event of events) result += event
    expect(result).toContain('event: done')
    return db.insert.mock.calls.at(-1)?.[0]
  }
  return { ask, db, reserveModelCall, request }
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('chat delivery', () => {
  const followUp = '为什么诗人想看得更远？'

  it('opens a prepared explanation without a key, cache query or quota reservation', async () => {
    const { ask, db, reserveModelCall, request } = fixture()
    vi.stubEnv('ZHIPU_API_KEY', '')
    const row = await ask('这首诗讲了什么？')
    expect(row.sources.at(-1).chatUsage.mode).toBe('prepared')
    expect(db.contains).not.toHaveBeenCalled()
    expect(reserveModelCall).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()
  })

  it('scopes reuse to the signed-in learner and checks availability before reuse', async () => {
    const { ask, db, reserveModelCall, request } = fixture('此前的解释')
    const row = await ask(followUp)
    expect(row.content).toBe('此前的解释')
    expect(db.rpc).toHaveBeenCalledWith('chinese_review_holds')
    expect(db.eq).toHaveBeenCalledWith('user_id', 'learner')
    expect(db.eq).toHaveBeenCalledWith('role', 'assistant')
    expect(JSON.parse(db.contains.mock.calls[0][1])[0].chatUsage.mode).toBe('glm')
    expect(reserveModelCall).not.toHaveBeenCalled()
    expect(request).not.toHaveBeenCalled()
  })

  it('keeps the textbook explanation available when the daily limit is reached', async () => {
    const { ask, request } = fixture(undefined, false)
    const row = await ask(followUp)
    expect(row.sources.at(-1).chatUsage.failure).toBe('daily_limit')
    expect(row.blocks.some((block: { type: string }) => block.type === 'chinese_literature')).toBe(true)
    expect(request).not.toHaveBeenCalled()
  })

  it('does not retry a quota error or cache it as a successful answer', async () => {
    const { ask, request } = fixture()
    request.mockResolvedValueOnce(Response.json({ error: { code: '1113' } }, { status: 429 }))
    const row = await ask(followUp)
    expect(request).toHaveBeenCalledTimes(1)
    expect(row.sources.at(-1).chatUsage).toEqual({ mode: 'fallback', failure: 'quota' })
    expect(row.content).toContain('家长')
  })
})
