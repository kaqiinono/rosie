'use client'

import Image from 'next/image'
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { STORAGE_KEYS, supabase } from '@rosie/core'
import { ArrowIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, TextArea } from '@rosie/ui/themes'
import type {
  AgentBlock,
  AgentAction,
  AgentResponse,
  TeachingSessionState,
  ChatContext,
} from '../types'
import type { TeachingSessionAction } from '../server/teaching-session-store'
import AiMessageRenderer from './agent/AiMessageRenderer'
import RosieAssistantAvatar from './RosieAssistantAvatar'
import AiVoiceInput from './AiVoiceInput'
import AiQuestionShortcuts from './AiQuestionShortcuts'
import '../ai-chat.css'

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  blocks: AgentBlock[]
  actions: AgentAction[]
  streaming?: boolean
}

const EXAMPLE_PROMPTS = [
  {
    subject: '英语',
    prompt: 'apple 是什么意思？',
    color: 'green',
    tone: 'mint',
    image: '/english-adventure/words.webp',
  },
  {
    subject: '语文',
    prompt: '小蝌蚪找妈妈讲什么？',
    color: 'orange',
    tone: 'peach',
    image: '/home-stickers/calligraphy.webp',
  },
  {
    subject: '数学',
    prompt: '让我做一道凑整法的题',
    color: 'indigo',
    tone: 'violet',
    image: '/home-stickers/math.webp',
  },
] as const

function ChatWelcome({
  compact,
  disabled,
  onAsk,
}: {
  compact: boolean
  disabled: boolean
  onAsk: (prompt: string) => void
}) {
  return (
    <div className="my-auto flex w-full flex-col items-center py-2 text-center">
      <RosieAssistantAvatar className={compact ? 'h-20 w-32' : 'h-28 w-44 sm:h-40 sm:w-60'} />
      <h2 className={`mt-3 font-black text-slate-900 ${compact ? 'text-xl' : 'text-2xl sm:text-4xl'}`}>
        今天想问我什么？
      </h2>
      <p className="mt-2 text-sm font-medium text-slate-600 sm:text-base">
        点一张卡片，或点麦克风说出你的问题。
      </p>
      <div className={`mt-6 grid w-full gap-3 ${compact ? '' : 'sm:mt-9 sm:grid-cols-3 sm:gap-4'}`}>
        {EXAMPLE_PROMPTS.map(({ subject, prompt, color, tone, image }) => (
          <StickerCard key={subject} asChild interactive={!disabled} tone={tone} size="sm">
            <button // native-ok: 学科插画和多行问题组成整张卡片
              type="button"
              aria-label={prompt}
              disabled={disabled}
              onClick={() => onAsk(prompt)}
              className={`relative flex w-full items-center gap-3 text-left disabled:opacity-60 ${compact ? '' : 'sm:flex-col sm:items-start sm:gap-4 sm:p-5'}`}
            >
              <Image
                src={image}
                width={64}
                height={64}
                unoptimized
                alt=""
                className={`size-12 shrink-0 object-contain ${compact ? '' : 'sm:size-16'}`}
              />
              <span className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
                <Badge color={color} radius="full" size="2">{subject}</Badge>
                <span className="text-base leading-snug font-bold text-slate-900">{prompt}</span>
              </span>
              <span aria-hidden className={`text-slate-600 ${compact ? '' : 'sm:absolute sm:top-6 sm:right-5'}`}>
                <ArrowIcon size={20} />
              </span>
            </button>
          </StickerCard>
        ))}
      </div>
    </div>
  )
}

const MATH_PROBLEM_PROMPTS = [
  '帮我复习这个讲次的重点内容',
  '给我一道相似例题，讲解完整过程',
] as const

const COMPLETED_MATH_PROMPT = '我已经作答，请讲解这道题的完整题解'

const STAGE_LABELS: Record<TeachingSessionState['teachingStage'], string> = {
  understand: '理解题意',
  attempt: '自己尝试',
  hint: '逐步提示',
  check: '检查答案',
  transfer: '举一反三',
  summary: '总结完成',
}

async function getAccessToken(): Promise<string> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('请先登录')
  return token
}

type AiChatPanelProps = {
  mode?: 'page' | 'overlay'
  context?: ChatContext
  initialQuestion?: string
  renderMathProblem?: (problemId: string, renderRemainingActions?: () => ReactNode) => ReactNode
  renderWordCard?: (block: Extract<AgentBlock, { type: 'word_card' }>) => ReactNode
  renderCharCard?: (block: Extract<AgentBlock, { type: 'char_card' }>) => ReactNode
  renderPoemRecite?: (block: Extract<AgentBlock, { type: 'poem_recite' }>) => ReactNode
  renderPassage?: (block: Extract<AgentBlock, { type: 'passage_excerpt' }>) => ReactNode
  renderLearningStatus?: (block: Extract<AgentBlock, { type: 'learning_status' }>) => ReactNode
  renderTodayTasks?: (block: Extract<AgentBlock, { type: 'today_tasks' }>) => ReactNode
}

export default function AiChatPanel({
  mode = 'page',
  context,
  initialQuestion,
  renderMathProblem,
  renderWordCard,
  renderCharCard,
  renderPoemRecite,
  renderPassage,
  renderLearningStatus,
  renderTodayTasks,
}: AiChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState('')
  const [conversationId, setConversationId] = useState<string | undefined>()
  const [loading, setLoading] = useState(false)
  const [actionLoading, setActionLoading] = useState(false)
  const [voiceBusy, setVoiceBusy] = useState(false)
  const busy = loading || actionLoading || voiceBusy
  const scroller = useRef<HTMLDivElement>(null)
  const following = useRef(true)
  const [error, setError] = useState<string | null>(null)
  const [teachingSession, setTeachingSession] = useState<TeachingSessionState | null>(null)
  const studyRef = context?.chineseStudyRef
  const started = useRef(false)

  useLayoutEffect(() => {
    const list = scroller.current
    const latest = list?.lastElementChild
    if (!following.current || !list || !latest || !messages.length) return
    // 长课文和练习卡从开头读起。孩子往上翻时不抢回滚动位置。
    const top = latest.getBoundingClientRect().top - list.getBoundingClientRect().top
    list.scrollTop += Math.max(0, top - 12)
  }, [messages])

  useEffect(() => {
    if (studyRef) return
    const storedConversationId = sessionStorage.getItem(STORAGE_KEYS.AI_CONVERSATION_ID)
    const storedTeachingSessionId = sessionStorage.getItem(STORAGE_KEYS.AI_TEACHING_SESSION_ID)
    if (storedConversationId) setConversationId(storedConversationId)
    if (!storedTeachingSessionId) return

    let cancelled = false
    setActionLoading(true)
    void (async () => {
      try {
        const token = await getAccessToken()
        const res = await fetch(
          `/api/ai/teaching-sessions?id=${encodeURIComponent(storedTeachingSessionId)}`,
          { headers: { Authorization: `Bearer ${token}` } },
        )
        const payload = (await res.json()) as { session?: TeachingSessionState }
        if (!res.ok || !payload.session) throw new Error('restore_failed')
        if (!cancelled) setTeachingSession(payload.session)
      } catch {
        if (!cancelled) sessionStorage.removeItem(STORAGE_KEYS.AI_TEACHING_SESSION_ID)
      } finally {
        if (!cancelled) setActionLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [studyRef])

  useEffect(() => {
    if (!studyRef && conversationId) {
      sessionStorage.setItem(STORAGE_KEYS.AI_CONVERSATION_ID, conversationId)
    }
  }, [conversationId, studyRef])

  useEffect(() => {
    if (studyRef || !teachingSession) return
    if (teachingSession.status === 'active') {
      sessionStorage.setItem(STORAGE_KEYS.AI_TEACHING_SESSION_ID, teachingSession.id)
    } else {
      sessionStorage.removeItem(STORAGE_KEYS.AI_TEACHING_SESSION_ID)
    }
  }, [teachingSession, studyRef])

  const sendMessage = useCallback(
    async (
      raw: string,
      teachingSessionId = teachingSession?.status === 'active' ? teachingSession.id : undefined,
    ) => {
      const message = raw.trim()
      if (!message || loading) return
      if (message.length > 2000) {
        setError('问题有点长，分成两次发给我吧。')
        setInput(message)
        return
      }

      setError(null)
      setLoading(true)
      setInput('')
      following.current = true

      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'user',
        text: message,
        blocks: [],
        actions: [],
      }
      const assistantId = crypto.randomUUID()
      setMessages((prev) => [
        ...prev,
        userMsg,
        { id: assistantId, role: 'assistant', text: '', blocks: [], actions: [], streaming: true },
      ])

      try {
        const token = await getAccessToken()

        const res = await fetch('/api/ai/chat', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ message, conversationId, teachingSessionId, context }),
        })

        if (!res.ok || !res.body) {
          const payload = (await res.json().catch(() => ({}))) as { message?: string }
          throw new Error(payload.message ?? 'AI 助手暂时不可用')
        }

        const reader = res.body.getReader()
        const decoder = new TextDecoder()
        let buffer = ''
        let assistantText = ''
        let envelope: AgentResponse | null = null

        while (true) {
          const { done, value } = await reader.read()
          if (done) break
          buffer += decoder.decode(value, { stream: true })

          const parts = buffer.split('\n\n')
          buffer = parts.pop() ?? ''

          for (const part of parts) {
            const lines = part.split('\n')
            const eventLine = lines.find((l) => l.startsWith('event:'))
            const dataLine = lines.find((l) => l.startsWith('data:'))
            if (!eventLine || !dataLine) continue

            const event = eventLine.replace('event:', '').trim()
            const data = JSON.parse(dataLine.replace('data:', '').trim()) as Record<string, unknown>

            if (event === 'token' && typeof data.text === 'string') {
              assistantText += data.text
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, text: assistantText, streaming: true } : m,
                ),
              )
            }

            if (event === 'envelope') {
              envelope = data as unknown as AgentResponse
            }

            if (event === 'teaching_state') {
              setTeachingSession(data as unknown as TeachingSessionState)
            }

            if (event === 'done' && typeof data.conversationId === 'string') {
              setConversationId(data.conversationId)
            }

            if (event === 'error') {
              throw new Error(typeof data.message === 'string' ? data.message : 'chat_error')
            }
          }
        }

        if (!envelope && !assistantText.trim()) throw new Error('empty_response')
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  text: envelope?.text ?? assistantText,
                  blocks: envelope?.blocks ?? [],
                  actions: envelope?.actions ?? [],
                  streaming: false,
                }
              : m,
          ),
        )
      } catch (err) {
        setError(
          err instanceof Error && err.message === '请先登录' ? err.message : '这次没能回答，请再发一次。',
        )
        setInput(message)
        setMessages((prev) => prev.filter((m) => m.id !== assistantId && m.id !== userMsg.id))
      } finally {
        setLoading(false)
      }
    },
    [context, conversationId, loading, teachingSession?.id, teachingSession?.status],
  )

  useEffect(() => {
    if (!studyRef || !initialQuestion || started.current) return
    started.current = true
    void sendMessage(initialQuestion)
  }, [studyRef, initialQuestion, sendMessage])

  const advanceTeaching = async (
    action: TeachingSessionAction,
  ): Promise<TeachingSessionState | null> => {
    if (!teachingSession || actionLoading) return null
    setError(null)
    setActionLoading(true)
    try {
      const token = await getAccessToken()
      const res = await fetch('/api/ai/teaching-sessions', {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: teachingSession.id, action }),
      })
      const payload = (await res.json()) as { session?: TeachingSessionState; error?: string }
      if (!res.ok || !payload.session) throw new Error(payload.error ?? '教学状态更新失败')
      setTeachingSession(payload.session)
      return payload.session
    } catch (err) {
      setError(err instanceof Error ? err.message : '教学状态更新失败')
      return null
    } finally {
      setActionLoading(false)
    }
  }

  const verifyTeaching = async () => {
    if (!teachingSession || actionLoading) return
    setError(null)
    setActionLoading(true)
    try {
      const token = await getAccessToken()
      const res = await fetch('/api/ai/teaching-sessions/verify', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId: teachingSession.id }),
      })
      const payload = (await res.json()) as {
        verified?: boolean
        reason?: string
        session?: TeachingSessionState
        error?: string
      }
      if (!res.ok) throw new Error(payload.error ?? '验证学习结果失败')
      if (!payload.verified || !payload.session) {
        const messages: Record<string, string> = {
          no_content_ref: '本次会话没有关联具体学习内容，请先从单词、题目或课文开始。',
          unsupported_content: '这类内容暂时不能自动验证，请在对应学科练习中完成。',
          no_new_evidence: '还没有检测到本次教学之后的新练习通过记录。',
        }
        throw new Error(messages[payload.reason ?? ''] ?? '暂未验证通过')
      }
      setTeachingSession(payload.session)
    } catch (err) {
      setError(err instanceof Error ? err.message : '验证学习结果失败')
    } finally {
      setActionLoading(false)
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col px-2 sm:px-3">
      <div
        ref={scroller}
        role="region"
        aria-label="对话记录"
        onScroll={(event) => {
          const list = event.currentTarget
          following.current = list.scrollHeight - list.scrollTop - list.clientHeight < 48
        }}
        className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-1 py-4 sm:px-3 sm:py-6 [&>*]:shrink-0"
      >
        {context?.subject === 'math' && (context.activeContent?.problemId || context.lessonPage) ? (
          <StickerCard
            as="section"
            aria-labelledby="ai-math-context-title"
            tone="info"
            size="sm"
            elevation="sm"
            radius="md"
          >
            <p
              id={context.activeContent?.title ? undefined : 'ai-math-context-title'}
              className="text-xs font-bold text-sky-800"
            >
              {context.activeContent?.problemId ? '已识别当前题目' : '已识别当前讲次'}
            </p>
            {context.activeContent?.title ? (
              <h3 id="ai-math-context-title" className="mt-1 text-sm leading-5 font-black text-slate-800">
                {context.activeContent.title}
              </h3>
            ) : null}
            <p className="mt-1 text-xs leading-5 text-slate-600">
              {context.activeContent?.problemId
                ? '不用重复输入题目，选择一个问题就可以开始。'
                : '选择一个问题，让 AI 帮你复习这个讲次。'}
            </p>
            <div className={`mt-3 grid gap-2 ${mode === 'overlay' ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
              {MATH_PROBLEM_PROMPTS.map((prompt) => (
                <Button
                  key={prompt}
                  type="button"
                  disabled={busy}
                  onClick={() => void sendMessage(prompt)}
                  variant="outline"
                  color="indigo"
                  size="3"
                >
                  {prompt}
                </Button>
              ))}
              {context.activeContent?.problemId && context.activeContent.hasAttempted ? (
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void sendMessage(COMPLETED_MATH_PROMPT)}
                  variant="soft"
                  color="jade"
                  size="3"
                  className={mode === 'page' ? 'sm:col-span-2' : undefined}
                >
                  {COMPLETED_MATH_PROMPT}
                </Button>
              ) : null}
            </div>
          </StickerCard>
        ) : null}

        {messages.length === 0 && !studyRef && !context?.activeContent?.problemId && !context?.lessonPage ? (
          <ChatWelcome compact={mode === 'overlay'} disabled={busy || !!input.trim()} onAsk={sendMessage} />
        ) : null}

        {messages.map((msg) => (
          <AiMessageRenderer
            key={msg.id}
            role={msg.role}
            text={msg.text}
            blocks={msg.blocks}
            actions={msg.actions}
            streaming={msg.streaming}
            renderMathProblem={renderMathProblem}
            renderWordCard={renderWordCard}
            renderCharCard={renderCharCard}
            renderPoemRecite={renderPoemRecite}
            renderPassage={renderPassage}
            renderLearningStatus={renderLearningStatus}
            renderTodayTasks={renderTodayTasks}
          />
        ))}
      </div>

      {error ? (
        <StickerCard role="alert" tone="danger" size="sm" elevation="flat" radius="md" className="mx-1 mt-2">
          <p className="text-sm font-medium text-red-800">{error}</p>
        </StickerCard>
      ) : null}

      {teachingSession ? (
        <StickerCard tone="info" size="sm" elevation="flat" radius="md" className="mx-1 mt-2 max-h-[28dvh] shrink-0 overflow-y-auto sm:mx-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-sky-900">
              当前阶段：{STAGE_LABELS[teachingSession.teachingStage]}
            </p>
            <p className="text-xs text-sky-700">
              已尝试 {teachingSession.attemptCount} 次 · 提示 {teachingSession.hintLevel}/3
            </p>
          </div>
          {teachingSession.status === 'active' ? (
            <div className="mt-2 flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const session = await advanceTeaching({ type: 'request_hint' })
                  if (session) await sendMessage('请给我一个提示', session.id)
                }}
                variant="outline"
                color="sky"
                size="1"
              >
                给我提示
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const session = await advanceTeaching({ type: 'mark_correct' })
                  if (session) await sendMessage('我会了，请给我一道类似的小题', session.id)
                }}
                variant="outline"
                color="sky"
                size="1"
              >
                我会了，举一反三
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => void verifyTeaching()}
                variant="solid"
                color="jade"
                size="1"
              >
                验证练习结果
              </Button>
              <Button
                type="button"
                disabled={busy}
                onClick={() => void advanceTeaching({ type: 'abandon' })}
                variant="outline"
                color="gray"
                size="1"
              >
                暂停本次学习
              </Button>
            </div>
          ) : (
            <p className="mt-2 text-xs text-sky-700">
              {teachingSession.status === 'completed'
                ? (teachingSession.state.completion as { kind?: unknown } | undefined)?.kind ===
                  'verified'
                  ? '练习记录已验证，本次学习完成。'
                  : '教学流程已结束，学习结果尚未验证。'
                : '本次学习已暂停。'}
            </p>
          )}
        </StickerCard>
      ) : null}

      <div className="shrink-0 px-1 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-3">
        {(mode === 'page' || studyRef) && teachingSession?.status !== 'active' && !input.trim() ? (
          <AiQuestionShortcuts
            blocks={messages.at(-1)?.blocks ?? []}
            scoped={!!studyRef}
            disabled={busy}
            onAsk={sendMessage}
          />
        ) : null}
        <StickerCard size="sm" elevation="md">
          <form
            className="flex items-center gap-2 sm:gap-3"
            onSubmit={(event) => {
              event.preventDefault()
              if (!busy) void sendMessage(input)
            }}
          >
            <AiVoiceInput
              compact
              disabled={loading || actionLoading}
              onBusyChange={setVoiceBusy}
              onTranscribed={(text) => {
                if (input.trim()) setInput(`${input} ${text}`)
                else void sendMessage(text)
              }}
            />
            <TextArea
              aria-label="提问或作答"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }}
              placeholder="写下问题…"
              enterKeyHint="send"
              maxLength={2000}
              disabled={busy}
              rows={1}
              size="3"
              className="ai-chat-input min-w-0 flex-1"
            />
            <Button type="submit" disabled={busy || !input.trim()} color="ruby" size="4">
              发送
            </Button>
          </form>
          {teachingSession?.status === 'active' ? (
            <div className="mt-3 flex justify-end">
              <Button
                type="button"
                disabled={busy || !input.trim()}
                onClick={async () => {
                  const answer = input.trim()
                  if (!answer) return
                  const session = await advanceTeaching({ type: 'record_attempt', answer })
                  if (session) await sendMessage(answer, session.id)
                }}
                color="jade"
                size="3"
              >
                提交作答
              </Button>
            </div>
          ) : null}
        </StickerCard>
      </div>
    </div>
  )
}
