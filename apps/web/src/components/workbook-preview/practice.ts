import type { HandwritingStroke } from '@rosie/ui'
import type { Summary } from '@rosie/workbook'
import type { Field, Question, Rect, Sheet } from './sheets'

export type Cell = {
  key: string
  box: Rect
  question: number
  field: Field
  offset: number
  given?: string
}
export type Entry = {
  strokes: readonly HandwritingStroke[]
  text: string
  reading?: boolean
  local?: string
  trace?: string
  ocr?: string
  word?: string
  candidates?: string[]
  vision?: string | null
  visionFailed?: boolean
  confirmed?: boolean
}
export type Review = {
  skipped?: boolean
  self?: boolean
  rubric?: number
  read?: boolean
  pending?: boolean
  error?: string
  result?: '正确' | '错误' | '待复核'
  reason?: string
}
export type Answers = Record<string, Entry | undefined>

// Only use evidence from the ink. In particular, a missing local result can mean
// disagreement, not just a blank prediction. A word guess never wins on its own.
export function resolveReading({ local, trace, ocr, word, vision }: Pick<Entry,'local'|'trace'|'ocr'|'word'|'vision'>) {
  if (trace && ocr && trace !== ocr) return ''
  if (!vision) return local || ''
  const single = local || trace || ocr
  if (single) return single === vision ? vision : ''
  return word && word !== vision ? '' : vision
}

export function needsTranscription(entry?: Entry) {
  if (!entry?.strokes.length || entry.confirmed || entry.reading || entry.local || entry.vision !== undefined) return false
  // Two conflicting single-cell readings need the writer's confirmation.
  return !(entry.trace && entry.ocr && entry.trace !== entry.ocr)
}

export const rubric = 2
export const selfMarked = (review?: Review) => review?.self || (review?.rubric === undefined && review?.reason === '对照答案自评')
export const hasCurrentReview = (review?: Review) => !!review?.result && (selfMarked(review) || review.rubric === rubric)
export type Practice = {
  // Missing on pre-correction saves. Snapshot their original score once, never duplicate ink.
  priorSummary?: Summary | null
  dailyScope?: true
  answers: Answers
  checked: Record<number, boolean>
  reviews: Record<number, Review | undefined>
  index: number
  active: number
}
export function fresh(): Practice {
  return { answers: {}, checked: {}, reviews: {}, index: 0, active: 0, priorSummary: null }
}

export function cells(q: Question, question: number): Cell[] {
  return q.fields.flatMap((field,i) => {
    const [x,y,w,h] = field.box
    const width = w / field.count
    return Array.from({ length: field.count }, (_,offset): Cell => ({
      key: [question,i,offset].join('-'), offset, field, question,
      given: q.daily?.given[offset] || undefined,
      box: [x+offset*width,y,width,h],
    }))
  })
}

// Older attempts could accept a cloud reading even when the local readings
// conflicted. Revisit those cells only on an explicit check, never on opening.
export function forCheck(sheet: Sheet, state: Practice, indexes: number[]): Practice {
  const answers = { ...state.answers }
  for (const i of indexes) {
    const q = sheet.questions[i]
    if (q.region || q.reviewOnly || q.selfOnly || selfMarked(state.reviews[i])) continue
    for (const { key, given } of cells(q,i)) {
      const a = answers[key]
      if (given || !a?.strokes.length || a.confirmed || !a.vision || !a.text) continue
      if (!resolveReading(a)) answers[key] = { ...a, text: '' }
    }
  }
  return { ...state, answers }
}

export function values(sheet: Sheet, index: number, answers: Answers) {
  const q = sheet.questions[index]
  return q.fields.map((field,i) =>
    Array.from({ length: field.count }, (_,offset) =>
      q.daily?.given[offset] ? '' : answers[[index,i,offset].join('-')]?.text.trim() ?? '').join(''))
}

export function assess(sheet: Sheet, index: number, answers: Answers, review?: Review) {
  const q = sheet.questions[index]
  if (q.guide) return review?.read ? '已读' : '未做'
  const list = cells(q,index).filter(c => !c.given)
  if (q.daily && !list.length) return '选写'
  const entries = list.map(c => answers[c.key])
  if ((q.reviewOnly || q.selfOnly) && review?.skipped) return '待复核'
  if (q.daily && q.reviewOnly && entries.some(e => !e?.strokes.length && !e?.text.trim())) {
    return entries.some(e => e?.strokes.length || e?.text.trim()) ? '未写完' : '未做'
  }
  if (q.reviewOnly) return entries.some(e => e?.strokes.length || e?.text.trim()) ? '待复核' : '未做'
  if (review?.pending || entries.some(e => e?.reading)) return '识别中'
  if (q.region) {
    if (!entries[0]?.strokes.length) return '未做'
    if (q.selfOnly && !selfMarked(review)) return '待复核'
    return review?.result === '正确' ? '答对了' : review?.result === '错误' ? '再想想' : '待复核'
  }
  if (entries.some(e => e?.strokes.length && !e.text.trim())) return '请确认'
  if (!entries.some(e => e?.text.trim())) return '未做'
  for (const {key,field} of list) {
    const value = answers[key]?.text.trim()
    if (!value) {
      if (field.optionalTens || field.variableLength) continue
      return '未写完'
    }
    if ((field.kind === 'hanzi' && !/^[\p{Script=Han}⻊]$/u.test(value)) ||
        (field.kind === 'digit' && !/^\d$/.test(value)) ||
        (field.kind === 'op' && !/^[+−×÷]$/.test(value)) ||
        (field.options && !field.options.includes(value))) return '请确认'
  }
  const parts = values(sheet,index,answers)
  if (parts.some(v => !v)) return '未写完'
  if (sheet.readingPage && q.open && review?.self) return review.result === '正确' ? '答对了' : '再想想'
  if (q.match?.(parts)) {
    if (q.distinctFrom !== undefined) {
      const first = values(sheet,q.distinctFrom,answers)
      if (q.distinctMethod ? sheet.questions[q.distinctFrom].match?.(first) && first.includes('−') === parts.includes('−')
        : parts.join() === first.join()) return '换个算式'
    }
    return '答对了'
  }
  if (!q.open) return '再想想'
  const task = q.languageTask
  if (task?.startsWith('偏旁') && (parts[0] === task.slice(2) || !parts[1].includes(parts[0]))) return '再想想'
  if ((task?.startsWith('组词') || task?.startsWith('造句')) && !parts[0].includes(task.slice(2))) return '再想想'
  return review?.result === '正确' ? '答对了' : review?.result === '错误' ? '再想想' : '待复核'
}

export type Status = ReturnType<typeof assess>
export const graded = (status: Status) => status === '答对了' || status === '再想想'

export function summarize(sheet: Sheet, state: Practice) {
  const statuses = sheet.questions.map((_,i) => assess(sheet,i,state.answers,state.reviews[i]))
  const marked = statuses.filter((_,i) => state.checked[i])
  const total = marked.filter(graded).length
  const right = marked.filter(s => s === '答对了').length
  return {
    statuses, total, right, score: total ? Math.round(100*right/total) : null,
    review: marked.filter(s => s === '待复核').length,
    unsure: statuses.filter(s => s === '请确认').length,
    complete: statuses.filter(s => graded(s) || s === '待复核' || s === '已读' || s === '选写').length,
  }
}
