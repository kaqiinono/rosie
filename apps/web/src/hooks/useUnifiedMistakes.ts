'use client'

import { useMemo } from 'react'
import { useAuth } from '@rosie/core'
import { useMathWrong } from '@rosie/math-kit/hooks/useMathWrong'
import { useCalcMistakes, categoryLabel, formatAnswer } from '@rosie/calc'
import { useEnglishWrong, useWordData, findWordByKey, practiceHrefForWord } from '@rosie/english'
import {
  CHINESE_BOOKS, accumulationItemId, accumulationLessonKey, chineseRoute, getBookAccumulation,
  getBookPoems, parseMasteryKey, useChineseCharData, useChineseWrong,
  type ChineseLessonCharRow, type ChineseWrongKind, type ChineseWrongRow,
} from '@rosie/chinese'
import { canonicalChineseCharKey } from '@/lib/home-study-progress'
import { lookupMathProblem } from '@rosie/math/utils/math-problem-lookup'
import type { Mistake } from '@/lib/spirit-pets'
import type { CalcMistake } from '@rosie/core'

export type MistakeModule = 'math' | 'calc' | 'english' | 'chinese'
export type MistakeStatus = 'unresolved' | 'resolved'
export type MistakeStatusFilter = 'unresolved' | 'resolved' | 'all'
export type MistakeModuleFilter = 'all' | MistakeModule

export type UnifiedMistakeItem = {
  id: string
  module: MistakeModule
  status: MistakeStatus
  title: string
  subtitle: string
  href: string
  lastWrongAt: string
  resolvedAt: string | null
  mastery?: string
  retest?: boolean
}

const MODULE_LABEL: Record<MistakeModule, string> = {
  math: '数学',
  calc: '口算',
  english: '英语',
  chinese: '语文',
}

export { MODULE_LABEL }

const CHINESE_KINDS: Record<ChineseWrongKind, string> = {
  pinyin: '拼音', stroke: '笔顺', phrase: '词语', recite: '背诵', accumulation: '日积月累',
}

function chineseMistake(row: ChineseWrongRow, lessons: ChineseLessonCharRow[]): UnifiedMistakeItem {
  const label = CHINESE_KINDS[row.wrongKind]
  const item: UnifiedMistakeItem = {
    id: `chinese::${row.itemKey}::${row.wrongKind}`,
    module: 'chinese', status: row.resolved ? 'resolved' : 'unresolved',
    title: label, subtitle: '语文错题本', href: '/chinese/wrong',
    lastWrongAt: row.addedAt, resolvedAt: row.resolvedAt,
  }
  if (row.itemType === 'char') {
    const key = canonicalChineseCharKey(parseMasteryKey(row.itemKey)?.charKey ?? row.itemKey)
    const track = row.wrongKind === 'stroke' ? 'write' : 'recognize'
    const book = CHINESE_BOOKS.find(b => b.slug === (key.includes('::') ? key.split('::')[0] : 'g1b'))
    const lesson = lessons.find(l => l.track === track && canonicalChineseCharKey(l.charKey) === key)
    item.title = key.split('::').pop() || label
    item.subtitle = book ? `${book.label} · ${label}` : label
    if (book && lesson) {
      const query = new URLSearchParams({ lessons: lesson.lessonKey, track, chars: lesson.char })
      item.href = chineseRoute(book.slug, 'chars/practice') + '?' + query
    }
  } else if (row.itemType === 'accumulation') {
    // 旧积累 ID 不含册次，重名时不可擅自选第一册。
    const matches = CHINESE_BOOKS.flatMap(book => getBookAccumulation(book.slug).flatMap(block =>
      block.items.flatMap((entry, index) => accumulationItemId(block, index) === row.itemKey
        ? [{ book, block, entry }] : [])))
    if (matches.length === 1) {
      const { book, block, entry } = matches[0]
      item.title = entry.text
      item.subtitle = `${book.label} · 第${block.unit}单元 · ${label}`
      item.href = chineseRoute(book.slug, 'accumulation') +
        '?' + new URLSearchParams({ unit: String(block.unit), target: accumulationLessonKey(block) })
    } else {
      item.subtitle = '请选择原教材和单元'
      item.href = '/chinese'
    }
  } else if (row.itemType === 'poem') {
    const matches = CHINESE_BOOKS.flatMap(book => getBookPoems(book.slug)
      .filter(poem => poem.id === row.itemKey).map(poem => ({ book, poem })))
    if (matches.length === 1) {
      const { book, poem } = matches[0]
      item.title = poem.title
      item.subtitle = `${book.label} · ${label}`
      item.href = chineseRoute(book.slug, 'poems', encodeURIComponent(poem.id))
    } else item.href = '/chinese/poems'
  } else {
    item.title = row.itemKey.split('::').find(part => /[\u4e00-\u9fff]{2,}/.test(part)) ?? label
    item.href = '/chinese/chars'
  }
  return item
}

export function useUnifiedMistakes(progress?: Mistake[]) {
  const { user } = useAuth()
  const { rows: mathRows, refetchWrong, isLoading: mathLoading } = useMathWrong(user)
  const { mistakes: calcMistakes, isLoading: calcLoading, refresh: refreshCalc } =
    useCalcMistakes(user, { loadProblemState: false })
  const { rows: englishRows, refetch: refetchEnglish, isLoading: englishLoading } = useEnglishWrong(user)
  const { rows: chineseRows, refetch: refetchChinese, isLoading: chineseLoading } = useChineseWrong(user)
  const { lessonChars, isLoading: charsLoading } = useChineseCharData(chineseRows.length ? user : null)
  const { vocab, isLoading: vocabLoading } = useWordData(englishRows.length ? user : null)

  const items = useMemo((): UnifiedMistakeItem[] => {
    const mathItems: UnifiedMistakeItem[] = mathRows.flatMap((row) => {
      const lookup = lookupMathProblem(row.problemId)
      return [
        {
          id: `math::${row.problemId}`,
          module: 'math' as const,
          status: row.resolved ? ('resolved' as const) : ('unresolved' as const),
          title: lookup?.title ?? row.problemId,
          subtitle: lookup ? `${lookup.lessonLabel} · ${lookup.sectionLabel}` : '数学错题本',
          href: lookup?.href ?? '/math/mistakes',
          lastWrongAt: row.addedAt,
          resolvedAt: row.resolvedAt,
        },
      ]
    })

    const calcItems: UnifiedMistakeItem[] = calcMistakes.map((m: CalcMistake) => {
      const display = m.display.replace(/\s*=\s*\?\s*$/, '')
      return {
        id: `calc::${m.signature}`,
        module: 'calc' as const,
        status: m.resolved ? ('resolved' as const) : ('unresolved' as const),
        title: `${display} = ${formatAnswer(m.answer)}`,
        subtitle: categoryLabel(m.category),
        href: '/calc/session?mode=mistakes&count=3&time=0',
        lastWrongAt: m.lastWrongAt,
        resolvedAt: m.resolved ? m.lastWrongAt : null,
      }
    })

    const englishKeys = new Map<string, string>()
    const englishItems: UnifiedMistakeItem[] = englishRows.flatMap((row) => {
      const entry = findWordByKey(vocab, row.wordKey)
      if (entry?.spellingGroupId) englishKeys.set('spelling:' + entry.spellingGroupId, 'english::' + row.wordKey)
      for (const sense of entry?.verifiedSenseIds ?? []) englishKeys.set('meaning:' + sense, 'english::' + row.wordKey)
      return [
        {
          id: `english::${row.wordKey}`,
          module: 'english' as const,
          status: row.resolved ? ('resolved' as const) : ('unresolved' as const),
          title: entry?.word ?? row.wordKey.split('::').pop() ?? row.wordKey,
          subtitle: entry ? `${entry.unit} · ${entry.lesson} · ${entry.explanation}` : '词库中暂未找到该词',
          href: entry ? practiceHrefForWord(row.wordKey) : '/english/words',
          lastWrongAt: row.addedAt,
          resolvedAt: row.resolvedAt,
        },
      ]
    })

    const chineseItems = chineseRows.map(row => chineseMistake(row, lessonChars))
    const rows = [...mathItems, ...calcItems, ...englishItems, ...chineseItems]
    const byId = new Map(rows.map(row => [row.id, row]))
    for (const m of progress ?? []) {
      const id = m.subject + '::' + m.key
      const match = byId.get(englishKeys.get(m.key) ?? id)
        ?? (m.subject === 'chinese' ? byId.get(id.replace('::pinyin', '::recognize::pinyin')) : undefined)
      const math = m.subject === 'math' ? lookupMathProblem(m.key) : null
      const href = '/spirit-pets/review?' + new URLSearchParams({ subject: m.subject, target: m.key })
      const mastery = m.mastered ? '💎 已掌握' : m.due ? '独立复测' : m.corrected ? '已订正' : '待订正'
      if (match && !match.mastery) {
        match.mastery = mastery
        if (m.corrected && Date.parse(m.corrected) >= Date.parse(match.lastWrongAt)) {
          match.status = 'resolved'
          match.resolvedAt = m.corrected
          if (m.due) {
            match.retest = true
            match.href = href
            if (m.subject === 'calc' && m.title) match.title = m.title
          }
        }
        continue
      }
      if (!m.title && !math) continue
      rows.push({
        id: 'spirit::' + id, module: m.subject, status: m.corrected ? 'resolved' : 'unresolved',
        title: math?.title ?? (m.subject === 'math' ? '数学题 ' + m.key : m.title ?? '复习题'),
        subtitle: '貔貅 · 错题巩固', href, lastWrongAt: m.wrong, resolvedAt: m.corrected,
        mastery, retest: m.due,
      })
    }
    return rows.sort(
      (a, b) => new Date(b.lastWrongAt).getTime() - new Date(a.lastWrongAt).getTime(),
    )
  }, [mathRows, calcMistakes, englishRows, vocab, chineseRows, lessonChars, progress])

  const refetch = () => {
    void refetchWrong()
    void refreshCalc()
    void refetchEnglish()
    void refetchChinese()
  }

  return {
    items,
    isLoading: calcLoading || mathLoading || englishLoading || chineseLoading || charsLoading || vocabLoading,
    refetch,
    counts: {
      unresolved: items.filter((i) => i.status === 'unresolved').length,
      resolved: items.filter((i) => i.status === 'resolved').length,
      total: items.length,
      math: items.filter((i) => i.module === 'math').length,
      calc: items.filter((i) => i.module === 'calc').length,
      english: items.filter((i) => i.module === 'english').length,
      chinese: items.filter((i) => i.module === 'chinese').length,
    },
  }
}

export function filterMistakes(
  items: UnifiedMistakeItem[],
  status: MistakeStatusFilter,
  module: MistakeModuleFilter,
): UnifiedMistakeItem[] {
  return items.filter((item) => {
    if (status === 'unresolved' && item.status !== 'unresolved') return false
    if (status === 'resolved' && item.status !== 'resolved') return false
    if (module !== 'all' && item.module !== module) return false
    return true
  })
}
