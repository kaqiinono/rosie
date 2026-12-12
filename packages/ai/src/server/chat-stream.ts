const CHAT_URL = 'https://open.bigmodel.cn/api/paas/v4/chat/completions'
const CHAT_TIMEOUT_MS = 25_000

type ChatUsage = { inputTokens: number; outputTokens: number }
type FailureReason = 'unconfigured' | 'quota' | 'rate_limit' | 'timeout' | 'unavailable'

export class ChatModelError extends Error {
  constructor(readonly reason: FailureReason) {
    super(`chat_model_${reason}`)
    this.name = 'ChatModelError'
  }
}

type ChatChunk = {
  code?: string | number
  error?: { code?: string | number }
  choices?: { delta?: { content?: string }; finish_reason?: string | null }[]
  usage?: { prompt_tokens: number; completion_tokens: number }
}

function modelError(status: number, body?: ChatChunk | null): ChatModelError {
  // 智谱的额度不足和请求过快都可能返回 429，优先看业务码。
  const code = Number(body?.error?.code ?? body?.code)
  if (status === 402 || [402, 1113, 1308, 1310, 1316, 1317, 1318, 1319, 1320, 1321].includes(code)) {
    return new ChatModelError('quota')
  }
  if (status === 429 || [429, 1302, 1305, 1313].includes(code)) return new ChatModelError('rate_limit')
  if (status === 408 || status === 504) return new ChatModelError('timeout')
  return new ChatModelError('unavailable')
}

/** 学习对话只使用智谱 Flash，失败时交给上层展示教材内容。 */
export async function* streamChatTokens(
  system: string,
  user: string,
  maxTokens = 200,
  onUsage?: (usage: ChatUsage) => void,
): AsyncGenerator<string, string, undefined> {
  const apiKey = process.env.ZHIPU_API_KEY?.trim()
  if (!apiKey) throw new ChatModelError('unconfigured')

  const controller = new AbortController()
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  const timer = setTimeout(() => {
    controller.abort()
    void reader?.cancel().catch(() => {})
  }, CHAT_TIMEOUT_MS)
  let usage: ChatUsage | undefined
  try {
    const res = await fetch(CHAT_URL, {
      method: 'POST',
      signal: controller.signal,
      redirect: 'error',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      },
      body: JSON.stringify({
        model: 'glm-4.7-flash',
        max_tokens: maxTokens,
        stream: true,
        thinking: { type: 'disabled' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    })
    if (!res.ok || !res.body || res.headers.get('content-type')?.includes('application/json')) {
      throw modelError(res.status, await res.json().catch(() => null))
    }

    reader = res.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let full = ''
    let finished = false
    let errorEvent = false
    stream: while (true) {
      const { done, value } = await reader.read()
      if (controller.signal.aborted) throw new ChatModelError('timeout')
      buffer += decoder.decode(value, { stream: !done })
      const lines = buffer.split('\n')
      buffer = done ? '' : lines.pop()!
      for (const raw of lines) {
        const line = raw.trim()
        if (line.startsWith('event:')) errorEvent = line.slice(6).trim() === 'error'
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (!payload) continue
        if (payload === '[DONE]') {
          finished = true
          break stream
        }
        const chunk: ChatChunk = JSON.parse(payload)
        if (errorEvent || chunk.error || chunk.code) throw modelError(res.status, chunk)
        // usage 是累计值，也可能单独出现在没有 delta 的最后一块。
        if (chunk.usage) {
          const { prompt_tokens: inputTokens, completion_tokens: outputTokens } = chunk.usage
          if (
            Number.isSafeInteger(inputTokens) && inputTokens >= 0 &&
            Number.isSafeInteger(outputTokens) && outputTokens >= 0
          ) {
            usage = { inputTokens, outputTokens }
          }
        }
        const choice = chunk.choices?.[0]
        if (choice?.finish_reason) {
          // 截断的半句不能当作完整讲解保存到回答缓存。
          if (choice.finish_reason !== 'stop') {
            throw new ChatModelError('unavailable')
          }
          finished = true
        }
        const token = choice?.delta?.content
        if (typeof token === 'string' && token) {
          full += token
          yield token
        }
      }
      if (done) break
    }
    if (!finished || errorEvent || !full.trim()) throw new ChatModelError('unavailable')
    return full.trim()
  } catch (error) {
    if (controller.signal.aborted) throw new ChatModelError('timeout')
    if (error instanceof ChatModelError) throw error
    throw new ChatModelError('unavailable')
  } finally {
    clearTimeout(timer)
    void reader?.cancel().catch(() => {})
    reader?.releaseLock()
    if (usage) onUsage?.(usage)
  }
}
