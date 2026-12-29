import { writingScope } from '@rosie/chinese/daily-word-scope'
import type { AccumulationScores, AccumulationSection } from '@rosie/workbook'
import type { Question } from '@rosie/workbook/accumulation'
import { fresh, type Practice, type Status } from '../../workbook-preview/practice'

export type Round = {
  sealed?: boolean
  scores: AccumulationScores
  order: number[]
  options: number[][]
  cloudAnswers: Record<number, 'choice' | 'write'>
}
export type Attempt = Practice & { accumulation: Round }
export type FillQuestion = Extract<Question, { kind: 'fill' }>

export function today() {
  return Math.floor((Date.now() + 8 * 3600000) / 86400000)
}

function shuffled<T>(items: T[]) {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const other = result[j]
    result[j] = result[i]
    result[i] = other
  }
  return result
}

// 题号和答案下标从不随显示顺序改变。试卷、原题保留题序，其他练习先写后读。
export function start(questions: Question[], kind: AccumulationSection['kind'], scores: AccumulationScores = {}): Attempt {
  const fixed = kind === 'original' || kind === 'exam'
  const indices = questions.map((_, i) => i)
  const order = fixed ? indices : shuffled(indices).sort((a, b) =>
    Number(!!scores[a]) - Number(!!scores[b]) || Number(questions[b].kind === 'fill') - Number(questions[a].kind === 'fill'))
  const options = questions.map(q => {
    if (q.kind === 'fill') return []
    const ids = q.options.map((_, i) => i)
    return q.kind === 'line' || kind === 'original' ? ids : shuffled(ids)
  })
  return { ...fresh(), index: order[0], accumulation: { scores, order, options, cloudAnswers: {} } }
}

export function slots(q: FillQuestion) {
  return writingScope(q.blanks.join('')).letters
}

export const cellKey = (index: number, offset = 0) => index + '-' + offset
export const rewardKind = (q: Question) =>
  q.kind === 'fill' && slots(q).some(l => l.required) ? 'write' as const : 'choice' as const

export function result(q: Question, i: number, p: Practice): Status {
  const text = (n: number) => p.answers[cellKey(i, n)]?.text
  if (q.kind !== 'fill') {
    if (!text(0)) return '未做'
    return text(0) === String(q.correct) ? '答对了' : '再想想'
  }
  const chars = slots(q)
  const given = chars.some(c => c.required)
  const required = chars.map((c, n) => ({ ...c, n })).filter(c => !given || c.required)
  if (required.some(c => !text(c.n))) return '未写完'
  return required.every(c => c.char === text(c.n)) ? '答对了' : '再想想'
}

export function ready(status: Status) {
  return status === '答对了' || status === '再想想'
}

export function mark(p: Attempt, questions: Question[], indices: number[]): Attempt {
  const checked = { ...p.checked }
  const scores = { ...p.accumulation.scores }
  const cloudAnswers = { ...p.accumulation.cloudAnswers }
  const day = today()
  for (const i of indices) {
    const status = result(questions[i], i, p)
    if (checked[i] || !ready(status)) continue
    const correct = status === '答对了'
    scores[i] = {
      first: scores[i]?.first ?? correct, lastDay: day,
      wrongDay: correct ? scores[i]?.wrongDay : day,
    }
    checked[i] = true
    if (correct) cloudAnswers[i] = rewardKind(questions[i])
  }
  return { ...p, checked, accumulation: { ...p.accumulation, scores, cloudAnswers } }
}

export function retry(p: Attempt, q: Question, kind: AccumulationSection['kind']): Attempt {
  const { index, accumulation } = p
  const answers = { ...p.answers }
  const cloudAnswers = { ...accumulation.cloudAnswers }
  delete cloudAnswers[index]
  for (const key of Object.keys(answers)) if (key.startsWith(index + '-')) delete answers[key]
  const options = [...accumulation.options]
  if (q.kind === 'pick' && kind !== 'original') options[index] = shuffled(options[index])
  return { ...p, answers, active: 0, checked: { ...p.checked, [index]: false },
    accumulation: { ...accumulation, cloudAnswers, options } }
}
