import {
  isHouhaiStage,
  readingPassages,
  type ReadingGrammarSection,
  type ReadingPassage,
} from '../utils/reading-data'
import { buildSnippet, tokenizeQuery, type GrammarSearchMode, type GrammarSnippet } from './grammar-search'

export const HOUHAI_GRAMMAR_PATH = '/english/grammar/houhai'

export interface HouhaiGrammarLesson {
  passage: ReadingPassage
  code: string
  sections: ReadingGrammarSection[]
  snippet?: GrammarSnippet
}

/** 每课只占一个目录位置，保留其所有语法段，课文与练习不复制。 */
export function collectHouhaiGrammar(passages: ReadingPassage[]): HouhaiGrammarLesson[] {
  const lessons: HouhaiGrammarLesson[] = []
  for (const passage of passages) {
    if (!isHouhaiStage(passage.stage)) continue
    const sections = passage.learningSections?.filter((section) => section.type === 'grammar')
    if (!sections?.length) continue
    const code = passage.key.toUpperCase().replace('-', ' ')
    lessons.push({ passage, sections, code })
  }
  return lessons.sort((a, b) =>
    a.passage.key.localeCompare(b.passage.key, 'en', { numeric: true }),
  )
}

export const houhaiLessons = collectHouhaiGrammar(readingPassages)

function explanationText({ summary, grammarRefs }: ReadingGrammarSection) {
  return [
    ...summary.cards.flatMap((card) => [
      card.title, card.formula, card.signals,
      ...card.points.flatMap(({ label, text }) => [label, text]),
    ]),
    summary.contrastTitle,
    ...summary.contrasts.flatMap(({ example, note }) => [example, note]),
    ...summary.decisionGuide,
    ...(summary.reminders ?? []),
    ...grammarRefs.map((ref) => ref.label),
  ].join(' ')
}

/** 普通检索查课次和知识点，高级检索追加讲解与例句，不索引课文、题目或答案。 */
export function searchHouhaiGrammar(query: string, mode: GrammarSearchMode = 'advanced') {
  const tokens = tokenizeQuery(query)
  if (!tokens.length) return houhaiLessons
  const hits: HouhaiGrammarLesson[] = []
  for (const lesson of houhaiLessons) {
    const { passage, sections, code } = lesson
    const meta = [
      '厚海语法', passage.key, code, passage.unit, passage.lesson, passage.title,
      ...sections.flatMap((section) => [section.titleZh, section.title, section.topic]),
    ].join(' ').toLowerCase()
    const missing = tokens.filter((token) => !meta.includes(token))
    if (!missing.length) {
      hits.push(lesson)
    } else if (mode === 'advanced') {
      const text = sections.map(explanationText).join(' ')
      const lower = text.toLowerCase()
      if (missing.every((token) => lower.includes(token))) {
        hits.push({ ...lesson, snippet: buildSnippet(text, missing) ?? undefined })
      }
    }
  }
  return hits
}

export function groupHouhaiGrammar(lessons: HouhaiGrammarLesson[], byTopic: boolean) {
  const groups = new Map<string, HouhaiGrammarLesson[]>()
  for (const lesson of lessons) {
    const { passage, sections } = lesson
    const labels = byTopic
      ? new Set(sections.map((section) => section.topic || '其他语法'))
      : [`${passage.stage} · ${passage.unit}`]
    for (const label of labels) {
      const items = groups.get(label) ?? []
      items.push(lesson)
      groups.set(label, items)
    }
  }
  return [...groups.entries()]
}
