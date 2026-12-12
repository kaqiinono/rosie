import { getLinkManifest, type AgentResponse, type ChineseStudyRequest } from '@rosie/ai'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  getBookPoems,
  getLessonPassageForBook,
} from '../../../../packages/chinese/src/utils/chinese-book-content'
import { resolveChineseCharacters } from './ai-chinese-characters'
import { explainLiterature, textbookNumber } from './ai-chinese-explanation'

const catalog = getLinkManifest().filter((entry) => entry.subject === 'chinese')

function ask(text: string): AgentResponse {
  return { text, blocks: [{ type: 'text', content: text }], actions: [], sources: [] }
}

function paragraphNumber(message: string, count: number) {
  if (/最后一(?:自然)?段/.test(message)) return count
  const raw = message.match(/第([零一二两三四五六七八九十百\d]+)(?:自然)?段/)?.[1]
  if (!raw) return undefined
  return textbookNumber(raw)
}

/** Re-resolve every reference against the app's catalog, including follow-up questions. */
export async function resolveChineseStudy(
  db: SupabaseClient,
  request: ChineseStudyRequest,
): Promise<AgentResponse | null> {
  const { intent, message, sourceRef, chars, phrase } = request
  const active = catalog.find((entry) => entry.sourceRef === sourceRef)
  const activePassage = active && catalog.find((entry) =>
    entry.href === active.href && entry.sourceRef.startsWith('chinese:passage:'),
  )
  if (intent === 'char_lookup') {
    const [, , book, lesson] = activePassage?.sourceRef.split(':') ?? []
    return resolveChineseCharacters(db, chars, phrase, book, lesson, message)
  }

  const poem = intent === 'poem_recite'
  const prefix = poem ? 'chinese:poem:' : 'chinese:passage:'
  const title = message.match(/《([^》]+)》/)?.[1]?.trim()
  // “解释一下《登鹳雀楼》”里的“一下”不是册次。
  const grade = message.match(/([一二12])年级([上下])|(^[一1]|[二2]|[一1](?=[上下][册第]))([上下])(?=册|的|《|第|语文|日积月累|古诗)/)
  const requestedBook = grade
    ? `g${/[一1]/.test(grade[1] ?? grade[3]) ? 1 : 2}${(grade[2] ?? grade[4]) === '上' ? 'a' : 'b'}`
    : undefined
  if (!poem && (!activePassage || request.scoped || intent === 'literature_explain')) {
    const explanation = await explainLiterature(db, request, requestedBook)
    if (explanation || request.probe) return explanation
  }
  const named = catalog
    .filter((entry) =>
      entry.sourceRef.startsWith(prefix) &&
      (!requestedBook || entry.sourceRef.startsWith(`${prefix}${requestedBook}:`)) &&
      (title ? entry.title === title : entry.title.length >= 2 && message.includes(entry.title)),
    )
    .sort((a, b) => b.title.length - a.title.length)
  const activePoem = /这首|刚才/.test(message) && active?.sourceRef.startsWith('chinese:poem:') ? active : undefined
  const current = poem ? activePoem : activePassage
  const entry = named[0] ?? (!title && !requestedBook ? current : undefined)
  if (named.length > 1 && named[0].title === named[1].title) {
    return ask(`哪一册的《${named[0].title}》？请把册次和标题一起告诉我。`)
  }
  if (!entry) {
    if (poem) return ask('你想背哪首古诗？请告诉我完整的诗名。')
    if (title || /课文|自然段|第.+段|讲了?什么|主要内容/.test(message)) {
      return ask('你问的是哪篇课文？请告诉我完整的课名。')
    }
    return null
  }

  const [, , bookSlug, key] = entry.sourceRef.split(':')
  if (bookSlug !== 'g1b' && bookSlug !== 'g2a' && bookSlug !== 'g2b') return null
  const source = { sourceRef: entry.sourceRef, title: entry.title, subject: 'chinese' as const }
  if (poem) {
    const { data: holds, error } = await db.rpc('chinese_review_holds')
    if (error || !holds) return ask('暂时读不到古诗，等一下再试试吧。')
    const item = getBookPoems(bookSlug, holds[bookSlug]).find((p) => p.id === key)
    if (!item) return ask('这首诗暂时不能练习，想换哪首古诗？')
    const text = `一起来背《${item.title}》。准备好后，点「逐行默写」。`
    return {
      text,
      blocks: [
        { type: 'text', content: text },
        { type: 'poem_recite', sourceRef: entry.sourceRef, title: item.title, bookSlug, poemId: key },
      ],
      actions: [],
      sources: [source],
    }
  }

  // 索引文本已合并空白，段号只能从教材的自然段数组取得。
  const passage = getLessonPassageForBook(bookSlug, key)
  if (!passage?.paragraphs.length) return ask('暂时找不到正文，能把想问的句子发给我吗？')
  const number = paragraphNumber(message, passage.paragraphs.length)
  if (number !== undefined && !passage.paragraphs[number - 1]) {
    return {
      ...ask(`《${entry.title}》共有 ${passage.paragraphs.length} 段。你想问第几段？`),
      sources: [source],
    }
  }
  const paragraphs = number ? [passage.paragraphs[number - 1]] : passage.paragraphs
  const text = number ? `一起读《${entry.title}》第 ${number} 段。` : `一起读《${entry.title}》。`
  return {
    text,
    blocks: [
      { type: 'text', content: text },
      { type: 'passage_excerpt', ...source, bookSlug, lessonKey: key, paragraphs, paragraphNumber: number },
    ],
    actions: [{ type: 'open_reading', href: entry.href, label: '读全文' }],
    sources: [source],
  }
}
