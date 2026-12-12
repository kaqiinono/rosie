import type { SupabaseClient, User } from '@supabase/supabase-js'
import { runAgentOrchestrator, type OrchestratorInput } from '../agent/orchestrator'
import type { AgentResponse, ChatContext, LessonNote, SimilarProblem, TeachingSessionState } from '../types'
import { buildChatSystemPrompt, buildChatUserPrompt } from './prompts'
import { ChatModelError, streamChatTokens } from './chat-stream'
import { cachedChatAnswer, chatCacheKey, chatFailureNotice, historyForReply, type ChatUsage } from './chat-delivery'
import { loadStudentProfile } from './student-profile'
import { shouldHideFullSolution } from './teaching-session'
import { getTeachingSession } from './teaching-session-store'
import { loadConversationHistory } from './conversation-history'

export type { LessonNote, SimilarProblem }

export type ChatStreamEvent =
  | { event: 'token'; data: { text: string } }
  | { event: 'envelope'; data: AgentResponse }
  | { event: 'teaching_state'; data: TeachingSessionState }
  | { event: 'done'; data: { conversationId: string; messageId: string } }
  | { event: 'error'; data: { message: string } }

export interface RunChatInput {
  user: User
  supabase: SupabaseClient
  message: string
  conversationId?: string
  teachingSessionId?: string
  context?: ChatContext
  lessonNotes?: LessonNote[]
  similarProblem?: SimilarProblem
  resolveChineseStudy?: OrchestratorInput['resolveChineseStudy']
  reserveModelCall?: () => Promise<boolean>
}

function sseLine(event: ChatStreamEvent): string {
  return `event: ${event.event}\ndata: ${JSON.stringify(event.data)}\n\n`
}

export function canDisplayDirectly(message: string, response: AgentResponse): boolean {
  // 没有材料时直接给出检索提示，避免模型把提示本身当成知识。
  if (response.blocks.every((block) => block.type === 'text' && block.content === response.text)) {
    return true
  }
  return response.blocks.some((block) => {
    if (block.type === 'chinese_literature') return block.prepared === true
    if (block.type === 'passage_excerpt') {
      if (block.paragraphNumber) return false
      if (/讲了?什么|为什么|怎么|谁|哪[里个些]|大意|主要内容|意思|概括|总结|解释|讲解|分析|读懂|what|why|how|explain|summari[sz]e/i.test(message)) {
        return false
      }
      return /阅读|读|打开|展示|看一看|来一篇|换一篇|下一篇|选一篇|随便|都行|都可以|你选|^好[的呀]?|^可以|\bread\b/i.test(message)
    }
    return (
      block.type === 'today_tasks' ||
      block.type === 'learning_status' ||
      block.type === 'poem_recite' ||
      block.type === 'char_card' ||
      block.type === 'math_problem' ||
      block.type === 'lesson_notes' ||
      (block.type === 'math_solution' && block.title.startsWith('相似例题'))
    )
  })
}

export async function* runChatStream(input: RunChatInput): AsyncGenerator<string> {
  const sessionId = input.conversationId ?? crypto.randomUUID()

  try {
    const [history, teachingSession] = await Promise.all([
      loadConversationHistory(input.supabase, input.user.id, input.conversationId),
      input.teachingSessionId
        ? getTeachingSession(input.supabase, input.user.id, input.teachingSessionId)
        : null,
    ])
    const [envelope, saved] = await Promise.all([
      runAgentOrchestrator(input.supabase, {
        message: input.message,
        context: input.context,
        lessonNotes: input.lessonNotes,
        similarProblem: input.similarProblem,
        history,
        resolveChineseStudy: input.resolveChineseStudy,
      }),
      input.supabase.from('ai_conversations').insert({
        user_id: input.user.id,
        session_id: sessionId,
        role: 'user',
        content: input.message,
        blocks: [],
        actions: [],
        sources: [],
        subject: input.context?.subject ?? null,
      }),
    ])
    if (saved.error) throw saved.error

    const guided = teachingSession?.status === 'active' && shouldHideFullSolution(teachingSession)
    const guidedCharacter = guided && envelope.blocks.some((block) => block.type === 'char_card')
    const literature = envelope.blocks.find((block) => block.type === 'chinese_literature')
    const usage: ChatUsage = { mode: 'direct' }
    const replaceText = (text: string) => {
      envelope.text = text
      const caption = envelope.blocks.find((block) => block.type === 'text')
      if (caption) caption.content = text
      else envelope.blocks.unshift({ type: 'text', content: text })
    }
    if (guided && literature) {
      replaceText('先想一想，你还记得这句里的哪个词？')
      yield sseLine({ event: 'token', data: { text: envelope.text } })
    } else if (!guidedCharacter && canDisplayDirectly(input.message, envelope)) {
      if (literature?.prepared) usage.mode = 'prepared'
      yield sseLine({ event: 'token', data: { text: envelope.text } })
    } else {
      if (guidedCharacter) replaceText('先试着说说你认识这个字的哪一部分。')
      let streamed = ''
      try {
        const profile = literature ? null : await loadStudentProfile(input.supabase, input.user.id).catch(() => null)
        const system = buildChatSystemPrompt(Boolean(profile))
        const sourceRef = envelope.sources?.[0]?.sourceRef
        const prompt = buildChatUserPrompt(
          input.message, envelope, profile, teachingSession,
          historyForReply(history, input.message, sourceRef), input.context, input.lessonNotes,
        )
        // Only reuse successful text after resolving the source and teaching restrictions again.
        const cacheKey = !teachingSession && sourceRef ? chatCacheKey(system, prompt, sourceRef) : undefined
        const cached = cacheKey && await cachedChatAnswer(input.supabase, input.user.id, cacheKey)
        if (cached) {
          usage.mode = 'cache'
          replaceText(cached)
          yield sseLine({ event: 'token', data: { text: cached } })
        } else if (!process.env.ZHIPU_API_KEY?.trim()) {
          usage.failure = 'unconfigured'
        } else if (input.reserveModelCall && !(await input.reserveModelCall())) {
          usage.failure = 'daily_limit'
        } else {
          const stream = streamChatTokens(system, prompt, literature ? 480 : 200, (counts) => {
            usage.inputTokens = counts.inputTokens
            usage.outputTokens = counts.outputTokens
          })
          for await (const text of stream) {
            streamed += text
            yield sseLine({ event: 'token', data: { text } })
          }
          if (!streamed.trim()) throw new ChatModelError('unavailable')
          usage.mode = 'glm'
          usage.cacheKey = cacheKey
          replaceText(streamed.trim())
        }
      } catch (error) {
        usage.failure = error instanceof ChatModelError ? error.reason : 'unavailable'
      }
      if (usage.failure) {
        usage.mode = 'fallback'
        replaceText([chatFailureNotice(usage.failure), envelope.text].join('\n\n'))
        if (!streamed) yield sseLine({ event: 'token', data: { text: envelope.text } })
      }
    }

    if (teachingSession && shouldHideFullSolution(teachingSession)) {
      envelope.blocks = envelope.blocks.filter((block) =>
        block.type !== 'math_solution' && !(guidedCharacter && block.type === 'char_card') &&
        !(guided && block.type === 'chinese_literature'),
      )
    } else if (input.context?.activeContent?.hasAttempted !== true) {
      envelope.blocks = envelope.blocks.filter(
        (block) =>
          block.type !== 'math_solution' ||
          block.problemId !== input.context?.activeContent?.problemId,
      )
    }
    // 数学检索片段可能含完整解析，即使题解卡已隐藏也不回传原文。
    if (envelope.sources) {
      envelope.sources = envelope.sources.map((source) =>
        source.subject === 'math' || guidedCharacter ? { ...source, snippet: undefined } : source,
      )
    }

    const { data: inserted, error } = await input.supabase
      .from('ai_conversations')
      .insert({
        user_id: input.user.id,
        session_id: sessionId,
        role: 'assistant',
        content: envelope.text,
        blocks: envelope.blocks,
        actions: envelope.actions,
        sources: [...(envelope.sources ?? []), { chatUsage: usage }],
        subject: input.context?.subject ?? null,
      })
      .select('id')
      .single()

    if (error) throw error

    yield sseLine({ event: 'envelope', data: envelope })
    if (teachingSession) {
      yield sseLine({ event: 'teaching_state', data: teachingSession })
    }
    yield sseLine({
      event: 'done',
      data: { conversationId: sessionId, messageId: inserted.id },
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'chat_error'
    yield sseLine({ event: 'error', data: { message } })
  }
}
