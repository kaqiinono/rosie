import { fallbackAgentResponse as ask, type AgentResponse, type ChineseStudyRequest } from '@rosie/ai'
import type { SupabaseClient } from '@supabase/supabase-js'
import { literatureCatalog, type LiteratureItem } from './ai-chinese-literature'
import { preparedExplanation } from './ai-chinese-prepared'

// 只用静态目录识别问题。原文和备选项都必须通过本次请求的暂停键筛选。
const catalog = literatureCatalog({})
const compact = (text: string) => text.replace(/[\s\p{P}]/gu, '')

export function textbookNumber(raw: string): number {
  if (/^\d+$/.test(raw)) return Number(raw)
  if (!/^(?:[一二两三四五六七八九]|[一二三四五六七八九]?十[一二三四五六七八九]?)$/.test(raw)) return 0
  const digit = (value: string) => '零一二三四五六七八九'.indexOf(value.replace('两', '二'))
  if (!raw.includes('十')) return digit(raw)
  const [tens, ones] = raw.split('十')
  return (tens ? digit(tens) : 1) * 10 + (ones ? digit(ones) : 0)
}

function matchingLines(item: LiteratureItem, query: string) {
  return item.lines.flatMap((line, index) => {
    const words = compact(line)
    return words.length >= 3 && query.includes(words) ? [index + 1] : []
  })
}

function questionTerm(message: string) {
  const term = compact(message).match(/^(.{1,5}?)(?:是?什么意思|的意思|指什么|怎么解释)/)?.[1]
  return term && !/这|那|它|句|诗|里|中|字|词/.test(term) ? term : undefined
}

function matchesTitle(item: LiteratureItem, title: string) {
  return item.title === title || item.title.replace(/（.+）$/, '') === title ||
    (item.title !== '课后积累' && item.attribution === `《${title}》`)
}

function selectItems(request: ChineseStudyRequest, book?: string): LiteratureItem[] {
  const { message, sourceRef } = request
  if (request.scoped) return catalog.filter((item) => item.sourceRef === sourceRef)

  const unit = message.match(/第?([一二两三四五六七八九十\d]+)单元|园地([一二三四五六七八九\d]+)/)
  const unitNumber = unit && textbookNumber(unit[1] ?? unit[2])
  const pool = catalog.filter((item) =>
    (!book || item.bookSlug === book) && (unitNumber === null || item.unit === unitNumber),
  )
  const query = compact(message)
  const title = message.match(/《([^》]+)》/)?.[1]?.trim()
  const named = title
    ? pool.filter((item) => matchesTitle(item, title) ||
        (item.attribution === `《${title}》` && (/积累/.test(message) || matchingLines(item, query).length > 0)))
    : pool.filter((item) => {
        const name = item.title.replace(/（.+）$/, '')
        if (/^(?:课后积累|成语|谚语|名言|歇后语)$/.test(name)) return false
        if (!message.includes(name)) return false
        // “梅花”和“小池”等短题名也可能只是普通名词。
        return name.length > 2 || query === name || /讲讲|解释|讲解|古诗|这首|第.+句|诗意|表达了|描写了|什么意思/.test(message)
      })
  const byLine = (title ? named : pool).filter((item) => matchingLines(item, query).length > 0)
  if (byLine.length) return byLine
  if (title || named.length) return named
  if (sourceRef && !book && !unit) {
    const term = questionTerm(message)
    return pool.filter((item) => item.sourceRef === sourceRef &&
      (!term || compact(item.lines.join('')).includes(term)))
  }
  if (request.intent !== 'literature_explain' || request.probe) return []
  if (/[“「"][^”」"]+[”」"]/.test(message)) return []
  if (/日积月累|园地/.test(message)) return pool.filter((item) => item.garden)
  if (/古诗/.test(message)) return pool.filter((item) => item.kind === 'poem')
  const category = message.match(/课后积累|成语|谚语|名言|歇后语/)?.[0]
  if (category) return pool.filter((item) => item.title === category)
  return []
}

function focusFor(item: LiteratureItem, request: ChineseStudyRequest) {
  const { message } = request
  const previous = item.sourceRef === request.sourceRef ? request.previousLine : undefined
  const number = message.match(/第([零一二两三四五六七八九十百\d]+)句/)
  if (number) return textbookNumber(number[1])
  if (/最后一句|末句/.test(message)) return item.lines.length
  if (/首句|开头一句/.test(message)) return 1
  const lines = matchingLines(item, compact(message))
  const term = questionTerm(message)
  if (!lines.length && term) {
    item.lines.forEach((line, index) => { if (line.includes(term)) lines.push(index + 1) })
  }
  const quoted = lines.length === 1 ? lines[0] : undefined
  if (/[下后]一句/.test(message)) return (quoted ?? previous ?? 0) + 1
  if (/[上前]一句/.test(message)) return (quoted ?? previous ?? 1) - 1
  if (/这句|没听懂|再简单|换个说法|再讲一遍/.test(message)) return quoted ?? previous
  return quoted
}

export async function explainLiterature(
  db: SupabaseClient,
  request: ChineseStudyRequest,
  book?: string,
): Promise<AgentResponse | null> {
  const matches = selectItems(request, book)
  if (!matches.length) {
    if (request.scoped) return ask('这条内容暂时打不开，请回到目录重新选择。')
    if (request.intent !== 'literature_explain' || request.probe) return null
    return ask('我还没找到这条教材内容。能告诉我篇名或书上的一句原文吗？')
  }
  const { data: holds, error } = await db.rpc('chinese_review_holds')
  if (error || !holds || typeof holds !== 'object' || Array.isArray(holds) ||
      !Object.values(holds).every((keys) => Array.isArray(keys) && keys.every((key) => typeof key === 'string'))) {
    return ask('暂时读不到教材，请稍后再试。')
  }
  const refs = new Set(matches.map((item) => item.sourceRef))
  const available = Object.keys(holds).length
    ? literatureCatalog(holds).filter((item) => refs.has(item.sourceRef))
    : matches
  if (!available.length) return ask('这条内容暂时不能讲解，换一首诗或一句话试试吧。')
  if (available.length > 1) {
    const choices = available.slice(0, 4).map((item, index) => {
      const label = item.kind === 'poem' ? `《${item.title}》` : `“${item.lines.join(item.title === '歇后语' ? '——' : '')}”`
      return `${index + 1}. ${label}`
    })
    return ask(`你想听哪一条？可以说编号，也可以告诉我诗名或原句。\n${choices.join('\n')}`)
  }

  const item = available[0]
  const { kind, sourceRef, title, bookSlug, unit, lines, attribution, hint } = item
  const focusLine = focusFor(item, request)
  const source = { sourceRef, title, subject: 'chinese' as const }
  if (focusLine !== undefined && !lines[focusLine - 1]) {
    return { ...ask(`这篇原文有 ${lines.length} 句，你想听第几句？`), sources: [source] }
  }
  const prepared = preparedExplanation(item, request.message, focusLine)
  const text = prepared?.answer ?? prepared?.fallback ?? hint ?? '我们先读读原文，再试一次吧。'
  return {
    text,
    blocks: [
      { type: 'text', content: text },
      {
        type: 'chinese_literature', kind, sourceRef, title, bookSlug, unit, lines, attribution, focusLine,
        hint: [hint, prepared?.hint].filter(Boolean).join(' ') || undefined,
        prepared: !!prepared?.answer,
      },
    ],
    actions: request.scoped ? [] : [{
      type: 'navigate', href: item.href, label: kind === 'poem' ? '去逐行默写' : '练习这组积累',
    }],
    sources: [{ ...source, focusLine }],
  }
}
