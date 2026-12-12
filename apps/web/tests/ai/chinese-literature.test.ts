import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { runAgentOrchestrator } from '@rosie/ai'
import { resolveChineseStudy } from '../../src/lib/ai-chinese-study'
import { literatureCatalog } from '../../src/lib/ai-chinese-literature'
import { preparedExplanation } from '../../src/lib/ai-chinese-prepared'
import { normalizeConversationHistory } from '../../../../packages/ai/src/server/conversation-history'
import { buildChatUserPrompt } from '../../../../packages/ai/src/server/prompts'
import { canDisplayDirectly } from '../../../../packages/ai/src/server/chat'

const poemRef = 'chinese:poem:g2a:deng-guan-que-lou'
const proverbRef = 'chinese:accumulation:g2a:u2-l2::proverb::0'
const poemLines = ['白日依山尽，', '黄河入海流。', '欲穷千里目，', '更上一层楼。']

type Options = Pick<Parameters<typeof runAgentOrchestrator>[1], 'history' | 'context'> & {
  holds?: Record<string, string[]>
}

function ask(message: string, { holds = {}, history, context }: Options = {}) {
  const rpc = vi.fn().mockResolvedValue({ data: holds, error: null })
  const db = { rpc } as unknown as SupabaseClient
  return runAgentOrchestrator(db, {
    message,
    history,
    context,
    resolveChineseStudy: (request) => resolveChineseStudy(db, request),
  })
}

describe('Chinese literature in chat', () => {
  it('serves every current poem and accumulation entry, including its lines, without chat generation', () => {
    const items = literatureCatalog({})
    expect(items.filter((item) => item.kind === 'poem')).toHaveLength(21)
    expect(items.filter((item) => item.kind === 'accumulation')).toHaveLength(47)
    for (const item of items) {
      const prompt = item.kind === 'poem' ? '这首诗讲了什么？' : '请讲讲这条日积月累。'
      for (const question of [prompt, '讲讲关键词', '怎么记？']) {
        expect(preparedExplanation(item, question)?.answer, item.sourceRef).toBeTruthy()
      }
      if (item.lines.length > 1) {
        expect(preparedExplanation(item, '逐句讲讲')?.answer?.split('\n'), item.sourceRef).toHaveLength(item.lines.length)
      }
      expect(preparedExplanation({ ...item, lines: ['已修订'] }, prompt)).toBeUndefined()
    }
  })

  it('reserves generation for open-ended questions and keeps the prepared fallback', async () => {
    const context = { subject: 'chinese' as const, chineseStudyRef: poemRef }
    const simple = await ask('这首诗讲了什么？', { context })
    const why = await ask('为什么要把两句放在一起读？', { context })
    expect(canDisplayDirectly('这首诗讲了什么？', simple)).toBe(true)
    expect(canDisplayDirectly('为什么要把两句放在一起读？', why)).toBe(false)
    expect(why.text).toEqual(simple.text)
  })

  it('explains a named poem in textbook order without starting recitation', async () => {
    const result = await ask('讲讲《登鹳雀楼》')
    expect(result.blocks).toContainEqual(expect.objectContaining({
      type: 'chinese_literature', kind: 'poem', sourceRef: poemRef, title: '登鹳雀楼', lines: poemLines,
    }))
    expect(result.blocks.some((block) => block.type === 'poem_recite')).toBe(false)
  })

  it('recognizes an unpunctuated proverb and restores its textbook punctuation', async () => {
    const result = await ask('十年树木百年树人是什么意思')
    expect(result.blocks).toContainEqual(expect.objectContaining({
      type: 'chinese_literature', kind: 'accumulation', sourceRef: proverbRef,
      lines: ['十年树木，', '百年树人。'],
    }))
  })

  it('treats 一下 as part of the question and locates a keyword in the current poem', async () => {
    const first = await ask('解释一下《登鹳雀楼》')
    expect(first.sources?.[0]?.sourceRef).toBe(poemRef)
    const next = await ask('“穷”是什么意思？', {
      history: [{ role: 'assistant', content: '一起读这首诗。', sourceRef: poemRef }],
    })
    expect(next.blocks).toContainEqual(expect.objectContaining({
      type: 'chinese_literature', sourceRef: poemRef, focusLine: 3,
    }))
  })

  it.each([
    { message: '第二句是什么意思？', previous: 1, expected: 2 },
    { message: '下一句呢？', previous: 2, expected: 3 },
  ])('resolves $message from the latest assistant reference', async ({ message, previous, expected }) => {
    const result = await ask(message, {
      history: [
        { role: 'assistant', content: '来看这句谚语。', sourceRef: proverbRef, focusLine: 1 },
        { role: 'user', content: '换一首古诗。' },
        { role: 'assistant', content: '一起读这首诗。', sourceRef: poemRef, focusLine: previous },
      ],
    })
    expect(result.blocks).toContainEqual(expect.objectContaining({
      type: 'chinese_literature', sourceRef: poemRef, lines: poemLines, focusLine: expected,
    }))
  })

  it.each([
    { ref: poemRef, held: ['poem:deng-guan-que-lou'] },
    { ref: proverbRef, held: ['text:u2-l2:十年树木，百年树人。'] },
    { ref: 'chinese:poem:g2a:missing', held: [] },
  ])('returns text only for a held or stale reference $ref', async ({ ref, held }) => {
    const result = await ask('第二句是什么意思？', {
      context: { subject: 'chinese', chineseStudyRef: ref },
      holds: { g2a: held },
    })
    expect(result.blocks.map((block) => block.type)).toEqual(['text'])
  })

  it('keeps the original recitation card for an explicit recitation request', async () => {
    const result = await ask('考我背诵《登鹳雀楼》')
    expect(result.blocks).toContainEqual(expect.objectContaining({
      type: 'poem_recite', sourceRef: poemRef, bookSlug: 'g2a', poemId: 'deng-guan-que-lou',
    }))
    expect(result.blocks.some((block) => block.type === 'chinese_literature')).toBe(false)
  })

  it('resolves a numbered choice among sayings from the same work', async () => {
    const first = await ask('讲讲《论语》')
    expect(canDisplayDirectly('讲讲《论语》', first)).toBe(true)
    expect(first.text).toContain('与朋友交，言而有信。')
    const selected = await ask('第二条', {
      history: [{ role: 'assistant', content: first.text }],
    })
    expect(selected.blocks).toContainEqual(expect.objectContaining({
      type: 'chinese_literature', attribution: '《论语》', lines: ['与朋友交，', '言而有信。'],
    }))
  })

  it('rechecks the same line on follow-up and keeps the original out of a guided prompt', async () => {
    const context = { subject: 'chinese' as const, chineseStudyRef: poemRef }
    const first = await ask('第二句', { context })
    const history = normalizeConversationHistory([{ role: 'assistant', content: '再读一遍。', sources: first.sources }])
    const answer = await ask('下一句呢？', { history, context })
    expect(answer.actions).toEqual([])
    expect(canDisplayDirectly('下一句呢？', answer)).toBe(true)
    const prompt = buildChatUserPrompt('下一句呢？', answer)
    expect(prompt).toContain('第3句：欲穷千里目，')
    expect(prompt).toContain('只讲第3句')
    const guided = buildChatUserPrompt('下一句呢？', answer, null, {
      id: 'session', subject: 'chinese', teachingStage: 'attempt', hintLevel: 0,
      attemptCount: 0, state: {}, status: 'active', createdAt: 'now', updatedAt: 'now',
    })
    expect(guided).not.toContain('欲穷千里目')
    expect((await ask('下一句呢？', { history, holds: { g2a: ['poem:deng-guan-que-lou'] } }))
      .blocks.map((block) => block.type)).toEqual(['text'])
  })

  it('limits unit suggestions to available textbook items', async () => {
    const result = await ask('二上第四单元的日积月累', {
      holds: { g2a: ['text:u4-garden:有山皆图画，无水不文章。'] },
    })
    expect(result.text).toContain('白马西风塞上')
    expect(result.text).not.toContain('有山皆图画')
    expect(result.text).not.toContain('登鹳雀楼')
  })

  it('asks for a valid line and keeps the original reference', async () => {
    const result = await ask('《登鹳雀楼》第五句呢？')
    expect(result.blocks.map((block) => block.type)).toEqual(['text'])
    expect(result.sources?.[0]?.sourceRef).toBe(poemRef)
  })
})
