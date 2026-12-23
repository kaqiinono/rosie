import { dailyPrompts } from '../final-review/dailyPrompts'
import { dailyReadings } from '../final-review/dailyReadings'
import { buildWordReview } from '../final-review/wordBank'
import { isDisputedPhrase } from '../utils/chinese-book-content'
import type { SpecialQuestion } from './bank'
import { g2aOptionalIndices } from './types'

type Blank = { id: string; before: string; after: string }

function readingKey(text: string, pinyin: string) {
  return text + ':' + pinyin.normalize('NFC').trim().toLowerCase().replace(/\s+/g, ' ')
}

// 仅索引二上自测中的拼音书写题。出示字形的综合题、选笔画、查字典和背诵各有独立要求。
function buildIndex() {
  const words = new Map<string, string>()
  const blanks = new Map<string, Blank[]>()
  function addBlank(id: string, word: string, index: number, pinyin: string) {
    const key = readingKey(word[index], pinyin)
    const list = blanks.get(key) ?? []
    list.push({ id, before: word.slice(0, index), after: word.slice(index + 1) })
    blanks.set(key, list)
  }

  const { items, rows, coverage } = buildWordReview([], [])
  const readings = new Map([...rows.map(row => [row.word, row.pinyin] as const),
    ...coverage.map(row => [row.char, row.pinyin] as const)])
  for (const { id, title, answer, ink } of items) {
    const pinyin = readings.get(answer)
    if (!ink || !pinyin) continue
    if (title === answer) words.set(readingKey(answer, pinyin), id)
    else if (answer.length === 1 && title.includes(answer) && title.indexOf(answer) === title.lastIndexOf(answer)) {
      addBlank(id, title, title.indexOf(answer), pinyin)
    }
  }

  // 每日练按原词和必写位置比对，不把“无边无际”缩成“无边无”，也不把纯认读算作默写。
  for (const [word, pinyin] of Object.entries(dailyReadings)) {
    const optional = g2aOptionalIndices(word)
    const sounds = pinyin.split(' ')
    if (!optional.length || optional.length === word.length || sounds.length !== word.length ||
        !dailyPrompts[word] || isDisputedPhrase(word)) continue
    const id = 'word-daily-' + word
    words.set(readingKey(word, pinyin), id)
    if (optional.length === word.length - 1) {
      const index = [...word].findIndex((_, i) => !optional.includes(i))
      addBlank(id, word, index, sounds[index])
    }
  }
  return { words, blanks }
}

let index: ReturnType<typeof buildIndex> | undefined

/** 只返回等价自测题的原始题号。历史快照中给出的字位须与现行题面一致。 */
export function sharedReviewIds(question: SpecialQuestion): string[] {
  const { key, kind, answer, hint, before, after, unlearned = [] } = question
  if (!hint || !key.startsWith('g2a:')) return []
  if (kind === 'word' || kind === 'extension') {
    if (key !== 'g2a:word:' + answer || before || after ||
        unlearned.join() !== g2aOptionalIndices(answer).join()) return []
    const id = (index ??= buildIndex()).words.get(readingKey(answer, hint))
    return id ? [id] : []
  }
  if (kind !== 'pinyin' || key !== 'g2a:pinyin:' + answer || unlearned.length) return []
  const blanks = (index ??= buildIndex()).blanks.get(readingKey(answer, hint)) ?? []
  return blanks.filter(slot => before.endsWith(slot.before) && after.startsWith(slot.after)).map(slot => slot.id)
}
