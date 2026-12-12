import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Theme } from '@rosie/ui/themes'
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('@rosie/core', () => ({
  STORAGE_KEYS: {
    AI_CONVERSATION_ID: 'ai-conversation-id-v1',
    AI_TEACHING_SESSION_ID: 'ai-teaching-session-id-v1',
  },
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { access_token: 'test-access-token' } },
      })),
    },
  },
  createUserSessionStore: <T,>(_key: string, options: { empty: T }) => ({
    useSessionData: () => ({ data: options.empty, isLoading: false, error: null }),
  }),
  useAuth: () => ({ user: null, loading: false }),
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

import { AiChatPanel } from '@rosie/ai'

function sseResponse(events: Array<{ event: string; data: unknown }>): Response {
  const body = events
    .map(({ event, data }) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
    .join('')
  return new Response(body, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

describe('AiChatPanel teaching flow', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    sessionStorage.clear()
  })

  it('restores an active teaching session in the current browser tab', async () => {
    sessionStorage.setItem('ai-conversation-id-v1', '00000000-0000-4000-8000-000000000001')
    sessionStorage.setItem('ai-teaching-session-id-v1', '00000000-0000-4000-8000-000000000002')
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      Response.json({
        session: {
          id: '00000000-0000-4000-8000-000000000002',
          conversationId: '00000000-0000-4000-8000-000000000001',
          subject: 'math',
          teachingStage: 'hint',
          hintLevel: 2,
          attemptCount: 1,
          state: {},
          status: 'active',
          createdAt: '2026-08-11T00:00:00.000Z',
          updatedAt: '2026-08-11T00:01:00.000Z',
        },
      }),
    )

    render(<AiChatPanel />, { wrapper: Theme })

    expect(await screen.findByText('当前阶段：逐步提示')).toBeInTheDocument()
    expect(screen.getByText('已尝试 1 次 · 提示 2/3')).toBeInTheDocument()
    expect(fetchMock.mock.calls[0]?.[0]).toContain('/api/ai/teaching-sessions?id=')
  })

  it('shows contextual questions and sends the verified active problem context', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      sseResponse([
        {
          event: 'envelope',
          data: { text: '我们先读懂题意。', blocks: [], actions: [], sources: [] },
        },
        {
          event: 'done',
          data: { conversationId: '00000000-0000-4000-8000-000000000001' },
        },
      ]),
    )

    render(
      <AiChatPanel
        mode="overlay"
        context={{
          subject: 'math',
          lessonId: '/math/plan',
          activeContent: {
            sourceRef: 'math:problem:1-12-H1',
            problemId: '1-12-H1',
            title: '巩固1 · 两两配对',
            hasAttempted: false,
          },
        }}
      />,
    )

    expect(screen.getByText('已识别当前题目')).toBeInTheDocument()
    expect(screen.getByText('巩固1 · 两两配对')).toBeInTheDocument()
    expect(screen.queryByText('嗨，很高兴和你一起学习！')).not.toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: '给我一道相似例题，讲解完整过程' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: '我已经作答，请讲解这道题的完整题解' }),
    ).not.toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: '帮我复习这个讲次的重点内容' }))
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1))
    const request = fetchMock.mock.calls[0]?.[1]
    const body = JSON.parse(String(request?.body)) as {
      message: string
      context: { activeContent?: { problemId?: string } }
    }
    expect(body.message).toBe('帮我复习这个讲次的重点内容')
    expect(body.context.activeContent?.problemId).toBe('1-12-H1')
  })

  it('shows a subject answer without offering the disabled teaching entry', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
    fetchMock.mockResolvedValueOnce(
      sseResponse([
        { event: 'token', data: { text: '我们一步一步想。' } },
        {
          event: 'envelope',
          data: {
            text: '我们一步一步想。',
            blocks: [{ type: 'text', content: '我们一步一步想。' }],
            actions: [],
            sources: [{ sourceRef: 'math:problem:35-L1', title: '题目', subject: 'math' }],
          },
        },
        {
          event: 'done',
          data: {
            conversationId: '00000000-0000-4000-8000-000000000001',
            messageId: 'message-1',
          },
        },
      ]),
    )
    render(<AiChatPanel />, { wrapper: Theme })
    fireEvent.click(screen.getByRole('button', { name: '让我做一道凑整法的题' }))

    expect(await screen.findByText('我们一步一步想。')).toBeInTheDocument()
    await waitFor(() => expect(sessionStorage.getItem('ai-conversation-id-v1')).toBe('00000000-0000-4000-8000-000000000001'))
    expect(screen.queryByRole('button', { name: '开始引导学习' })).not.toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/ai/chat')
  })
})
