import {
  excludedDictation, getBookPinyinWriteWords, isCharHeld, isDictationHeld, isDisputedPhrase, isTextHeld,
} from '../utils/chinese-book-content'
import { LESSON_CHARS } from '../utils/g2a/lesson-chars'
import { appendix } from '../utils/g2a/summary-textbook'
import { dailyKeys, dailyWordScope, lessonKeys, taughtAt, wordSamples } from './dailyScope'
import { dailyReadings } from './dailyReadings'
import { dailyPrompts } from './dailyPrompts'
import { parseSyllable } from './pinyinSpelling'
import { characterPrompts, wordNotes, wordPrompts } from './wordPrompts'
import type { ReviewItem } from './types'

export { wordSamples }

type Lesson = { unit: number; lessonKey: string; lesson: string }
type DailyPosition = Lesson & { day: number; position: number; early: string }
export type WordAuditRow = Lesson & {
  word: string
  pinyin: string
  category: string
  sources: string[]
  evidence: string[]
  outside: string
  current: string
  needsContext: boolean
  advice: string
  note: string
  positions: DailyPosition[]
}
export type WordCoverage = Lesson & { char: string; pinyin: string; words: string[]; example: string }

const groups = new Map(LESSON_CHARS.map(g => [g.lessonKey, g]))
const recognition = new Set(lessonKeys.flatMap(k => [...appendix[k][0]]))
const textbook = new Set(lessonKeys.flatMap(key => appendix[key][2]?.split(' ') ?? []))
// 已有整词覆盖的是另一种读音。这两题独立于按字形补缺的 75 题。
const otherReading: Record<string, [string, string, string]> = {
  转: ['转身', '走到路口，他一□身就看见了妈妈。', '转身、转弯读 zhuǎn。星星绕着北极星转动，读 zhuàn。'],
  数: ['数星星', '夜里，小张衡仰起头来□星星。', '一个个地数，读 shǔ。“无数”的“数”读 shù。'],
}
const contextWords = new Set([
  '他们', '它们', '年轻', '谁的', '一位', '您好', '那个', '哪里', '那里', '哪个', '挂在', '认识', '好客',
  '转动', '邻居', '知识', '水分', '有的', '这个', '纸船', '就是', '一般', '一块儿', '一点儿', '一会儿',
  '哪儿', '星期', '向着', '其间', '你好', '小河', '哪些', '好像', '问号', '作家', '做事', '一切', '水汽',
])

function location(lessonKey: string): Lesson {
  const { unit, lesson, lessonTitle } = groups.get(lessonKey)!
  const label = !lesson ? lessonTitle : (unit === 2 ? '识字' + lesson : '第' + lesson + '课') + ' ' + lessonTitle
  return { unit, lessonKey, lesson: label }
}

function classify(word: string, sources: string[], current: string, outside: string) {
  const category = outside ? '含选写字' : sources.includes('教材') ? '课内词表'
    : current ? '课外组词（含本册字）' : '前册字组词'
  const needsContext = !!outside || contextWords.has(word)
  let advice = '仅候选，待核音义'
  if (outside) {
    const known = [...word].filter(c => !outside.includes(c))
    advice = known.length ? '只写空格　' + [...word].map(c => outside.includes(c) ? c : '□').join(' ') : '只认读'
  } else if (word === '极了' || (sources.length === 1 && sources[0] === '每日练' && isDisputedPhrase(word))) advice = '暂缓，先核音义'
  else if (needsContext) advice = '加语境或注音提示'
  else if (sources.includes('教材')) advice = '词表全练'
  else if (sources.includes('老师')) advice = '教师补充'
  else if (sources.includes('拓展')) advice = '按需选练'
  const reason = [...outside].map(c => c + (recognition.has(c) ? '（本册认读）' : '（本册认写表外）'))
  return { category, advice, needsContext, note: [...reason, wordNotes[word]].filter(Boolean).join('　') }
}

function dailyItem(row: WordAuditRow, holds: readonly string[]): ReviewItem | undefined {
  const { word, outside, pinyin, positions } = row
  const sentence = dailyPrompts[word]
  const dailySyllables = pinyin.split(' ')
  if (!sentence || !pinyin || dailySyllables.length !== [...word].length || isDisputedPhrase(word)) return
  const text = sentence.replace('□', word)
  const allowed = positions.filter(p => !isTextHeld(holds, p.lessonKey, text))
  if (!allowed.length) return
  const { unit, lessonKey } = allowed[0]
  // outside 按字去重，作答仍按原格次保留“无边无际”中的两个“无”。
  const answer = [...word].filter(c => !outside.includes(c)).join('')
  if (!answer && !dailySyllables.every(parseSyllable)) return
  return {
    id: 'word-daily-' + word, topic: 'words', unit, lessonKey, title: word, priority: 'extra',
    group: answer ? '只写学过的字' : '只认读', ink: !!answer, answer, outside, dailySyllables,
    spelling: answer ? undefined : { readings: dailySyllables, context: text, lesson: groups.get(lessonKey)!.lessonTitle },
    study: pinyin + '　' + text,
    prompt: answer ? sentence.replace('□', '（' + pinyin + '）') : text + '　给“' + word + '”逐字注音。',
    tip: [row.advice, wordNotes[word]].filter(Boolean).join('。'),
    source: '每日练 ' + allowed.map(p => '第 ' + p.day + ' 天第 ' + p.position + ' 题').join('、'),
  }
}

function wordItem(row: WordAuditRow): ReviewItem {
  const { word, lessonKey, unit, pinyin, sources, evidence } = row
  const frequent = evidence.length > 1
  const fromBook = sources.includes('教材')
  const extra = !fromBook && !sources.includes('老师')
  const sentence = wordPrompts[word]
  const plain = sentence?.replace('□', word)
  const neutral = pinyin.split(' ').findIndex(s => !/[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/.test(s))
  const tip = row.note || (neutral >= 0 ? '第' + (neutral + 1) + '个字“' + word[neutral] + '”读轻声，读得轻而短。'
    : '把“' + word + '”放回句子里读一遍，再用它说一句话。')
  return {
    id: 'word-' + word, topic: 'words', unit, lessonKey, title: word, ink: true, answer: word,
    group: fromBook ? '课本词语表' : extra ? '会写字组词' : '老师补充词',
    study: [pinyin, plain].filter(Boolean).join('　'), tip,
    prompt: sentence ? sentence.replace('□', '（' + pinyin + '）') : '看拼音写词语　' + pinyin,
    priority: extra ? 'extra' : frequent ? 'core' : undefined, frequent,
    source: [row.lesson, sources.join('、'), evidence.length && '见题材料 ' + evidence.join('、')].filter(Boolean).join('　'),
  }
}

/**
 * 练习册不回流到整词题。经逐词核音和补充语境的超纲词单列，不参与写字表覆盖。
 * 课文、园地与练习册页码分开定位，跨课重复出现的词保留所有日练位置。
 */
export function buildWordReview(holds: readonly string[], dailyWords: readonly (readonly string[])[]): {
  items: ReviewItem[]; rows: WordAuditRow[]; coverage: WordCoverage[]; optional: ReviewItem[]
} {
  const approved = getBookPinyinWriteWords('g2a', holds)
  const words = new Map(approved.map(w => [w.word, w]))
  const daily = new Map<string, DailyPosition[]>()
  dailyWords.forEach((page, index) => {
    const key = dailyKeys[index]
    if (!key) return
    page.forEach((word, slot) => {
      if (!word || isDictationHeld(holds, key, word) || excludedDictation['g2a/' + key]?.[word]) return
      const { early } = dailyWordScope(word, index + 1)
      const positions = daily.get(word) ?? []
      positions.push({ ...location(key), day: index + 1, position: slot + 1, early })
      daily.set(word, positions)
    })
  })

  const rows: WordAuditRow[] = []
  for (const word of new Set([...words.keys(), ...daily.keys()])) {
    const entry = words.get(word)
    const positions = daily.get(word) ?? []
    const lessonKey = entry?.lessonKey ?? positions[0].lessonKey
    const sources: string[] = []
    const evidence: string[] = []
    if (entry) {
      if (textbook.has(word) || entry.source === 'textbook') sources.push('教材')
      if (entry.source === 'teacher') sources.push('老师')
      if (!sources.length) sources.push('拓展')
    }
    if (positions.length) {
      sources.push('每日练')
      evidence.push('每日练')
    }
    for (const sample of wordSamples) if (sample.words.includes(word)) evidence.push(sample.name)
    const chars = [...new Set(word)]
    const current = chars.filter(c => taughtAt.has(c)).join('')
    const { outside } = dailyWordScope(word, 0)
    const pinyin = (outside ? dailyReadings[word] : entry?.pinyin) ?? ''
    rows.push({
      ...location(lessonKey), word, pinyin, sources, evidence, outside, current, positions,
      ...classify(word, sources, current, outside),
    })
  }
  const items: ReviewItem[] = []
  const optional: ReviewItem[] = []
  const examples = new Map<string, string[]>()
  for (const row of rows) {
    if (row.outside) {
      const item = dailyItem(row, holds)
      if (item) optional.push(item)
      continue
    }
    if (!row.pinyin) continue
    const sentence = wordPrompts[row.word]
    if (row.needsContext && !sentence) continue
    if (sentence && isTextHeld(holds, row.lessonKey, sentence.replace('□', row.word))) continue
    items.push(wordItem(row))
    for (const char of row.current) {
      const list = examples.get(char) ?? []
      list.push(row.word)
      examples.set(char, list)
    }
  }
  const coverage: WordCoverage[] = []
  for (const [char, order] of taughtAt) {
    const key = lessonKeys[order]
    if (isCharHeld(holds, key, char)) continue
    const lesson = location(key)
    const group = groups.get(key)!
    const pinyin = group.writePinyin[group.write.indexOf(char)]
    const linked = examples.get(char) ?? []
    const alternate = otherReading[char]
    if (alternate && pinyin && !isDictationHeld(holds, key, alternate[0]) &&
        !isTextHeld(holds, key, alternate[1].replace('□', char))) {
      const [title, sentence, tip] = alternate
      items.push({
        id: 'word-sound-' + char, topic: 'words', group: '换个读音再写', unit: group.unit, lessonKey: key,
        title, tip, study: char + '（' + pinyin + '）　' + sentence.replace('□', char),
        prompt: sentence.replace('□', '（' + pinyin + '）'), answer: char, ink: true, priority: 'core',
        source: lesson.lesson + '　课内音补练',
      })
    }
    const [example, sentence] = characterPrompts[char] ?? []
    const allowed = !linked.length && pinyin && example && !isDisputedPhrase(example) &&
      !isDictationHeld(holds, key, example) && !excludedDictation['g2a/' + key]?.[example] &&
      !isTextHeld(holds, key, sentence.replace('□', char))
    coverage.push({ ...lesson, char, pinyin, words: linked, example: allowed ? example : '' })
    if (!allowed) continue
    const { outside } = dailyWordScope(example, 0)
    items.push({
      id: 'word-char-' + char, topic: 'words', group: '补字练习', unit: group.unit, lessonKey: key,
      title: example, study: char + '（' + pinyin + '）　' + sentence.replace('□', char),
      prompt: sentence.replace('□', '（' + pinyin + '）'), answer: char, ink: true,
      tip: wordNotes[example] || '只写“' + example + '”里的“' + char + '”，再连起来读一遍。',
      source: lesson.lesson + '　写字表补练',
      outside,
    })
  }
  rows.sort((a, b) => Number(Boolean(b.outside)) - Number(Boolean(a.outside)) ||
    b.evidence.length - a.evidence.length || lessonKeys.indexOf(a.lessonKey) - lessonKeys.indexOf(b.lessonKey))
  items.sort((a, b) => lessonKeys.indexOf(a.lessonKey!) - lessonKeys.indexOf(b.lessonKey!))
  return { items, rows, coverage, optional }
}
