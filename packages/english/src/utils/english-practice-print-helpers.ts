import type { MasteryLevel, QuizType, WordEntry, WordVocabType } from '@rosie/core'
import { buildQuizOptions, normalizeQuizTypes, shuffle } from './english-helpers'
import { rng } from './seededShuffle'
import { blankWordInSentence, findPassage, findSentenceForWord } from './reading-data'

export type EnglishPrintOption = {
  label: string
  text: string
  definition?: WordEntry
}

export type EnglishPrintQuestion = {
  num: number
  type: QuizType
  word: WordEntry
  prompt: string
  ipa?: string
  options: EnglishPrintOption[]
}

export type EnglishPrintSection = {
  type: QuizType
  title: string
  questions: EnglishPrintQuestion[]
}

const TYPE_TITLES: Record<QuizType, string> = {
  A: 'A. 释义 → 选单词',
  B: 'B. 单词 → 选释义',
  C: 'C. 释义 → 默写',
  E: 'E. 课文语境填空',
}

export function parsePrintUnits(raw: string | null): Set<string> {
  if (!raw) return new Set()
  return new Set(raw.split(',').filter(Boolean))
}

export function parsePrintLessons(raw: string | null): Set<string> {
  if (!raw) return new Set()
  return new Set(raw.split(',').filter(Boolean))
}

export function parsePrintWords(raw: string | null): Set<string> {
  if (!raw) return new Set()
  return new Set(raw.split(',').filter(Boolean))
}

export function parsePrintTypes(raw: string | null): QuizType[] {
  if (!raw) return ['A', 'B', 'C']
  // Legacy print URLs used D for passage cloze. Letter gaps are interactive only.
  const valid = raw.split(',').map(t => t === 'D' ? 'E' : t).filter(
    (t): t is QuizType => t === 'A' || t === 'B' || t === 'C' || t === 'E',
  )
  return normalizeQuizTypes(valid)
}

export function parsePrintMastery(raw: string | null): MasteryLevel | null {
  if (raw === null || raw === '') return null
  const n = parseInt(raw, 10)
  if (n === 0 || n === 1 || n === 2 || n === 3) return n
  return null
}

export function parsePrintVocabTypes(raw: string | null): Set<WordVocabType> {
  if (raw === null) return new Set(['Target', 'Context', 'Extension'])
  return new Set(
    raw
      .split(',')
      .filter((value): value is WordVocabType =>
        value === 'Target' || value === 'Context' || value === 'Extension',
      ),
  )
}

export function serializePrintTypes(types: QuizType[]): string {
  return normalizeQuizTypes(types).join(',')
}

export function isEligibleForPassage(entry: WordEntry): boolean {
  const passage = findPassage(entry.stage, entry.unit, entry.lesson)
  return passage !== undefined && findSentenceForWord(passage, entry) !== null
}

export function buildPracticePrintTitle(
  stage: string,
  selUnits: Set<string>,
  selLessons: Set<string>,
  wordCount: number,
  types: QuizType[],
): string {
  const units = selUnits.size ? [...selUnits].join(', ') : '全部 Unit'
  const lessons = selLessons.size
    ? [...new Set([...selLessons].map((k) => k.split('::')[1]))].join(', ')
    : '全部 Lesson'
  const typeLabels = normalizeQuizTypes(types).join('')
  return `英语单词练习 · ${stage} · ${units} / ${lessons} · ${wordCount}词 · 题型 ${typeLabels}`
}

/** Safe for browser PDF default filename (derived from document.title). */
export function sanitizePrintDocumentTitle(title: string): string {
  return title
    .replace(/[/\\:*?"<>|]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120)
}

const PRINT_VOCAB_TYPE_ORDER: (WordVocabType | undefined)[] = [
  'Target',
  'Context',
  'Extension',
  undefined,
]

/**
 * Keep the learning priority between vocabulary groups, while shuffling words
 * inside each group for every print run. Sorting before the seeded shuffle makes
 * the result reproducible for a given seed regardless of the source array order.
 */
export function orderWordsForPrint(words: WordEntry[], seed: number): WordEntry[] {
  const stableWords = [...words].sort((a, b) => {
    const ka = `${a.unit}\0${a.lesson}\0${a.word}`
    const kb = `${b.unit}\0${b.lesson}\0${b.word}`
    return ka.localeCompare(kb)
  })

  return PRINT_VOCAB_TYPE_ORDER.flatMap((vocabType, groupIndex) =>
    shuffle(
      stableWords.filter((word) => word.vocabType === vocabType),
      seed + groupIndex * 1009,
    ),
  )
}

export function buildPrintSections(
  words: WordEntry[],
  types: QuizType[],
  vocabPool: WordEntry[],
  seed = 42,
): EnglishPrintSection[] {
  const orderedTypes = normalizeQuizTypes(types)
  if (!orderedTypes.length || !words.length) return []

  const orderedWords = orderWordsForPrint(words, seed)
  let globalNum = 1
  const sections: EnglishPrintSection[] = []

  for (const type of orderedTypes) {
    const typeWords =
      type === 'E' ? orderedWords.filter(isEligibleForPassage) : orderedWords
    if (!typeWords.length) continue

    const questions: EnglishPrintQuestion[] = typeWords.map((word, i) => {
      const qSeed = seed + globalNum * 997 + i
      const num = globalNum++

      if (type === 'A') {
        const options = buildQuizOptions(word, vocabPool, qSeed)
        return {
          num,
          type,
          word,
          prompt: word.explanation,
          options: options.map((o, idx) => ({
            label: ['A', 'B', 'C', 'D'][idx] ?? String(idx + 1),
            text: o.word,
          })),
        }
      }

      if (type === 'B') {
        const options = buildQuizOptions(word, vocabPool, qSeed)
        return {
          num,
          type,
          word,
          prompt: word.word,
          ipa: word.ipa,
          options: options.map((o, idx) => ({
            label: ['A', 'B', 'C', 'D'][idx] ?? String(idx + 1),
            text: o.explanation,
            definition: o,
          })),
        }
      }

      if (type === 'C') {
        return {
          num,
          type,
          word,
          prompt: word.explanation,
          options: [],
        }
      }

      const passage = findPassage(word.stage, word.unit, word.lesson)!
      const sentence = findSentenceForWord(passage, word)!.sentence
      const options = buildQuizOptions(word, vocabPool, qSeed)
      return {
        num,
        type,
        word,
        prompt: blankWordInSentence(sentence, word),
        options: options.map((o, idx) => ({
          label: ['A', 'B', 'C', 'D'][idx] ?? String(idx + 1),
          text: o.word,
        })),
      }
    })

    sections.push({ type, title: TYPE_TITLES[type], questions })
  }

  return sections
}

function printQuestionOrder(sections: EnglishPrintSection[]): string {
  return sections
    .flatMap((section) =>
      section.questions.map(
        (question) =>
          `${section.type}:${question.word.unit}:${question.word.lesson}:${question.word.word}`,
      ),
    )
    .join('\0')
}

/** Find the next seed that actually changes the visible question order. */
export function nextPrintSeed(
  words: WordEntry[],
  types: QuizType[],
  _vocabPool: WordEntry[],
  currentSeed: number,
): number {
  // Other formats include every word. Only an E-only paper can omit positions.
  const passageOnly = types.length === 1 && types[0] === 'E'
  const eligible = passageOnly ? new Set(words.filter(isEligibleForPassage)) : null
  const order = (seed: number) => orderWordsForPrint(words, seed).filter(word => !eligible || eligible.has(word))
  const currentOrder = order(currentSeed)
  const seedStep = 0x9e3779b9

  for (let attempt = 1; attempt <= 64; attempt++) {
    const candidate = (currentSeed + seedStep * attempt) >>> 0
    if (order(candidate).some((word, i) => word !== currentOrder[i])) return candidate
  }

  // A different order is impossible when every printable priority group has
  // at most one word. Retain the preview and any existing download.
  return currentSeed
}

export type PrintPaper = { title: string; sections: EnglishPrintSection[] }

export function reorderPrintSections(sections: EnglishPrintSection[], order: WordEntry[]) {
  const rank = new Map(order.map((word, i) => [word, i]))
  let num = 0
  return sections.map(section => ({
    ...section,
    questions: [...section.questions]
      .sort((a, b) => rank.get(a.word)! - rank.get(b.word)!)
      .map(q => ({ ...q, num: ++num })),
  }))
}

/** Shuffle the same questions and choices, keeping each vocabulary group together.
 * The longest section contains every printable word (E can be a subset). */
export function buildPrintPapers(title: string, sections: EnglishPrintSection[], count: number, seed: number): PrintPaper[] {
  if (!sections.length) return []
  const base = sections.reduce((a, b) => a.questions.length >= b.questions.length ? a : b)
  const groups = PRINT_VOCAB_TYPE_ORDER.map(type =>
    base.questions.filter(q => q.word.vocabType === type).map(q => q.word),
  )
  const papers = [sections]
  const seen = new Set([printQuestionOrder(sections)])
  const random = rng(seed)
  for (let attempt = 0; papers.length < count && attempt < 100; attempt++) {
    const order = groups.flatMap(group => shuffle(group, random() * 0x100000000))
    const candidate = reorderPrintSections(sections, order)
    const key = printQuestionOrder(candidate)
    if (seen.has(key)) continue
    seen.add(key)
    papers.push(candidate)
  }
  return papers.map((questions, i) => ({
    title: papers.length > 1 ? `${title} · ${String.fromCharCode(65 + i)} 卷` : title,
    sections: questions,
  }))
}
