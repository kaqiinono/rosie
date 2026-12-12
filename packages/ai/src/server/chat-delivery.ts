import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChatModelError } from './chat-stream'
import type { ChatHistoryMessage } from './conversation-history'
import { contentHash } from './content-hash'

export type ChatFailure = ChatModelError['reason'] | 'daily_limit'

/** Stored alongside sources, never used as a learning source or sent as a chat block. */
export type ChatUsage = {
  mode: 'direct' | 'prepared' | 'cache' | 'glm' | 'fallback'
  failure?: ChatFailure
  cacheKey?: string
  inputTokens?: number
  outputTokens?: number
}

export function chatCacheKey(system: string, prompt: string, sourceRef?: string) {
  return contentHash(JSON.stringify(['glm-4.7-flash/v1', sourceRef, system, prompt]))
}

// Exclude consecutive copies of an identical question when the source hasn't changed.
// "再举一个例子" and similar requests intentionally retain the preceding answer.
export function historyForReply(history: ChatHistoryMessage[], message: string, sourceRef?: string) {
  if (!sourceRef || /再|换|另|上次|上面|刚才|下一|前一|接着|继续/.test(message)) return history
  let end = history.length
  while (end >= 2 && history[end - 1].role === 'assistant' && history[end - 1].sourceRef === sourceRef &&
    history[end - 2].role === 'user' && history[end - 2].content === message) end -= 2
  return history.slice(0, end)
}

export async function cachedChatAnswer(db: SupabaseClient, userId: string, cacheKey: string) {
  try {
    const { data, error } = await db.from('ai_conversations')
      .select('content')
      .eq('user_id', userId)
      .eq('role', 'assistant')
      .gte('created_at', new Date(Date.now() - 7 * 86_400_000).toISOString())
      // sources is JSONB. Passing an array directly would encode a PostgreSQL array.
      .contains('sources', JSON.stringify([{ chatUsage: { mode: 'glm', cacheKey } }]))
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (!error && typeof data?.content === 'string') return data.content.trim() || undefined
  } catch {
    // A failed lookup must not replace the textbook fallback.
  }
}

export function chatFailureNotice(reason: ChatFailure) {
  if (reason === 'daily_limit') return '今天的实时提问次数用完了，明天再问吧。'
  if (reason === 'quota' || reason === 'unconfigured') return '实时问答暂时不可用，请家长看看管理后台的「AI 用量」。'
  if (reason === 'rate_limit') return '不不有点忙，过一会儿再问吧。'
  return '这次没能连上不不，稍后再试试吧。'
}
