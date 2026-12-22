import type { ChineseCharProfile } from '../types/chineseCharData'
import { dailyWordScope } from '../final-review/dailyScope'
import type { ChineseBookSlug } from '../utils/chinese-books'
import { getBookLessonPassages, getBookPinyinWriteWords, getBookPoems, isCharHeld, isDictationHeld, isTextHeld } from '../utils/chinese-book-content'
import { localLessonKey } from '../utils/chinese-helpers'
import { passageReadingAt, readingPhrases } from '../utils/chinese-character-reading'
import type { LessonCharGroup } from '../utils/g1b/types'
import { recitationQuestions } from './recitation'
import { characterChoicePool, type ChoicePool, type CharacterChoice } from './characterChoices'
import { specialKinds, specialKindsForBook, type PracticeOrder, type RecitationTarget, type SpecialProgress } from './types'

export type SpecialKind = 'pinyin' | 'character' | 'radical' | 'stroke-order' | 'word' | 'extension' | 'accumulation' | 'poem'

// 二上教材词和老师词取并集。旧题号保持不变，拆分后仍能匹配已交题目。
const g2aWords = getBookPinyinWriteWords('g2a')
const requiredWords = new Set(g2aWords.filter(w => w.source).map(w => w.word))
const extensionWords = new Set(g2aWords.filter(w => !w.source && !requiredWords.has(w.word)).map(w => w.word))

export function specialWordKind(book: string, word: string) {
  return book === 'g2a' && extensionWords.has(word) ? 'extension' : 'word'
}

export interface SpecialQuestion {
  key: string
  unit: number
  lessonKey?: string
  kind: SpecialKind
  title: string
  before: string
  after: string
  answer: string
  /** For choices, answer is the target character. Only the server stores the pool. */
  choicePool?: ChoicePool
  choice?: CharacterChoice
  /** Original text when the blank also contains punctuation or spaces. */
  answerText?: string
  hint?: string
  idiom?: { meaning: string; pinyin: string; showInitial?: boolean }
  /** 零起始选写字位。诗文截至当前单元，二上词语截至本册期末。 */
  unlearned?: number[]
  source?: string
}

export interface SpecialBankData {
  holds?: readonly string[]
  lessonGroups: readonly Pick<LessonCharGroup, 'lessonKey' | 'unit' | 'lessonTitle' | 'write' | 'writePinyin'>[]
  chars: readonly (Pick<ChineseCharProfile, 'char' | 'pinyin' | 'pinyinAlt' | 'phrases'> &
    Partial<Pick<ChineseCharProfile, 'radical' | 'strokeCount'>>)[]
  previouslyTaught?: readonly string[]
}

/** A shared garden blank counts only under the kind that won deduplication in this scope. */
export function specialProgress(bank: readonly SpecialQuestion[], completedIndexes: readonly number[]): SpecialProgress {
  const completed = new Set(completedIndexes)
  const byKind: NonNullable<SpecialProgress['byKind']> = {}
  bank.forEach(({ kind }, index) => {
    const count = byKind[kind] ??= { completed: 0, total: 0 }
    count.total++
    if (completed.has(index)) count.completed++
  })
  return { completed: completed.size, total: bank.length, byKind }
}

/** 待答快照也须按原题的课次和完整提示复核，不能只比对跨课复用的题号。 */
export function specialQuestionHeld(question: SpecialQuestion, holds?: readonly string[]) {
  if (!holds?.length) return false
  const lesson = question.lessonKey
  if (!lesson) return true
  if (question.kind === 'radical' || question.kind === 'stroke-order') {
    return isCharHeld(holds, lesson, question.answer)
  }
  const text = question.before + (question.answerText ?? question.answer) + question.after
  if (question.kind === 'poem' || question.kind === 'accumulation') {
    return isTextHeld(holds, lesson, text) ||
      holds.some(key => key.startsWith('poem:') && question.key.includes(`:blank:${key.slice(5)}:`))
  }
  return isDictationHeld(holds, lesson, text) || [...text].some(char => isCharHeld(holds, lesson, char))
}

// Rosie starts with 一下. The earlier 写字表 is in 人教版 一年级上册 (2024), p.108.
const firstSemester = '一二三上口耳目手日火田禾六七八十九王午下个去了子大人可叶东西竹马牙用几四小鸟是天女开关先云雨虫山水力男土木心尺本刀不少中五风立正工厂门卫月儿头里见在我左右和也又才爸妈比巴长公只多办石出来半你有牛羊爪白'

function learnedUnits(data: SpecialBankData): Map<string, number> {
  const learned = new Map<string, number>()
  for (const char of [...firstSemester, ...(data.previouslyTaught ?? [])]) learned.set(char, 0)
  for (const group of data.lessonGroups) {
    for (const char of group.write) {
      if (isCharHeld(data.holds, group.lessonKey, char)) continue
      learned.set(char, Math.min(learned.get(char) ?? Infinity, group.unit))
    }
  }
  return learned
}

interface WordModel {
  word: string
  pinyin: string
  lessonKey: string
}

function groupWords(words: WordModel[]): Map<string, WordModel[]> {
  const byLesson = new Map<string, WordModel[]>()
  for (const word of words) {
    const list = byLesson.get(word.lessonKey)
    if (list) list.push(word)
    else byLesson.set(word.lessonKey, [word])
  }
  return byLesson
}

function pinyinPrompt(
  char: string, words: WordModel[], profile: SpecialBankData['chars'][number] | undefined,
  reading: string, clauses: string[], allowed: (text: string) => boolean,
) {
  const expected = reading?.trim().normalize('NFC')
  if (!expected) return null

  // A repeated character would display the answer in the same word (e.g. 妹妹).
  const oneOccurrence = (text: string) => text.includes(char) && text.indexOf(char) === text.lastIndexOf(char)
  const candidates = words.filter(({ word }) => word.length > 1 && oneOccurrence(word))
  // Never reuse a conflicting lesson word as an unannotated fallback. When the
  // lesson has no candidates, only allow independently matched phrase readings.
  const matches = readingPhrases(char, expected, profile?.phrases, candidates, allowed)
  const phrase = candidates.length
    ? candidates.find(({ word }) => matches.includes(word))?.word
    : matches.find(word => profile?.phrases.includes(word) || clauses.some(clause => clause.includes(word)))
  if (!phrase) return null
  const text = clauses.find(clause =>
    clause.length <= 36 && clause.includes(phrase) && oneOccurrence(clause) &&
    passageReadingAt(clause, clause.indexOf(char), words, [expected], [], allowed).pinyin === expected,
  ) ?? phrase
  const position = text.indexOf(char)
  return { before: text.slice(0, position), after: text.slice(position + 1), hint: expected }
}

export function buildSpecialBank(
  book: ChineseBookSlug, units: readonly number[], kinds: readonly SpecialKind[], data: SpecialBankData,
  order: PracticeOrder = 'lesson', lessonKeys?: readonly string[], recitation?: RecitationTarget,
): SpecialQuestion[] {
  // A garden poem can supply the same blank through two selected kinds.
  const questions = new Map<string, SpecialQuestion>()
  const lessons = lessonKeys === undefined ? undefined : new Set(lessonKeys)
  for (const kind of specialKindsForBook(book).filter(value => kinds.includes(value))) {
    if (recitation && kind !== ('poemId' in recitation ? 'poem' : 'accumulation')) continue
    for (const question of questionsForKind(book, units, kind, data, lessons, recitation)) {
      if (!questions.has(question.key)) questions.set(question.key, question)
    }
  }
  const lessonOrder = new Map(data.lessonGroups.map((group, index) =>
    [localLessonKey(group.lessonKey), index] as const))
  const rank = (q: SpecialQuestion) => lessonOrder.get(q.lessonKey ?? '') ?? Number.MAX_SAFE_INTEGER
  return [...questions.values()].sort((a, b) => {
    const lesson = a.unit - b.unit || rank(a) - rank(b)
    const kind = specialKinds.indexOf(a.kind) - specialKinds.indexOf(b.kind)
    return order === 'lesson' ? lesson || kind : kind || lesson
  })
}

function questionsForKind(
  book: ChineseBookSlug, units: readonly number[], kind: SpecialKind, data: SpecialBankData,
  lessons?: ReadonlySet<string>, recitation?: RecitationTarget,
): SpecialQuestion[] {
  const selected = new Set(units)
  if (kind === 'accumulation' || kind === 'poem') {
    const questions = recitationQuestions(book, selected, kind, learnedUnits(data), data.holds, recitation)
    return lessons ? questions.filter(question => question.lessonKey && lessons.has(question.lessonKey)) : questions
  }

  const words = groupWords(getBookPinyinWriteWords(book, data.holds))
  const profiles = new Map(data.chars.map(profile => [profile.char, profile]))
  const heldPoemLessons = new Set(getBookPoems(book)
    .filter(p => p.source === 'lesson' && data.holds?.includes('poem:' + p.id))
    .map(p => `u${p.unit}-l${p.lesson}`))
  const passages = new Map(getBookLessonPassages(book)
    .filter(p => !heldPoemLessons.has(p.lessonKey))
    .map(p => [p.lessonKey, p.paragraphs]))
  const questions = new Map<string, SpecialQuestion>()
  for (const group of data.lessonGroups) {
    if (!selected.has(group.unit)) continue
    const localKey = localLessonKey(group.lessonKey)
    if (lessons && !lessons.has(localKey)) continue
    const allowed = (text: string) => !isDictationHeld(data.holds, localKey, text)
    const lessonWords = (words.get(localKey) ?? []).filter(({ word }) => allowed(word))
    const base = { kind, title: group.lessonTitle, unit: group.unit, lessonKey: localKey, before: '', after: '' }
    if (kind === 'word' || kind === 'extension') {
      for (const { word, pinyin } of lessonWords) {
        if (specialWordKind(book, word) !== kind) continue
        if (!/^[\u3400-\u9fff]{2,8}$/.test(word)) continue
        const key = [book, 'word', word].join(':')
        if (questions.has(key)) continue
        const outside = book === 'g2a' ? dailyWordScope(word, 0).outside : ''
        questions.set(key, {
          ...base, key, answer: word, hint: pinyin,
          ...(outside && { unlearned: [...word].flatMap((char, i) => outside.includes(char) ? [i] : []) }),
        })
      }
      continue
    }

    const clauses = kind === 'pinyin'
      ? (passages.get(localKey) ?? []).flatMap(p => p.split(/[，。；！？」：“”\s]+/)).filter(allowed)
      : []
    for (const [index, char] of group.write.entries()) {
      if (isCharHeld(data.holds, localKey, char)) continue
      const key = [book, kind, char].join(':')
      if (questions.has(key)) continue
      if (kind === 'radical' || kind === 'stroke-order') {
        const choicePool = characterChoicePool(kind, char, profiles.get(char))
        if (choicePool) questions.set(key, { ...base, key, answer: char, choicePool })
      } else if (kind === 'character') {
        const reading = group.writePinyin[index]
        const prompt = pinyinPrompt(char, lessonWords, profiles.get(char), reading, [], allowed)
        questions.set(key, { ...base, key, answer: char, hint: reading, ...prompt })
      } else {
        const prompt = pinyinPrompt(char, lessonWords, profiles.get(char), group.writePinyin[index], clauses, allowed)
        if (prompt) questions.set(key, { ...base, ...prompt, key, answer: char })
      }
    }
  }
  return [...questions.values()]
}
