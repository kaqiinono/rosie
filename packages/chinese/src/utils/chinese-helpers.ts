import type { LessonCharGroup } from './g1b/types'
import type { ChineseCharProfile, ChineseLessonRow } from '../types/chineseCharData'
import type { CharMasteryMap } from '../hooks/useCharMastery'
import type { ChineseWeeklyPlanDay } from './chineseWeeklyPlan'
import { ensureStageInit, isGraduated } from '@rosie/core'
import { readingContext, knownReadings } from './chinese-character-reading'
import { getLessonReadingWords, isTextHeld } from './chinese-book-content'

export type CharTrack = 'recognize' | 'write'

export const CHINESE_REVIEW_LIMITS = {
  recognize: 3,
  write: 2,
} as const

/** book slug: g1a = 一年级上册, g1b = 一年级下册, g2a = 二年级上册, … */
export function bookSlug(grade: number, semester: '上' | '下'): string {
  return `g${grade}${semester === '上' ? 'a' : 'b'}`
}

export function parseBookSlug(slug: string): { grade: number; semester: '上' | '下' } | null {
  const m = /^g(\d+)([ab])$/.exec(slug)
  if (!m) return null
  return { grade: Number(m[1]), semester: m[2] === 'a' ? '上' : '下' }
}

/** DB/runtime char_key; g1b legacy rows use unprefixed single-char keys. */
export function charKey(char: string, slug = 'g1b'): string {
  if (slug === 'g1b') return char
  return `${slug}::${char}`
}

/** All char_key forms that may appear in DB or runtime for one character in a book. */
export function charKeyLookupAliases(charOrKey: string, slug = 'g1b'): string[] {
  const ch = charFromKey(charOrKey)
  const canonical = charKey(ch, slug)
  const keys = new Set([charOrKey, canonical, ch])
  if (slug === 'g1b') {
    keys.add(`g1b::${ch}`)
    keys.add(`g1-下::${ch}`)
  }
  return [...keys]
}

export function buildCharProfileMap(
  entries: ChineseCharProfile[],
  slug: string,
): Map<string, ChineseCharProfile> {
  const map = new Map<string, ChineseCharProfile>()
  for (const entry of entries) {
    for (const alias of charKeyLookupAliases(entry.charKey, slug)) {
      if (!map.has(alias)) map.set(alias, entry)
    }
  }
  return map
}

/** DB primary key for chinese_lessons; g1b legacy rows use unprefixed keys. */
export function lessonKey(localKey: string, slug = 'g1b'): string {
  if (slug === 'g1b') return localKey
  return `${slug}::${localKey}`
}

export function localLessonKey(lessonKeyValue: string): string {
  const idx = lessonKeyValue.indexOf('::')
  return idx >= 0 ? lessonKeyValue.slice(idx + 2) : lessonKeyValue
}

/** Match DB lesson_key against URL/query local key (g1b unprefixed, g2a+ prefixed). */
export function lessonKeysMatch(
  storedKey: string,
  queryKey: string,
  bookSlug?: string,
): boolean {
  if (storedKey === queryKey) return true
  if (!bookSlug) return localLessonKey(storedKey) === localLessonKey(queryKey)
  return storedKey === lessonKey(localLessonKey(queryKey), bookSlug)
}

export function getLessonGroup(
  lessonGroups: LessonCharGroup[],
  lessonKeyOrLocal: string,
  bookSlug?: string,
): LessonCharGroup | undefined {
  return lessonGroups.find((g) => lessonKeysMatch(g.lessonKey, lessonKeyOrLocal, bookSlug))
}

export function findLessonRow(
  lessons: ChineseLessonRow[],
  lessonKeyOrLocal: string,
  bookSlug?: string,
): ChineseLessonRow | undefined {
  return lessons.find((l) => lessonKeysMatch(l.lessonKey, lessonKeyOrLocal, bookSlug))
}

export function masteryKey(charKeyValue: string, track: CharTrack): string {
  return `${charKeyValue}::${track}`
}

export function parseMasteryKey(mapKey: string): { charKey: string; track: CharTrack } | null {
  const idx = mapKey.lastIndexOf('::')
  if (idx < 0) return null
  const track = mapKey.slice(idx + 2)
  if (track !== 'recognize' && track !== 'write') return null
  return { charKey: mapKey.slice(0, idx), track }
}

/** Map legacy g1b:: / g1-下:: mastery keys onto canonical unprefixed keys. */
export function normalizeMasteryMapForBook(map: CharMasteryMap, slug: string): CharMasteryMap {
  const next: CharMasteryMap = { ...map }
  for (const [k, v] of Object.entries(map)) {
    const parsed = parseMasteryKey(k)
    if (!parsed) continue
    const canonical = masteryKey(charKey(charFromKey(parsed.charKey), slug), parsed.track)
    if (canonical !== k && !next[canonical]) next[canonical] = v
  }
  return next
}

/** Stable uint32 hash for deterministic shuffle seeds (avoids float overflow → 0). */
export function hashSeed(input: string, salt = 0): number {
  let s = salt >>> 0
  for (let i = 0; i < input.length; i++) {
    s = (Math.imul(s, 31) + input.charCodeAt(i)) >>> 0
  }
  return s
}

export function shuffle<T>(arr: T[], seed?: number): T[] {
  const a = [...arr]
  let s = (seed ?? Date.now()) >>> 0
  const rng = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 0x100000000
  }
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = a[i]
    a[i] = a[j]
    a[j] = tmp
  }
  return a
}

export function getLessonPinyin(
  lessonGroups: LessonCharGroup[],
  lessonKey: string,
  ch: string,
  track: CharTrack,
): string | undefined {
  const group = getLessonGroup(lessonGroups, lessonKey)
  if (!group) return undefined
  const chars = track === 'recognize' ? group.recognize : group.write
  const pinyins = track === 'recognize' ? group.recognizePinyin : group.writePinyin
  const idx = chars.indexOf(ch)
  return idx >= 0 ? pinyins[idx] : undefined
}

/** 同一个字的其他合法读音不作为错误答案；小题库用不同的音补足。 */
export function buildPinyinOptions(
  item: { char: string; pinyin: string; alternatives?: string[] }, pool: string[], seed: number,
): string[] {
  const normalize = (py: string) => py.trim().normalize('NFC').toLowerCase()
  const excluded = new Set([item.pinyin, ...knownReadings(item.char), ...(item.alternatives ?? [])].map(normalize))
  const choices = new Set([...shuffle(pool, seed), 'mā', 'yú', 'niǎo', 'hǎi', 'tiān', 'shuǐ', 'huā'].map(normalize))
  const distractors = [...choices].filter(p => p && !excluded.has(p)).slice(0, 3)
  return shuffle([item.pinyin, ...distractors], seed + 1)
}

export function findCharProfile(
  charByKey: Map<string, ChineseCharProfile>,
  ch: string,
  charKeyValue?: string,
): ChineseCharProfile | undefined {
  if (charKeyValue) return charByKey.get(charKeyValue)
  return [...charByKey.values()].find((e) => e.char === ch)
}

export function charFromKey(key: string): string {
  const parts = key.split('::')
  return parts[parts.length - 1] ?? key
}

export interface DayQuizItem {
  char: string
  pinyin: string
  charKey: string
  phrases: string[]
  alternatives: string[]
  canQuiz: boolean
  track: CharTrack
  lessonKey: string
  lessonTitle: string
  isReview?: boolean
}

/** Chars due for spaced repetition today (excluding graduated and today's new keys). */
export function getDueReviewCharKeys(
  masteryMap: CharMasteryMap,
  track: CharTrack,
  today: string,
  options?: { excludeKeys?: Set<string>; limit?: number },
): string[] {
  const exclude = options?.excludeKeys ?? new Set<string>()
  const limit = options?.limit ?? CHINESE_REVIEW_LIMITS[track]
  const due: { charKey: string; overdueDays: number; stage: number }[] = []

  for (const [mapKey, m] of Object.entries(masteryMap)) {
    const parsed = parseMasteryKey(mapKey)
    if (!parsed || parsed.track !== track) continue
    if (exclude.has(parsed.charKey)) continue
    if (!m || isGraduated(m)) continue
    const init = ensureStageInit(m, today)
    const reviewDate = init.nextReviewDate ?? today
    if (reviewDate > today) continue
    const overdueDays = Math.max(
      0,
      Math.floor((Date.parse(today) - Date.parse(reviewDate)) / 86400000),
    )
    due.push({ charKey: parsed.charKey, overdueDays, stage: init.stage ?? 0 })
  }

  return due
    .sort((a, b) => b.overdueDays - a.overdueDays || a.stage - b.stage)
    .slice(0, limit)
    .map((d) => d.charKey)
}

/** Build quiz items using lesson-context pinyin (教材语境读音). */
export function buildDayQuizItems(
  lessonGroups: LessonCharGroup[],
  charByKey: Map<string, ChineseCharProfile>,
  lessonKey: string,
  newRecognizeKeys: string[],
  newWriteKeys: string[],
  reviewRecognizeKeys: string[] = [],
  reviewWriteKeys: string[] = [],
  bookSlug?: string,
): DayQuizItem[] {
  const group = getLessonGroup(lessonGroups, lessonKey, bookSlug)
  const items: DayQuizItem[] = []
  const seen = new Set<string>()

  const push = (key: string, track: CharTrack, isReview: boolean) => {
    const dedupe = `${key}::${track}`
    if (seen.has(dedupe)) return
    seen.add(dedupe)
    const ch = charFromKey(key)
    // 复习键只含认写轨道，取该轨道首次出现时的课次，不借用今天的课或全册主音。
    const source = isReview ? lessonGroups.find(g => g[track].includes(ch)) : group
    if (!source) return
    const index = source[track].indexOf(ch)
    const py = (track === 'recognize' ? source.recognizePinyin : source.writePinyin)[index]
    if (!py) return
    const profile = charByKey.get(key) ?? findCharProfile(charByKey, ch)
    items.push({
      char: ch,
      pinyin: py,
      charKey: key,
      ...readingContext(
        ch, py, profile, getLessonReadingWords(source.lessonKey, source.reviewHolds),
        word => !isTextHeld(source.reviewHolds, source.lessonKey, word),
      ),
      track,
      lessonKey: source.lessonKey,
      lessonTitle: source.lessonTitle,
      isReview,
    })
  }

  for (const key of newRecognizeKeys) push(key, 'recognize', false)
  for (const key of newWriteKeys) push(key, 'write', false)
  for (const key of reviewRecognizeKeys) push(key, 'recognize', true)
  for (const key of reviewWriteKeys) push(key, 'write', true)

  return items
}

/** New + due-review items for one plan day (review computed from mastery at runtime). */
export function buildTodayQuizItems(
  lessonGroups: LessonCharGroup[],
  charByKey: Map<string, ChineseCharProfile>,
  masteryMap: CharMasteryMap,
  dayPlan: ChineseWeeklyPlanDay,
  today: string,
): DayQuizItem[] {
  const exclude = new Set([...dayPlan.newRecognizeKeys, ...dayPlan.newWriteKeys])
  const reviewRecognizeKeys = getDueReviewCharKeys(masteryMap, 'recognize', today, {
    excludeKeys: exclude,
    limit: CHINESE_REVIEW_LIMITS.recognize,
  })
  const reviewWriteKeys = getDueReviewCharKeys(masteryMap, 'write', today, {
    excludeKeys: exclude,
    limit: CHINESE_REVIEW_LIMITS.write,
  })
  return buildDayQuizItems(
    lessonGroups,
    charByKey,
    dayPlan.lessonKey,
    dayPlan.newRecognizeKeys,
    dayPlan.newWriteKeys,
    reviewRecognizeKeys,
    reviewWriteKeys,
  )
}

export { getWeekStart } from '@rosie/core'
