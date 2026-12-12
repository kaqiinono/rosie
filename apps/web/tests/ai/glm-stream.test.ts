// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ChatModelError, streamChatTokens } from '../../../../packages/ai/src/server/chat-stream'

const request = vi.fn<typeof fetch>()

function responseStream(data: string): Response {
  const bytes = new TextEncoder().encode(data)
  return new Response(new ReadableStream({
    start(controller) {
      // 在中文字符、CRLF 和 JSON 内部都拆包。
      for (let i = 0; i < bytes.length; i += 2) controller.enqueue(bytes.slice(i, i + 2))
      controller.close()
    },
  }))
}

async function collect(stream = streamChatTokens('系统', '问题')) {
  const tokens: string[] = []
  for await (const token of stream) tokens.push(token)
  return tokens
}

describe('智谱 Flash 学习对话', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', request)
    vi.stubEnv('ZHIPU_API_KEY', 'fake-key')
    vi.stubEnv('AI_CHAT_MODEL', 'other-model')
    vi.stubEnv('AI_CHAT_BASE_URL', 'https://example.invalid')
    vi.stubEnv('AI_CHAT_API_KEY', 'other-key')
    vi.stubEnv('AI_EMBED_API_KEY', 'fallback-key')
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
    vi.unstubAllGlobals()
    request.mockReset()
  })

  it('does not fall back to other credentials when the key is missing', async () => {
    vi.stubEnv('ZHIPU_API_KEY', '   ')
    await expect(collect()).rejects.toMatchObject({ reason: 'unconfigured' })
    expect(request).not.toHaveBeenCalled()
  })

  it('pins the endpoint and model, emits only content, and reports cumulative usage once', async () => {
    const usage = vi.fn()
    request.mockResolvedValueOnce(responseStream([
      ': keep-alive',
      'data: {"choices":[{"delta":{"reasoning_content":"隐藏"}}]}',
      'data: {"choices":[{"delta":{"content":"白日"}}],"usage":{"prompt_tokens":10,"completion_tokens":2}}',
      'data: {"choices":[{"delta":{"content":"依山尽"},"finish_reason":"stop"}]}',
      'data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":5}}',
      'data: [DONE]',
    ].join('\r\n\r\n')))
    expect(await collect(streamChatTokens('系统', '问题', 480, usage))).toEqual(['白日', '依山尽'])
    expect(usage).toHaveBeenCalledTimes(1)
    expect(usage).toHaveBeenCalledWith({ inputTokens: 10, outputTokens: 5 })
    expect(request).toHaveBeenCalledTimes(1)
    const [url, init] = request.mock.calls[0]
    expect(url).toBe('https://open.bigmodel.cn/api/paas/v4/chat/completions')
    expect(init?.headers).toMatchObject({ Authorization: 'Bearer fake-key' })
    expect(init?.redirect).toBe('error')
    expect(JSON.parse(String(init?.body))).toMatchObject({
      model: 'glm-4.7-flash',
      stream: true,
      max_tokens: 480,
      thinking: { type: 'disabled' },
      messages: [{ role: 'system', content: '系统' }, { role: 'user', content: '问题' }],
    })
  })

  it.each([
    [429, '1113', 'quota'],
    [429, 1302, 'rate_limit'],
    [429, 1310, 'quota'],
    [504, 1200, 'timeout'],
    [500, 1230, 'unavailable'],
  ] as const)('sanitizes HTTP %i business error %s', async (status, code, reason) => {
    request.mockResolvedValueOnce(Response.json({ error: { code, message: 'private' } }, { status }))
    await expect(collect()).rejects.toMatchObject({ reason, message: `chat_model_${reason}` })
    expect(request).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['data: [DONE]', 'unavailable'],
    ['data: {"choices":[{"delta":{"content":" "}}]}\n\ndata: [DONE]', 'unavailable'],
    ['data: {"error":{"code":"1113"}}', 'quota'],
    ['event: error\ndata: {"code":1302}', 'rate_limit'],
    ['data: {"choices":[{"finish_reason":"network_error"}]}', 'unavailable'],
    ['data: {"choices":[{"delta":{"content":"未讲完"},"finish_reason":"length"}]}', 'unavailable'],
    ['data: {broken', 'unavailable'],
    ['data: {"choices":[{"delta":{"content":"半句话"}}]}', 'unavailable'],
  ])('rejects an empty, failed or incomplete stream (%s)', async (data, reason) => {
    request.mockResolvedValueOnce(responseStream(data))
    await expect(collect()).rejects.toMatchObject({ reason })
  })

  it('does not expose network error details', async () => {
    request.mockRejectedValueOnce(new Error('private'))
    await expect(collect()).rejects.toEqual(new ChatModelError('unavailable'))
  })

  it('aborts a stalled request without retrying', async () => {
    vi.useFakeTimers()
    request.mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))
    }))
    const failed = expect(collect()).rejects.toMatchObject({ reason: 'timeout' })
    await vi.advanceTimersByTimeAsync(25_000)
    await failed
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('keeps the deadline active while waiting for the next token', async () => {
    vi.useFakeTimers()
    const cancel = vi.fn()
    request.mockResolvedValueOnce(new Response(new ReadableStream({ cancel })))
    const failed = expect(collect()).rejects.toMatchObject({ reason: 'timeout' })
    await vi.advanceTimersByTimeAsync(25_000)
    await failed
    expect(cancel).toHaveBeenCalledTimes(1)
  })
})
