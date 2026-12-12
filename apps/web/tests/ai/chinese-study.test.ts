import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { runAgentOrchestrator } from '@rosie/ai'
import { resolveChineseStudy } from '../../src/lib/ai-chinese-study'

describe('Chinese study in chat', () => {
  it('uses the previous passage and only supplies the requested paragraph', async () => {
    const db = {} as SupabaseClient
    const ask = (request: Parameters<typeof resolveChineseStudy>[1]) => resolveChineseStudy(db, request)
    const first = await runAgentOrchestrator(db, {
      message: '小蝌蚪找妈妈讲什么？',
      resolveChineseStudy: ask,
    })
    const passage = first.blocks.find((block) => block.type === 'passage_excerpt')
    expect(passage?.bookSlug).toBe('g2a')
    const answer = await runAgentOrchestrator(db, {
      message: '第二自然段呢？',
      history: [{ role: 'assistant', content: first.text, sourceRef: first.sources?.[0].sourceRef }],
      resolveChineseStudy: ask,
    })
    expect(answer.blocks).toContainEqual(expect.objectContaining({
      type: 'passage_excerpt',
      paragraphNumber: 2,
      paragraphs: [passage?.paragraphs[1]],
    }))
  })

  it('asks for a title or valid paragraph instead of guessing', async () => {
    const db = {} as SupabaseClient
    for (const message of ['第二段讲什么？', '《小蝌蚪找妈妈》第99段呢？']) {
      const result = await resolveChineseStudy(db, { intent: 'passage_lookup', message, chars: [] })
      expect(result?.blocks.map((b) => b.type)).toEqual(['text'])
      expect(result?.text).toContain('？')
    }
  })

  it('does not start recitation for a held poem', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: { g1b: ['poem:jing-ye-si'] }, error: null })
    const db = { rpc } as unknown as SupabaseClient
    const result = await resolveChineseStudy(db, {
      intent: 'poem_recite', message: '考我背诵《静夜思》', chars: [],
    })
    expect(rpc).toHaveBeenCalledWith('chinese_review_holds')
    expect(result?.blocks.map((b) => b.type)).toEqual(['text'])
  })
})
