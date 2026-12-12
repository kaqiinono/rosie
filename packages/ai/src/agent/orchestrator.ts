import type { SupabaseClient } from '@supabase/supabase-js'
import { classifyIntent } from './classify-intent'
import { fallbackAgentResponse, parseAgentResponse } from './agent-response.schema'
import type { AgentResponse, ChatContext, KnowledgeSearchHit, LinkManifestEntry } from '../types'
import { searchKnowledge } from '../server/search'
import { lookupWord } from '../server/tools/lookup-word'
import { lookupChar } from '../server/tools/lookup-char'
import {
  buildMathProblemBlockFromHit,
  buildMathSolutionFromHit,
  buildPassageBlockFromHit,
  buildPoemReciteBlockFromHit,
  lookupCatalogPassage,
} from '../server/tools/lookup-passage'
import {
  getLinkManifest,
  resolveActionsForHits,
  resolveActionsForSourceRefs,
  resolveProblemAction,
} from '../server/tools/resolve-links'
import type { LessonNote, SimilarProblem } from '../types'
import type { ChatHistoryMessage } from '../server/conversation-history'

export type ChineseStudyRequest = {
  intent: 'char_lookup' | 'passage_lookup' | 'poem_recite' | 'literature_explain'
  message: string
  chars: string[]
  phrase?: string
  sourceRef?: string
  previousLine?: number
  scoped?: boolean
  probe?: boolean
}

export interface OrchestratorInput {
  message: string
  context?: ChatContext
  lessonNotes?: LessonNote[]
  similarProblem?: SimilarProblem
  history?: ChatHistoryMessage[]
  resolveChineseStudy?: (request: ChineseStudyRequest) => Promise<AgentResponse | null>
}

const CONTEXTUAL_FOLLOW_UP_RE =
  /^(?:随便|都行|都可以|你选|你选吧|选一篇|来一篇|换一篇|再来一篇|下一篇|可以|好的|好呀)[。！!？?~～]*$/
const WORD_FOLLOW_UP_RE =
  /^(?:请|帮我|再)?(?:用它|用这个词|这个词|它)?(?:造(?:一个|个)?短?句子?|怎么读|怎么拼|怎么用|举个例子)[？?。！!]*$/
const PASSAGE_FOLLOW_UP_RE =
  /^(?:为什么|然后呢|后来呢|接着呢|这[篇段句话]|文中|它们|他们|最后一段|再讲讲|我没听懂|换个说法)|第[零一二两三四五六七八九十百\d]+(?:自然)?段/
const LITERATURE_FOLLOW_UP_RE =
  /第[零一二两三四五六七八九十百\d]+句|[上下前后末首]一?句|最后一句|这[首句条段里]|诗[中里人]|[哪每逐]句|感情|心情|画面|重点词|关键[字词]|前半|后半|整首|全文|举.*例|没听懂|再简单|换个说法|怎么用|怎么记|怎么背|^为什么|^再讲|^谁写|^作者|^.{0,9}(?:什么意思|的意思|怎么理解|指什么|怎么解释|是什么含义)/
const GENERIC_ENGLISH_PASSAGE_RE =
  /(?:一篇|随便|都行|都可以|你选|选一篇|来一篇|换一篇|再来一篇|下一篇).*(?:英文|英语|课文)|(?:英文|英语).*(?:一篇|课文)/

function englishPassageEntries(): LinkManifestEntry[] {
  return getLinkManifest().filter(
    (entry) =>
      entry.subject === 'english' && entry.sourceRef.startsWith('english:reading:'),
  )
}

function namedPassage(message: string, subject?: ChatContext['subject']) {
  const query = message.toLowerCase()
  return getLinkManifest()
    .filter((entry) => {
      if (entry.subject !== subject || !/^(?:chinese:passage|english:reading):/.test(entry.sourceRef)) {
        return false
      }
      const title = entry.title.trim().toLowerCase()
      return query.includes(`《${title}》`) || (title.length >= 3 && query.includes(title))
    })
    .sort((a, b) => b.title.length - a.title.length)[0]
}

export function findDefaultEnglishPassageSourceRef(): string | undefined {
  return englishPassageEntries()[0]?.sourceRef
}

export function selectEnglishPassageEntry(
  message: string,
  history: ChatHistoryMessage[] = [],
): LinkManifestEntry | undefined {
  const entries = englishPassageEntries()
  if (entries.length === 0) return undefined
  if (!/(?:换一篇|再来一篇|下一篇)/.test(message)) return entries[0]

  const latestAssistantText = [...history]
    .reverse()
    .find((item) => item.role === 'assistant')
    ?.content
  const currentIndex = latestAssistantText
    ? entries.findIndex((entry) => latestAssistantText.includes(entry.title))
    : -1
  return entries[(currentIndex + 1 + entries.length) % entries.length]
}

export function resolveContextualIntentMessage(
  message: string,
  history: ChatHistoryMessage[] = [],
): string {
  const trimmed = message.trim()
  const previous = [...history].reverse().find((item) => item.role === 'user')
  const previousIntent = previous && classifyIntent(previous.content)
  const latest = history.at(-1)
  const clarification = latest?.role === 'assistant' ? latest.content : ''
  const choice = trimmed.match(/^(?:我选|我想听|讲讲)?第?([一二三四1-4])(?:个|条|首|句)?[吧。！？!?]*$/)
  if (choice && clarification.startsWith('你想听哪一条？')) {
    const number = Number(choice[1]) || '零一二三四'.indexOf(choice[1])
    const option = clarification.split('\n')[number]
    if (option?.startsWith(number + '. ')) return '讲讲' + option.slice(3)
  }
  const char = previousIntent?.entities.char
  if (char && !previousIntent?.entities.compareChar) {
    if (/^(?:它|这个字)?(?:怎么读|怎么写|怎么组词|笔顺|部首|偏旁|组词|拼音|几画)呢?[？?。！!]*$/.test(trimmed)) {
      return char + trimmed.replace(/^(?:它|这个字)/, '').replace(/呢?[？?。！!]*$/, '')
    }
    // “乐怎么读？” → “音乐”。只接收含目标字的短词，不猜测任意句子的词义。
    if (/哪个词|哪个“|课文原句/.test(clarification) &&
        /^[\u4e00-\u9fff]{2,4}$/.test(trimmed) && trimmed.includes(char)) {
      return trimmed + '里的' + char + '怎么读'
    }
  }
  if (previousIntent?.intent === 'poem_recite' && /^[\u4e00-\u9fff]{2,8}$/.test(trimmed) &&
      clarification.includes('哪首')) {
    return '背诵《' + trimmed + '》'
  }
  if (previous && clarification.includes('哪篇课文') && /^《?[\u4e00-\u9fff]{1,14}》?$/.test(trimmed)) {
    return '《' + trimmed.replace(/[《》]/g, '') + '》' + previous.content.replace(/《[^》]+》/g, '')
  }
  // 只接续最近一次明确的查词请求，换话题后不沿用更早的单词。
  if (WORD_FOLLOW_UP_RE.test(trimmed)) {
    const word = latest?.word ?? previousIntent?.entities.word
    if (word) return `单词 ${word}，${trimmed}`
  }
  if (!CONTEXTUAL_FOLLOW_UP_RE.test(trimmed)) return trimmed

  const previousUserMessage = [...history].reverse().find((item) =>
    item.role === 'user' && !CONTEXTUAL_FOLLOW_UP_RE.test(item.content.trim()),
  )?.content.trim()
  if (!previousUserMessage || classifyIntent(previousUserMessage).intent !== 'passage_lookup') return trimmed

  return `${previousUserMessage}；${trimmed}，请选一篇课文`
}

export async function runAgentOrchestrator(
  supabase: SupabaseClient,
  input: OrchestratorInput,
): Promise<AgentResponse> {
  const intentMessage = input.context?.activeContent || input.context?.chineseStudyRef
    ? input.message
    : resolveContextualIntentMessage(input.message, input.history)
  const latest = input.history?.at(-1)
  const passageRef = latest?.role === 'assistant' && latest.sourceRef?.startsWith('chinese:passage:') &&
    PASSAGE_FOLLOW_UP_RE.test(input.message.trim()) && !input.context?.subject
    ? latest.sourceRef
    : undefined
  const classified = classifyIntent(intentMessage, passageRef ? { subject: 'chinese' } : input.context)
  const { intent, subject, entities } = classified
  const scopedRef = input.context?.chineseStudyRef
  const previousRef = latest?.role === 'assistant' ? latest.sourceRef : undefined
  const followUp = previousRef && /^chinese:(?:poem|accumulation):/.test(previousRef) &&
    !input.context?.activeContent && (LITERATURE_FOLLOW_UP_RE.test(intentMessage) || intent === 'poem_recite')
    ? previousRef : undefined
  // 未带书名号的诗句和积累原句先在应用层做本地匹配。未命中才走通用检索。
  const probe = intent === 'general_qa' && !subject && !input.context?.activeContent &&
    (!!followUp || /[\u3400-\u9fff]{2}/.test(intentMessage))
  const studyIntent = subject === 'chinese' &&
    (intent === 'char_lookup' || intent === 'passage_lookup' || intent === 'poem_recite' || intent === 'literature_explain')
    ? intent : probe ? 'literature_explain' : undefined
  if (input.resolveChineseStudy && studyIntent) {
    const sourceRef = scopedRef ?? input.context?.activeContent?.sourceRef ?? passageRef ?? followUp
    const response = await input.resolveChineseStudy({
      intent: studyIntent,
      message: intentMessage,
      chars: [entities.char, entities.compareChar].filter((char): char is string => !!char),
      phrase: entities.phrase,
      sourceRef,
      ...(scopedRef ? { scoped: true } : {}),
      ...(sourceRef && sourceRef === previousRef ? { previousLine: latest?.focusLine } : {}),
      ...(probe ? { probe: true } : {}),
    })
    if (response) return parseAgentResponse(response)
  }
  const blocks: AgentResponse['blocks'] = []
  let hits: KnowledgeSearchHit[] = []
  let searchUnavailable = false

  if (classified.intent === 'learning_status') {
    const view = input.message.includes('错题')
      ? 'mistakes'
      : input.message.includes('掌握')
        ? 'mastery'
        : 'overview'
    blocks.push({ type: 'learning_status', subject: classified.subject, view })
  }

  if (classified.intent === 'today_tasks') {
    blocks.push({ type: 'today_tasks', subject: classified.subject })
  }

  // 词典和学习状态有明确来源，不用相似搜索附加其他课程。
  if (classified.intent === 'word_lookup' && classified.entities.word) {
    const { block } = await lookupWord(supabase, classified.entities.word)
    if (block) blocks.push(block)
  }
  if (classified.intent === 'char_lookup' && classified.entities.char) {
    const { block } = await lookupChar(supabase, classified.entities.char)
    if (block) blocks.push(block)
  }
  if (blocks.length) {
    const card = blocks[0]
    const source = card.type === 'word_card' || card.type === 'char_card'
      ? {
          sourceRef: card.sourceRef,
          subject: classified.subject,
          title: card.type === 'word_card' ? card.word : card.char,
        }
      : undefined
    const text = buildSummaryText(input.message, blocks, [])
    return parseAgentResponse({
      text,
      blocks: [{ type: 'text', content: text }, card],
      actions: source ? resolveActionsForSourceRefs([source.sourceRef]) : [],
      sources: source ? [source] : [],
    })
  }

  // ── Lesson review: return notes directly when user asks to review ──
  const isReviewIntent =
    input.context?.subject === 'math' &&
    input.lessonNotes?.length &&
    (input.message.includes('复习') ||
      input.message.includes('重点') ||
      input.message.includes('讲次') ||
      input.message.includes('笔记') ||
      input.message.includes('易错点'))
  if (isReviewIntent) {
    blocks.push({
      type: 'lesson_notes',
      notes: input.lessonNotes!.map((n) => ({
        title: n.title,
        bodyHtml: n.bodyHtml,
      })),
    })
  }

  // ── Similar problem: return a same-lesson problem with solution ──
  const isSimilarIntent =
    input.context?.subject === 'math' &&
    input.similarProblem &&
    (input.message.includes('相似') ||
      input.message.includes('类似') ||
      input.message.includes('例题') ||
      input.message.includes('讲解完整过程'))
  if (isSimilarIntent && input.similarProblem) {
    const sp = input.similarProblem
    blocks.push({
      type: 'math_solution',
      sourceRef: sp.href,
      problemId: sp.problemId,
      title: `相似例题《${sp.title}》`,
      steps: [sp.text, ...sp.analysis],
      fromCatalog: false,
    })
  }

  try {
    const passageEntry = classified.intent === 'passage_lookup' && !input.context?.activeContent
      ? namedPassage(intentMessage, classified.subject) ??
        (classified.subject === 'english' && GENERIC_ENGLISH_PASSAGE_RE.test(intentMessage)
          ? selectEnglishPassageEntry(input.message, input.history)
          : undefined)
      : undefined
    if (passageEntry) {
      try {
        hits = await lookupCatalogPassage(supabase, passageEntry)
      } catch {
        // 旧环境无法联合查询时，仍只检索选中的课文。
        hits = await searchKnowledge(supabase, {
          query: passageEntry.title,
          subject: passageEntry.subject,
          matchCount: 6,
          metadata: { sourceRef: passageEntry.sourceRef },
        })
      }
    } else if (
      classified.intent === 'math_similar_example' &&
      input.context?.activeContent?.sourceRef
    ) {
      const currentHits = await searchKnowledge(supabase, {
        query: input.message,
        subject: 'math',
        matchCount: 2,
        metadata: { sourceRef: input.context.activeContent.sourceRef },
      })
      const comparisonQuery = currentHits[0]?.content ?? input.context.activeContent.title
      const similarHits = await searchKnowledge(supabase, {
        query: comparisonQuery,
        subject: 'math',
        grade: input.context?.grade,
        matchCount: 8,
      })
      hits = similarHits.filter(
        (hit) => hit.metadata.sourceRef !== input.context?.activeContent?.sourceRef,
      )
    } else {
      const activeSourceRef = input.context?.activeContent?.sourceRef
      hits = await searchKnowledge(supabase, {
        query: intentMessage,
        subject: classified.subject,
        grade: input.context?.grade,
        matchCount: classified.intent === 'passage_lookup' ? 24 : 6,
        metadata: activeSourceRef
          ? { sourceRef: activeSourceRef }
          : classified.intent === 'grammar_qa'
            ? { knowledgeType: 'grammar' }
            : undefined,
      })
    }
  } catch (error) {
    searchUnavailable = true
    console.error('[ai/search] knowledge retrieval failed', error)
    hits = []
  }

  if (classified.intent === 'passage_lookup') {
    const passageHit =
      hits.find((hit) => {
        if (classified.subject && hit.subject !== classified.subject) return false
        if (classified.subject === 'chinese') {
          return String(hit.metadata.sourceRef).startsWith('chinese:passage:')
        }
        return (
          typeof hit.metadata.passageKey === 'string' ||
          (typeof hit.metadata.sourceRef === 'string' &&
            hit.metadata.sourceRef.startsWith('english:reading:'))
        )
      }) ?? hits.find((hit) => hit.subject === classified.subject)
    if (passageHit) {
      hits = hits.filter((hit) => hit.documentId === passageHit.documentId)
      const block = buildPassageBlockFromHit({
        ...passageHit,
        content: hits.slice(0, 6)
          .sort((a, b) => Number(a.metadata.chunkIndex) - Number(b.metadata.chunkIndex))
          .map((hit) => hit.content)
          .join('\n'),
      })
      if (block) {
        blocks.push(block)
      }
    }
  }

  if (classified.intent === 'poem_recite') {
    const poemHit =
      hits.find(
        (hit) =>
          hit.subject === 'chinese' &&
          (typeof hit.metadata.poemId === 'string' ||
            (typeof hit.metadata.sourceRef === 'string' &&
              hit.metadata.sourceRef.includes(':poem:'))),
      ) ?? hits[0]
    if (poemHit) {
      const block = buildPoemReciteBlockFromHit(poemHit)
      if (block) blocks.push(block)
    }
  }

  if (classified.intent === 'math_practice') {
    const mathHit = hits.find((h) => h.subject === 'math')
    if (mathHit) {
      const block = buildMathProblemBlockFromHit(mathHit)
      if (block) {
        hits = [mathHit]
        blocks.push(block)
      }
    }
    if (!blocks.length && !searchUnavailable) {
      return fallbackAgentResponse('我还没找到这道练习。能告诉我是哪一讲，或者写出题目吗？')
    }
  }

  if (classified.intent === 'math_problem' || classified.intent === 'math_similar_example') {
    const mathHit = hits.find((h) => h.subject === 'math') ?? hits[0]
    if (mathHit) {
      const block = await buildMathSolutionFromHit(supabase, mathHit)
      if (block) {
        blocks.push(block)
      }
    }
  }

  if (blocks.length === 0 && hits.length > 0) {
    const top = hits[0]
    if (top.subject === 'chinese') {
      const block = buildPassageBlockFromHit(top)
      if (block) {
        blocks.push(block)
      }
    } else if (top.subject === 'math') {
      const block = await buildMathSolutionFromHit(supabase, top)
      if (block) {
        blocks.push(block)
      }
    } else {
      blocks.push({ type: 'text', content: top.content.slice(0, 500) })
    }
  }

  const actions = resolveActionsForHits(hits)

  const passageBlock = blocks.find((block) => block.type === 'passage_excerpt')
  if (passageBlock?.type === 'passage_excerpt' && passageBlock.subject === 'english') {
    const entries = englishPassageEntries()
    const currentIndex = entries.findIndex((entry) => entry.sourceRef === passageBlock.sourceRef)
    const startIndex = currentIndex >= 0 ? currentIndex + 1 : 0
    for (let offset = 0; offset < Math.min(3, Math.max(0, entries.length - 1)); offset += 1) {
      const entry = entries[(startIndex + offset) % entries.length]
      if (!entry || entry.sourceRef === passageBlock.sourceRef) continue
      if (actions.some((action) => action.type === 'open_reading' && action.href === entry.href)) {
        continue
      }
      actions.push({
        type: 'open_reading',
        href: entry.href,
        label: `推荐：${entry.title}`,
      })
    }
  }

  // For blocks with problemId, replace navigate actions with open_problem (supports inline rendering)
  const mathBlock = blocks.find((b) => b.type === 'math_solution')
  if (mathBlock?.type === 'math_solution') {
    // Remove any navigate action pointing to the same problem
    for (let i = actions.length - 1; i >= 0; i--) {
      if (actions[i].type === 'navigate') {
        actions.splice(i, 1)
      }
    }
    if (!actions.some((a) => a.type === 'open_problem')) {
      actions.unshift(resolveProblemAction(mathBlock.problemId, mathBlock.title))
    }
  }
  const practiceBlock = blocks.find((b) => b.type === 'math_problem')
  if (practiceBlock?.type === 'math_problem') {
    if (!actions.some((a) => a.type === 'open_problem')) {
      actions.unshift(resolveProblemAction(practiceBlock.problemId, practiceBlock.title))
    }
  }

  const sources = hits.slice(0, 4).map((hit) => ({
    sourceRef:
      typeof hit.metadata.sourceRef === 'string' ? hit.metadata.sourceRef : `chunk:${hit.chunkId}`,
    title: typeof hit.metadata.title === 'string' ? hit.metadata.title : hit.subject,
    snippet: hit.content.slice(0, 160),
    subject: hit.subject,
  }))

  const summaryText = buildSummaryText(input.message, blocks, hits)

  if (blocks.length === 0) {
    return fallbackAgentResponse(
      searchUnavailable
        ? '暂时查不到学习资料，等一会儿再问我吧。'
        : hits.length > 0
        ? summaryText
        : '我还没找到相关内容。可以把要问的词、课名或题目写给我吗？',
    )
  }

  const textBlock = blocks.find((b) => b.type === 'text')
  if (!textBlock) {
    blocks.unshift({ type: 'text', content: summaryText })
  }

  const response: AgentResponse = {
    text: summaryText,
    blocks,
    actions,
    sources,
  }

  return parseAgentResponse(response)
}

function buildSummaryText(
  message: string,
  blocks: AgentResponse['blocks'],
  hits: KnowledgeSearchHit[],
): string {
  const word = blocks.find((b) => b.type === 'word_card')
  if (word?.type === 'word_card') {
    return `${word.word} 的意思是：${word.chineseDef}`
  }

  const passage = blocks.find((b) => b.type === 'passage_excerpt')
  if (passage?.type === 'passage_excerpt') {
    return `《${passage.title}》内容在这里，点下方按钮读全文。`
  }

  const char = blocks.find((b) => b.type === 'char_card')
  if (char?.type === 'char_card') {
    return `“${char.char}”的生字卡，点击翻面看拼音和组词。`
  }

  const math = blocks.find((b) => b.type === 'math_solution')
  if (math?.type === 'math_solution') {
    const isSimilar = math.title.startsWith('相似例题')
    return isSimilar
      ? `相似例题，下面是解题过程。`
      : `这道题这样做，点「去看这道题」自己试试。`
  }

  const practice = blocks.find((b) => b.type === 'math_problem')
  if (practice?.type === 'math_problem') {
    return `《${practice.title}》已放入对话，直接作答。`
  }

  const poem = blocks.find((b) => b.type === 'poem_recite')
  if (poem?.type === 'poem_recite') {
    return `《${poem.title}》准备好了，填写空缺的字再提交。`
  }

  const status = blocks.find((b) => b.type === 'learning_status')
  if (status?.type === 'learning_status') {
    return status.subject
      ? `这是你的${status.subject === 'english' ? '英语' : status.subject === 'math' ? '数学' : '语文'}学习情况。`
      : '这是你三科的学习概况。'
  }

  const todayTasks = blocks.find((b) => b.type === 'today_tasks')
  if (todayTasks?.type === 'today_tasks') {
    return todayTasks.subject
      ? '这是你今天这门课的任务和进度。'
      : '这是你今天三科的任务和进度。'
  }

  const notes = blocks.find((b) => b.type === 'lesson_notes')
  if (notes?.type === 'lesson_notes') {
    return `本讲${notes.notes.length}条笔记，复习吧！`
  }

  if (hits[0]) {
    return `找到相关内容，整理在下面。`
  }

  return `关于「${message.slice(0, 40)}」，让我想想…`
}
