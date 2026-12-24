import type { CalcAnswer, CalcQuestion, MixedOp } from '@rosie/core'
import { assembleMixed, blockById, formatAnswer, isMixedOpValid, replayQuestion, restoreInverseDisplay } from '@rosie/calc/utils/spirit-questions'
import { canTeachProblem } from '@rosie/math-kit/utils/teachable-problem'
import { questionCounts, type Prompt, type Subject } from '../spirit-pets'

// Review mode reconstructs actual attempts instead of generating new problems.
export async function teachingDeck(pool: Pool, subject: Subject, count: number, mistakesOnly: boolean, target?: string) {
  const seen = new Map<string, Question>()
  const practiced = subject === 'math' ? new Set(pool.math) :
    subject === 'calc' ? new Set(pool.calc.map(item => item.key)) : null
  const past = pool.mistakes.filter(m => m.subject === subject)
  const mastered = new Set(past.filter(m => m.mastered).map(m => m.target))
  const unresolved = new Set(past.filter(m => !m.mastered).map(m => m.target))
  for (const q of await questions(pool,subject,true)) {
    if (practiced && !practiced.has(q.key)) continue
    if (!unresolved.has(q.key) && (!mistakesOnly || mastered.has(q.key))) seen.set(q.key,q)
  }
  for (const row of past) {
    if (row.mastered && row.question) seen.set(row.target,row.question)
  }
  if (target) {
    const question = seen.get(target)
    return question && !unresolved.has(target) ? [question] : []
  }
  return shuffle([...seen.values()]).slice(0,count)
}

export type Question = Prompt & { key: string; answer: string; hint: string; advanced?: boolean }
type MistakeRow = {
  subject: Subject; target: string; corrected: string | null; mastered: string | null
  question: Question | null
  last_exposed: string | null
}
export type Pool = {
  day: string
  mistakes: MistakeRow[]
  recent: string[]
  english: { key: string; word: string; meaning: string | null; example: string | null }[]
  chinese: { key: string; char: string; pinyin: string; phrases: string[] | null }[]
  calc: { key: string; block?: string; mixed?: string; level: number; answer?: CalcAnswer }[]
  blocks: { id: string }[]
  mixed: MixedOp[]
  math: string[]
}

export function shuffle<T>(input: T[]) {
  const result = [...input]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const item = result[i]
    result[i] = result[j]
    result[j] = item
  }
  return result
}

function choices(correct: string, pool: string[]) {
  const other = shuffle([...new Set(pool.filter(item => item && item !== correct))])
  return shuffle([correct, ...other.slice(0, 3)])
}

function arithmetic(pool: Pool, review: boolean) {
  const questions: Question[] = []
  const seen = new Set<string>()
  const ids = new Set(pool.blocks.map(b => b.id))
  const mixed = (pool.mixed ?? []).filter(item => item.enabled && isMixedOpValid(item))
  function append(q: CalcQuestion, advanced: boolean) {
    const answer = formatAnswer(q.answer)
    if (!q.signature || !answer || seen.has(q.signature)) return
    seen.add(q.signature)
    const numeric = q.answer.kind === 'int' || q.answer.kind === 'decimal'
    questions.push({ key: q.signature, subject: 'calc', kind: numeric ? 'number' : 'word',
      prompt: q.display, answer, advanced,
      label: numeric ? '填写计算结果' : q.answer.kind === 'fraction' ? '分数用 a/b 表示' : '商和余数用 … 隔开',
      hint: '先找出要算的第一步，算完再用逆运算检查。' })
  }
  for (const source of pool.calc) {
    if (!review && (ids.size || mixed.length) && !ids.has(source.block ?? '') &&
        !mixed.some(item => item.id === source.mixed)) continue
    try {
      const q = replayQuestion({ signature: source.key, level: source.level === 99 ? 'C' : source.level,
        blockId: source.block, mixedOpId: source.mixed })
      if (!q) continue
      if (review && source.answer) {
        const inverse = source.answer.kind === 'int' && restoreInverseDisplay(source.key, source.answer)
        if (inverse) q.display = inverse
        if (inverse || source.answer.kind === q.answer.kind) q.answer = source.answer
      }
      append(q, false)
    } catch { /* Retired expressions stay in their original history. */ }
  }
  if (!review) {
    const generators = [...ids].map(id => blockById(id)).flatMap(b => b ? [() => b.generateSingle()] : [])
    for (const op of mixed) generators.push(() => assembleMixed(op))
    for (let i = 0; generators.length && i < 50; i++) {
      const generate = generators[Math.floor(Math.random() * generators.length)]
      try { append(generate(), true) } catch { /* Skip retired strategy combinations. */ }
    }
  }
  return questions
}

async function questions(pool: Pool, subject: Subject, review: boolean): Promise<Question[]> {
  if (subject === 'calc') return arithmetic(pool, review)
  if (subject === 'math') {
    const { SEA_POOL } = await import('@rosie/math/utils/sea-data')
    const practiced = new Set(pool.math)
    const lessons = new Set(SEA_POOL.filter(e => practiced.has(e.problem.id)).map(e => e.lessonId))
    const items: Question[] = []
    for (const { problem: p, lessonId } of SEA_POOL) {
      if (!lessons.has(lessonId) || !canTeachProblem(p)) continue
      items.push({ subject, key: p.id, prompt: p.text, kind: 'number',
        label: [p.finalQ, p.finalUnit].filter(Boolean).join(' · '),
        answer: String(p.finalAns), advanced: !practiced.has(p.id),
        hint: '圈出已知条件，想想先求什么，再列式。' })
    }
    return items
  }
  if (subject === 'english') {
    const meanings = pool.english.flatMap(item => item.meaning && item.meaning.length <= 160 ? [item.meaning.trim()] : [])
    const items: Question[] = []
    for (const item of pool.english) {
      const word = item.word?.trim()
      const meaning = item.meaning?.trim()
      if (!meaning || !word || word.length > 160) continue
      if (item.key.startsWith('spelling:')) {
        const sentence = item.example?.trim() ?? ''
        const at = sentence.toLowerCase().indexOf(word.toLowerCase())
        const context = at >= 0 && sentence.length <= 180 && !/[<>]/.test(sentence)
          && !/[a-z]/i.test(sentence[at - 1] ?? '') && !/[a-z]/i.test(sentence[at + word.length] ?? '')
          && !sentence.slice(at + word.length).toLowerCase().includes(word.toLowerCase())
        items.push({ subject, key: item.key, kind: 'word',
          prompt: context ? sentence.slice(0, at) + '____' + sentence.slice(at + word.length) + '\n' + meaning : meaning,
          label: context ? '补全例句中的单词' : '拼出这个英语单词', answer: word, advanced: true,
          hint: '首字母是 ' + word[0] + '，共有 ' + word.length + ' 个字符。' })
      } else if (meaning.length <= 160) {
        const options = choices(meaning, meanings)
        if (options.length > 1) items.push({ subject, key: item.key, prompt: word,
          label: '选择正确的意思', kind: 'choice', choices: options, answer: meaning,
          hint: '想想课文里这个单词出现的句子。' })
      }
    }
    return items
  }
  const pronunciations = pool.chinese.map(item => item.pinyin)
  const items: Question[] = []
  const known = new Set(pool.chinese.map(item => item.char))
  const words = new Set(pool.chinese.flatMap(item => item.phrases ?? []))
  for (const item of pool.chinese) {
    if (!item.pinyin) continue
    const options = choices(item.pinyin, pronunciations)
    if (options.length < 2) continue
    const phrase = item.phrases?.find(p => p.includes(item.char) && p.length > 1)
    items.push({ subject, key: item.key, prompt: phrase ? '「' + phrase + '」中的「' + item.char + '」' : item.char,
      label: '选择正确的拼音', kind: 'choice', choices: options, answer: item.pinyin,
      hint: '先读一读，再留意声调。首字母是 ' + item.pinyin[0] + '。' })
    if (review || !phrase || ![...phrase].every(c => known.has(c))) continue
    const blank = phrase.replace(item.char, '□')
    const others = pool.chinese.filter(c => c.char !== item.char && !words.has(blank.replace('□', c.char)))
    const sameSound = others.filter(c => c.pinyin === item.pinyin)
    const distractors = (sameSound.length ? sameSound : others.filter(c => c.pinyin !== item.pinyin)).map(c => c.char)
    if (distractors.length) items.push({ subject, key: item.key.replace('::pinyin', '::phrase:' + phrase),
      prompt: blank + '（' + item.pinyin + '）', kind: 'choice', label: '选字组词', advanced: true,
      choices: choices(item.char, distractors), answer: item.char, hint: '读一读整个词，想想它的意思。' })
  }
  return items
}

function due(row: MistakeRow, day: string) {
  return row.corrected && !row.mastered && (!row.last_exposed || row.last_exposed < day) && Date.parse(row.corrected) < Date.parse(day + 'T00:00:00+08:00')
}

export async function prepareDeck(pool: Pool, subject: Subject | 'all', review: boolean, target?: string) {
  if (review) {
    const candidates = pool.mistakes.filter(m => (subject === 'all' || m.subject === subject) &&
      (target ? m.target === target : !m.mastered && (!m.corrected || due(m, pool.day))))
      .sort((a, b) => Number(!!due(b, pool.day)) - Number(!!due(a, pool.day)))
    const cache = new Map<Subject, Map<string, Question>>()
    const deck: Question[] = []
    for (const m of candidates) {
      if (!m.question && !cache.has(m.subject)) {
        cache.set(m.subject, new Map((await questions(pool, m.subject, true)).map(q => [q.key, q])))
      }
      const q = m.question ?? cache.get(m.subject)?.get(m.target)
      if (q) deck.push(q)
      if (deck.length === 5) break
    }
    return deck
  }
  if (subject === 'all') return []
  const n = questionCounts[subject]
  const weak = new Set(pool.mistakes.filter(m => m.subject === subject && !m.mastered).map(m => m.target))
  const avoid = new Set([...pool.recent, ...pool.mistakes.filter(m => due(m, pool.day)).map(m => m.target)])
  const all = shuffle(await questions(pool, subject, false))
    .sort((a, b) => Number(avoid.has(a.key)) - Number(avoid.has(b.key)))
  const selected = new Map<string, Question>()
  function take(count: number, matches: (q: Question) => boolean) {
    for (const q of all) {
      if (!count) break
      if (selected.has(q.key) || !matches(q)) continue
      selected.set(q.key, q)
      count--
    }
  }
  const part = Math.round(n * 0.4)
  take(part, q => weak.has(q.key) && !avoid.has(q.key))
  take(part, q => !weak.has(q.key) && !q.advanced && !avoid.has(q.key))
  take(n - 2 * part, q => !!q.advanced && !avoid.has(q.key))
  take(n - selected.size, () => true)
  return selected.size === n ? [...selected.values()] : []
}
