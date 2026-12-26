import type { ChineseCharProfile, ChineseLessonRow } from '../types/chineseCharData'
import type { LessonCharGroup, PoemEntry } from './g1b/types'
import type { ChineseBookSlug } from './chinese-books'
import { getBookAccumulation, getBookPinyinWriteWords, getBookPoems, isTextHeld } from './chinese-book-content'
import { readingContext } from './chinese-character-reading'
import type { ChineseUnitEntry } from './g1b/types'
import {
  accumulationLessonKey,
  availableAccumulationItems,
  buildAccumulationQuizItems,
  type AccumulationQuizItem,
} from './chinese-accumulation-helpers'
import {
  buildLessonPhraseItems,
  type PhraseQuizItem,
} from './chinese-phrase-helpers'
import { getLessonPassage } from './chinese-lesson-passage-helpers'
import { charKey, lessonKeysMatch, localLessonKey, type CharTrack } from './chinese-helpers'
import { buildLessonDisplayMap, sortLessonsPedagogically } from './chinese-lesson-display'
import {
  buildPassageQuizItems,
  type PassageQuizItem,
} from './chinese-passage-quiz-helpers'
import {
  buildPinyinWriteItems,
  type PinyinWriteQuizItem,
} from './chinese-pinyin-write-helpers'

export type { PassageQuizItem } from './chinese-passage-quiz-helpers'

export type CharQuizType =
  | 'recognize'
  | 'stroke'
  | 'phrase'
  | 'blank'
  | 'passage'
  | 'pinyin-write'

export const ALL_CHAR_QUIZ_TYPES: CharQuizType[] = [
  'recognize',
  'stroke',
  'phrase',
  'blank',
  'passage',
  'pinyin-write',
]

export const CLOUD_REWARDS = {
  char: 1,
  stroke: 2,
  phrase: 1,
  poem: 5,
  accumulation: 3,
  blank: 1,
  pinyinWrite: 2,
} as const

function charClouds(questions: CharPracticeQuestion[]) {
  return questions.reduce((sum, q) => sum + (q.kind === 'stroke' ? CLOUD_REWARDS.stroke : CLOUD_REWARDS.char), 0)
}

export type PracticePhase =
  | 'cards'
  | 'chars'
  | 'phrases'
  | 'poems'
  | 'accumulation'
  | 'blank'
  | 'passage'
  | 'pinyin-write'
  | 'done'

export type PassageStep = 'read' | 'blank'

export interface ReadingLessonPlan {
  lessonKey: string
  lessonTitle: string
  blankItems: PassageQuizItem[]
}

export interface UnitOption {
  unit: number
  title: string
}

export interface FilteredLesson {
  lesson: ChineseLessonRow
  group: LessonCharGroup
}

/** 单练限定本课的一张字表，可进一步点选其中几个字。 */
export type CharPracticeFocus = { track: CharTrack; chars?: string }

export interface CharCardItem {
  char: string
  charKey: string
  pinyin: string
  lessonKey: string
  lessonTitle: string
  unit: number
  /** 单元内课序（含园地） */
  unitLessonNo: number | null
  /** 全册正课编号 */
  bookLessonNo: number | null
  isRecognize: boolean
  isWrite: boolean
}

export interface LessonContentBlock {
  lessonKey: string
  lessonTitle: string
  lessonLabel: string
  unitLessonNo: number | null
  bookLessonNo: number | null
  unit: number
  recognize: string[]
  write: string[]
  phrases: string[]
  pinyinWriteWords: string[]
  poems: PoemEntry[]
  accumulationLabels: string[]
  hasPassage: boolean
}

export type CharPracticeQuestion =
  | {
      kind: 'recognize'
      id: string
      char: string
      charKey: string
      pinyin: string
      phrases: string[]
      alternatives: string[]
      readingSource: '识字表' | '写字表'
      lessonTitle: string
    }
  | {
      kind: 'stroke'
      id: string
      char: string
      charKey: string
      lessonTitle: string
    }
  | {
      kind: 'phrase-char'
      id: string
      item: PhraseQuizItem
    }

export interface PracticeSessionPlan {
  cards: CharCardItem[]
  charQuestions: CharPracticeQuestion[]
  phraseItems: PhraseQuizItem[]
  poems: PoemEntry[]
  accumulationItems: AccumulationQuizItem[]
  blankItems: PassageQuizItem[]
  readingLessons: ReadingLessonPlan[]
  pinyinWriteItems: PinyinWriteQuizItem[]
  possibleClouds: number
}

export function getUnitOptions(units: ChineseUnitEntry[]): UnitOption[] {
  return units.map((u) => ({ unit: u.unit, title: u.title }))
}

export function getLessonsForUnits(
  lessons: ChineseLessonRow[],
  selUnits: Set<number>,
): ChineseLessonRow[] {
  const filtered =
    selUnits.size > 0 ? lessons.filter((l) => selUnits.has(l.unit)) : lessons
  return sortLessonsPedagogically(filtered)
}

export function filterLessons(
  lessons: ChineseLessonRow[],
  lessonGroups: LessonCharGroup[],
  selUnits: Set<number>,
  selLessons: Set<string>,
  bookSlug?: ChineseBookSlug,
): FilteredLesson[] {
  const groupMap = new Map(lessonGroups.map((g) => [g.lessonKey, g]))
  return sortLessonsPedagogically(lessons)
    .filter((l) => {
      if (selUnits.size > 0 && !selUnits.has(l.unit)) return false
      if (
        selLessons.size > 0 &&
        ![...selLessons].some((key) => lessonKeysMatch(l.lessonKey, key, bookSlug))
      ) {
        return false
      }
      return true
    })
    .map((lesson) => {
      const group = groupMap.get(lesson.lessonKey)
      return group ? { lesson, group } : null
    })
    .filter((x): x is FilteredLesson => x !== null)
}

function poemMatchesLesson(poem: PoemEntry, lesson: ChineseLessonRow): boolean {
  if (poem.unit !== lesson.unit) return false
  if (poem.source === 'garden') {
    return lesson.lessonKind === 'garden'
  }
  return lesson.lesson === poem.lesson
}

function poemsForLessons(filtered: FilteredLesson[], bookSlug: ChineseBookSlug = 'g1b'): PoemEntry[] {
  const poems = getBookPoems(bookSlug, filtered[0]?.lesson.reviewHolds)
  const seen = new Set<string>()
  const out: PoemEntry[] = []
  for (const poem of poems) {
    if (seen.has(poem.id)) continue
    if (filtered.some(({ lesson }) => poemMatchesLesson(poem, lesson))) {
      seen.add(poem.id)
      out.push(poem)
    }
  }
  return out
}

function accumulationLabelsForLesson(lesson: ChineseLessonRow, bookSlug: ChineseBookSlug): string[] {
  const labels: string[] = []
  for (const block of getBookAccumulation(bookSlug)) {
    if (accumulationLessonKey(block) !== localLessonKey(lesson.lessonKey)) continue
    for (const item of availableAccumulationItems(block, lesson.reviewHolds)) {
      labels.push(item.answer ? `${item.text}——${item.answer}` : item.text)
    }
  }
  return labels
}

export function buildLessonContentBlocks(
  filtered: FilteredLesson[],
  charByKey: Map<string, ChineseCharProfile>,
  allLessons: ChineseLessonRow[],
  bookSlug: ChineseBookSlug = 'g1b',
): LessonContentBlock[] {
  const displayMap = buildLessonDisplayMap(allLessons)
  return filtered.map(({ lesson, group }) => {
    const phraseItems = buildLessonPhraseItems(lesson, group, charByKey, bookSlug)
    const pinyinWriteWords = buildPinyinWriteItems([{ lesson, group }], allLessons, bookSlug).map(
      (w) => w.word,
    )
    const poems = poemsForLessons([{ lesson, group }], bookSlug)
    const passage = getLessonPassage(lesson.lessonKey, bookSlug)
    const display = displayMap.get(lesson.lessonKey)
    return {
      lessonKey: lesson.lessonKey,
      lessonTitle: lesson.lessonTitle,
      lessonLabel: display?.label ?? lesson.lessonTitle,
      unitLessonNo: display?.unitLessonNo ?? null,
      bookLessonNo: display?.bookLessonNo ?? null,
      unit: lesson.unit,
      recognize: group.recognize,
      write: group.write,
      phrases: phraseItems.map((p) => p.phrase),
      pinyinWriteWords,
      poems,
      accumulationLabels: accumulationLabelsForLesson(lesson, bookSlug),
      hasPassage: Boolean(passage?.paragraphs.length),
    }
  })
}

export function buildCharCardItems(
  filtered: FilteredLesson[],
  allLessons: ChineseLessonRow[],
  bookSlug = 'g1b',
): CharCardItem[] {
  const items: CharCardItem[] = []
  const seen = new Map<string, CharCardItem>()
  const displayMap = buildLessonDisplayMap(allLessons)

  for (const { lesson, group } of filtered) {
    const display = displayMap.get(lesson.lessonKey)
    const push = (ch: string, pinyin: string, track: 'recognize' | 'write') => {
      const key = charKey(ch, bookSlug)
      // 「乐」在同一课的认、写分别为 yuè、lè，不能按字直接合并。
      const dedupe = `${key}::${lesson.lessonKey}::${pinyin}`
      const existing = seen.get(dedupe)
      if (existing) {
        if (track === 'recognize') existing.isRecognize = true
        if (track === 'write') existing.isWrite = true
        return
      }
      const card = {
        char: ch,
        charKey: key,
        pinyin,
        lessonKey: lesson.lessonKey,
        lessonTitle: lesson.lessonTitle,
        unit: lesson.unit,
        unitLessonNo: display?.unitLessonNo ?? null,
        bookLessonNo: display?.bookLessonNo ?? null,
        isRecognize: track === 'recognize',
        isWrite: track === 'write',
      }
      seen.set(dedupe, card)
      items.push(card)
    }

    group.recognize.forEach((ch, i) => push(ch, group.recognizePinyin[i] ?? '', 'recognize'))
    group.write.forEach((ch, i) => push(ch, group.writePinyin[i] ?? '', 'write'))
  }

  return items
}

function buildPhraseCharQuestion(
  char: string,
  lessonKey: string,
  items: PhraseQuizItem[],
): PhraseQuizItem | undefined {
  return items.find((item) => item.lessonKey === lessonKey && item.answer === char)
}

export function buildCharPracticeQuestions(
  filtered: FilteredLesson[],
  charByKey: Map<string, ChineseCharProfile>,
  quizTypes: Set<CharQuizType>,
  allLessons: ChineseLessonRow[],
  bookSlug: ChineseBookSlug = 'g1b',
  cards = buildCharCardItems(filtered, allLessons, bookSlug),
): CharPracticeQuestion[] {
  const questions: CharPracticeQuestion[] = []
  const phraseItems = quizTypes.has('phrase') ? filtered.flatMap(({ lesson, group }) =>
    buildLessonPhraseItems(lesson, group, charByKey, bookSlug),
  ) : []

  const holds = filtered[0]?.lesson.reviewHolds ?? filtered[0]?.group.reviewHolds ?? allLessons[0]?.reviewHolds
  const words = getBookPinyinWriteWords(bookSlug, holds, 'reading')
  for (const card of cards) {
    if (quizTypes.has('recognize') && card.pinyin) {
      const key = localLessonKey(card.lessonKey)
      const context = readingContext(
        card.char, card.pinyin, charByKey.get(card.charKey), words.filter(w => w.lessonKey === key),
        word => !isTextHeld(holds, key, word),
      )
      questions.push({
        kind: 'recognize',
        id: `${card.lessonKey}::${card.charKey}::recognize::${card.pinyin}`,
        char: card.char,
        charKey: card.charKey,
        pinyin: card.pinyin,
        phrases: context.phrases,
        alternatives: context.alternatives,
        readingSource: card.isRecognize ? '识字表' : '写字表',
        lessonTitle: card.lessonTitle,
      })
    }
    if (quizTypes.has('stroke') && card.isWrite) {
      questions.push({
        kind: 'stroke',
        id: `${card.lessonKey}::${card.charKey}::stroke`,
        char: card.char,
        charKey: card.charKey,
        lessonTitle: card.lessonTitle,
      })
    }
    if (quizTypes.has('phrase')) {
      const phraseItem = buildPhraseCharQuestion(card.char, card.lessonKey, phraseItems)
      if (phraseItem && !questions.some(q => q.kind === 'phrase-char' && q.item.id === phraseItem.id)) {
        questions.push({
          kind: 'phrase-char',
          id: `${card.lessonKey}::${card.charKey}::phrase-char`,
          item: phraseItem,
        })
      }
    }
  }

  return questions
}

export function buildReadingLessons(
  filtered: FilteredLesson[],
  charByKey: Map<string, ChineseCharProfile>,
  bookSlug: ChineseBookSlug = 'g1b',
): ReadingLessonPlan[] {
  const allBlanks = buildPassageQuizItems(filtered, charByKey, bookSlug)
  const byLesson = new Map<string, PassageQuizItem[]>()
  for (const item of allBlanks) {
    const list = byLesson.get(item.lessonKey) ?? []
    list.push(item)
    byLesson.set(item.lessonKey, list)
  }

  const out: ReadingLessonPlan[] = []
  for (const { lesson } of filtered) {
    const passage = getLessonPassage(lesson.lessonKey, bookSlug)
    if (!passage?.paragraphs.length) continue
    out.push({
      lessonKey: lesson.lessonKey,
      lessonTitle: lesson.lessonTitle,
      blankItems: byLesson.get(lesson.lessonKey) ?? [],
    })
  }
  return out
}

export function buildPracticeSessionPlan(
  filtered: FilteredLesson[],
  charByKey: Map<string, ChineseCharProfile>,
  quizTypes: Set<CharQuizType>,
  allLessons: ChineseLessonRow[],
  bookSlug: ChineseBookSlug = 'g1b',
  teacherOnly = false,
  focus?: CharPracticeFocus,
): PracticeSessionPlan {
  const cards = buildCharCardItems(filtered, allLessons, bookSlug)
  if (focus) {
    const recognize = focus.track === 'recognize'
    const selected = cards.filter(card =>
      (recognize ? card.isRecognize : card.isWrite) &&
      (focus.chars === undefined || focus.chars.includes(card.char)),
    )
    const charQuestions = buildCharPracticeQuestions(
      filtered, charByKey, new Set<CharQuizType>([recognize ? 'recognize' : 'stroke']), allLessons, bookSlug, selected,
    )
    return {
      cards: selected, charQuestions, possibleClouds: charClouds(charQuestions),
      phraseItems: [], poems: [], accumulationItems: [], blankItems: [], readingLessons: [], pinyinWriteItems: [],
    }
  }
  const charQuestions = buildCharPracticeQuestions(filtered, charByKey, quizTypes, allLessons, bookSlug, cards)
  const phraseItems = filtered.flatMap(({ lesson, group }) =>
    buildLessonPhraseItems(lesson, group, charByKey, bookSlug),
  )
  const poems = poemsForLessons(filtered, bookSlug)
  const lessonKeys = new Set(filtered.map((f) => localLessonKey(f.lesson.lessonKey)))
  const accumulationItems = buildAccumulationQuizItems(
    getBookAccumulation(bookSlug), undefined, filtered[0]?.lesson.reviewHolds,
  ).filter((item) =>
    lessonKeys.has(accumulationLessonKey(item)),
  )
  const wantPassage = quizTypes.has('passage')
  const wantBlank = quizTypes.has('blank') && !wantPassage

  const readingLessons = wantPassage
    ? buildReadingLessons(filtered, charByKey, bookSlug)
    : []
  const blankItems = wantBlank
    ? buildPassageQuizItems(filtered, charByKey, bookSlug)
    : []

  const pinyinWriteItems = quizTypes.has('pinyin-write')
    ? buildPinyinWriteItems(filtered, allLessons, bookSlug, teacherOnly)
    : []

  const blankQuestionCount = wantPassage
    ? readingLessons.reduce((n, l) => n + l.blankItems.length, 0)
    : blankItems.length

  const possibleClouds =
    charClouds(charQuestions) +
    phraseItems.length * CLOUD_REWARDS.phrase +
    blankQuestionCount * CLOUD_REWARDS.blank +
    pinyinWriteItems.length * CLOUD_REWARDS.pinyinWrite

  return {
    cards,
    charQuestions,
    phraseItems,
    poems,
    accumulationItems,
    blankItems,
    readingLessons,
    pinyinWriteItems,
    possibleClouds,
  }
}

export function normalizeQuizTypes(types: Set<CharQuizType>): Set<CharQuizType> {
  const next = new Set(types)
  if (next.has('passage')) next.delete('blank')
  return next
}

export function parseQuizTypesParam(raw: string | null): Set<CharQuizType> {
  if (!raw) return normalizeQuizTypes(new Set(ALL_CHAR_QUIZ_TYPES))
  const parts = raw.split(',').filter(Boolean) as CharQuizType[]
  const valid = parts.filter((p) => ALL_CHAR_QUIZ_TYPES.includes(p))
  return normalizeQuizTypes(
    valid.length > 0 ? new Set(valid) : new Set(ALL_CHAR_QUIZ_TYPES),
  )
}

export function serializeQuizTypes(types: Set<CharQuizType>): string {
  return ALL_CHAR_QUIZ_TYPES.filter((t) => types.has(t)).join(',')
}
