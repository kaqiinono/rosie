import { hashSeed } from '../utils/chinese-helpers'
import { checkSyllable, letterPool, parseSyllable, type Syllable } from './pinyinSpelling'
import type { ReviewItem } from './types'

export type SpellingRow = { char: string; expected: Syllable; keys: string[] }
// 按点击先后保留格号和键号。两个相同字母可以分别拿起、放回。
type Picked = { slot: number; key: number }
export type Entry = { picks: Picked[]; tone: number }
export type SpellingDraft = { layout: string; active: number; entries: Entry[]; checked: boolean }

export function spellingRows(item: ReviewItem, round: string): SpellingRow[] {
  const chars = [...item.title]
  if (!item.spelling || chars.length !== item.spelling.readings.length) return []
  const rows: SpellingRow[] = []
  for (const [i, reading] of item.spelling.readings.entries()) {
    const expected = parseSyllable(reading)
    if (!expected) return []
    const keys = letterPool(expected.letters, hashSeed(i + ':' + round))
    rows.push({ char: chars[i], expected, keys })
  }
  return rows
}

export function initialSpelling(rows: SpellingRow[]): SpellingDraft {
  return {
    layout: rows.map(({ expected, keys }) => expected.letters + expected.tone + ':' + keys.join('')).join('/'),
    active: 0, entries: rows.map(() => ({ picks: [], tone: 0 })), checked: false,
  }
}

export function complete(row: SpellingRow, entry: Entry) {
  return entry.picks.length === row.expected.letters.length && entry.tone !== 0
}

export function lettersOf(row: SpellingRow, entry: Entry): string {
  const slots = Array<string>(row.expected.letters.length).fill(' ')
  for (const { slot, key } of entry.picks) slots[slot] = row.keys[key]
  return slots.join('')
}

export function gradeSpelling(rows: SpellingRow[], entries: Entry[]) {
  return rows.map((row, i) => checkSyllable(row.expected, lettersOf(row, entries[i]), entries[i].tone))
}

function inRange(value: number, count: number) {
  return Number.isInteger(value) && value >= 0 && value < count
}

/** 只恢复当前题和当前盘面能实际拼出的草稿，判分始终用现行题库重算。 */
export function validSpelling(rows: SpellingRow[], saved: SpellingDraft) {
  if (!inRange(saved.active, rows.length) || saved.layout !== initialSpelling(rows).layout ||
    typeof saved.checked !== 'boolean' || !Array.isArray(saved.entries) || saved.entries.length !== rows.length) return false
  return rows.every((row, i) => {
    const entry = saved.entries[i]
    if (!entry || !inRange(entry.tone, 6) || !Array.isArray(entry.picks)) return false
    const { picks } = entry
    const length = row.expected.letters.length
    return picks.length <= length && picks.every(p => p && inRange(p.slot, length) && inRange(p.key, row.keys.length)) &&
      new Set(picks.map(p => p.slot)).size === picks.length && new Set(picks.map(p => p.key)).size === picks.length &&
      (!saved.checked || complete(row, entry))
  })
}
