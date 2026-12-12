import type { ChineseCharProfile } from '../types/chineseCharData'
import type { ChineseBookSlug } from '../utils/chinese-books'
import { getBookLessonPassages, getBookPinyinWriteWords } from '../utils/chinese-book-content'
import { localLessonKey } from '../utils/chinese-helpers'
import type { LessonCharGroup } from '../utils/g1b/types'
import { recitationQuestions } from './recitation'
import { specialKinds, type PracticeOrder } from './types'

export type SpecialKind = 'pinyin' | 'character' | 'word' | 'accumulation' | 'poem'

export interface SpecialQuestion {
  key: string
  unit: number
  lessonKey?: string
  kind: SpecialKind
  title: string
  before: string
  after: string
  answer: string
  hint?: string
  source?: string
}

export interface SpecialBankData {
  lessonGroups: readonly Pick<LessonCharGroup, 'lessonKey' | 'unit' | 'lessonTitle' | 'write' | 'writePinyin'>[]
  chars: readonly Pick<ChineseCharProfile, 'char' | 'pinyin' | 'pinyinAlt' | 'phrases'>[]
  previouslyTaught?: readonly string[]
}

// Rosie starts with 一下. The earlier 写字表 is in 人教版 一年级上册 (2024), p.108.
const firstSemester = '一二三上口耳目手日火田禾六七八十九王午下个去了子大人可叶东西竹马牙用几四小鸟是天女开关先云雨虫山水力男土木心尺本刀不少中五风立正工厂门卫月儿头里见在我左右和也又才爸妈比巴长公只多办石出来半你有牛羊爪白'

function learnedUnits(data: SpecialBankData): Map<string, number> {
  const learned = new Map<string, number>()
  for (const char of [...firstSemester, ...(data.previouslyTaught ?? [])]) learned.set(char, 0)
  for (const group of data.lessonGroups) {
    for (const char of group.write) {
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
  reading: string, clauses: string[],
) {
  const profileReading = profile && !profile.pinyinAlt.length ? profile.pinyin.trim().normalize('NFC') : undefined
  const expected = reading?.trim().normalize('NFC') || profileReading
  if (!expected) return null

  // A repeated character would display the answer in the same word (e.g. 妹妹).
  const oneOccurrence = (text: string) => text.includes(char) && text.indexOf(char) === text.lastIndexOf(char)
  const candidates = words.filter(({ word }) => word.length > 1 && oneOccurrence(word))
  const annotated = candidates.find(({ word, pinyin }) => {
    const syllables = pinyin.trim().normalize('NFC').split(/\s+/)
    return syllables.length === word.length &&
      syllables[word.indexOf(char)].toLowerCase() === expected.toLowerCase()
  })
  // A conflicting annotated example must not re-enter as an unannotated phrase.
  const fallback = !candidates.length && profileReading === expected
    ? profile?.phrases.find(word => /^[\u3400-\u9fff]{2,6}$/.test(word) && oneOccurrence(word))
    : undefined
  const phrase = annotated?.word ?? fallback
  if (!phrase) return null
  const text = clauses.find(clause =>
    clause.length <= 36 && clause.includes(phrase) && oneOccurrence(clause),
  ) ?? phrase
  const position = text.indexOf(char)
  return { before: text.slice(0, position), after: text.slice(position + 1), hint: expected }
}

export function buildSpecialBank(
  book: ChineseBookSlug, units: readonly number[], kinds: readonly SpecialKind[], data: SpecialBankData,
  order: PracticeOrder = 'lesson', lessonKeys?: readonly string[],
): SpecialQuestion[] {
  // A garden poem can supply the same blank through two selected kinds.
  const questions = new Map<string, SpecialQuestion>()
  const lessons = lessonKeys === undefined ? undefined : new Set(lessonKeys)
  for (const kind of specialKinds.filter(value => kinds.includes(value))) {
    for (const question of questionsForKind(book, units, kind, data, lessons)) {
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
  lessons?: ReadonlySet<string>,
): SpecialQuestion[] {
  const selected = new Set(units)
  if (kind === 'accumulation' || kind === 'poem') {
    const questions = recitationQuestions(book, selected, kind, learnedUnits(data))
    return lessons ? questions.filter(question => question.lessonKey && lessons.has(question.lessonKey)) : questions
  }

  const words = groupWords(getBookPinyinWriteWords(book))
  const profiles = new Map(data.chars.map(profile => [profile.char, profile]))
  const passages = new Map(getBookLessonPassages(book).map(p => [p.lessonKey, p.paragraphs]))
  const questions = new Map<string, SpecialQuestion>()
  for (const group of data.lessonGroups) {
    if (!selected.has(group.unit)) continue
    const localKey = localLessonKey(group.lessonKey)
    if (lessons && !lessons.has(localKey)) continue
    const lessonWords = words.get(localKey) ?? []
    const base = { kind, title: group.lessonTitle, unit: group.unit, lessonKey: localKey, before: '', after: '' }
    if (kind === 'word') {
      for (const { word, pinyin } of lessonWords) {
        if (!/^[\u3400-\u9fff]{2,8}$/.test(word)) continue
        const key = [book, kind, word].join(':')
        if (!questions.has(key)) questions.set(key, { ...base, key, answer: word, hint: pinyin })
      }
      continue
    }

    const clauses = kind === 'pinyin'
      ? (passages.get(localKey) ?? []).flatMap(p => p.split(/[，。；！？」：“”\s]+/))
      : []
    for (const [index, char] of group.write.entries()) {
      const key = [book, kind, char].join(':')
      if (questions.has(key)) continue
      if (kind === 'character') {
        const reading = group.writePinyin[index]
        const prompt = pinyinPrompt(char, lessonWords, profiles.get(char), reading, [])
        questions.set(key, { ...base, key, answer: char, hint: reading, ...prompt })
      } else {
        const prompt = pinyinPrompt(char, lessonWords, profiles.get(char), group.writePinyin[index], clauses)
        if (prompt) questions.set(key, { ...base, ...prompt, key, answer: char })
      }
    }
  }
  return [...questions.values()]
}
