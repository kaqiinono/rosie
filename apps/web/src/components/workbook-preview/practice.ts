import type { InkInspection } from '@rosie/chinese'
import type { HandwritingStroke } from '@rosie/ui'
import type { Evidence } from '@rosie/chinese/review-material'
import type { Summary } from '@rosie/workbook'
import type { ScratchObject } from '@rosie/math-kit/components/shared/ScratchPad/scratch-pad-types'
import type { Field, Question, Rect, Sheet } from './sheets'

export type Cell = {
  key: string
  box: Rect
  question: number
  field: Field
  offset: number
  given?: string
}
export type SentencePaper = NonNullable<Evidence['paper']>
export type Entry = {
  strokes: readonly HandwritingStroke[]
  text: string
  /** Unrecognized math ink appends to text or replaces one character at this index. */
  mathInk?: 'append' | number
  /** One complete equation with its unit per line, within the original subquestion. */
  work?: string[]
  /** Centimetre marks for ○, □ and △. Null means the shape has not been placed. */
  ruler?: (number | null)[]
  paper?: SentencePaper
  strokeOptions?: string[]
  reading?: boolean
  local?: string
  trace?: string
  ocr?: string
  ocrScore?: number
  word?: string
  candidates?: string[]
  vision?: string | null
  visionFailed?: boolean
  inkCheck?: 'match' | 'order' | 'count' | 'conflict' | 'unverified'
  inkIssue?: Exclude<InkInspection, { result: 'match' }>
  confirmed?: boolean
}
export type Review = {
  manualId?: string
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
  if (entry.inkCheck && entry.inkCheck !== 'unverified') return false
  // Two conflicting single-cell readings need the writer's confirmation.
  return !(entry.trace && entry.ocr && entry.trace !== entry.ocr)
}

export const rubric = 2
export const selfMarked = (review?: Review) => review?.self || (review?.rubric === undefined && review?.reason === '对照答案自评')
export const hasCurrentReview = (review?: Review, version = rubric) => !!review?.result && (!!review.manualId || selfMarked(review) || review.rubric === version)
export type Practice = {
  accumulation?: import('../workbook/accumulation/attempt').Round
  scratch?: Record<number,ScratchObject[]>
  mathReview?: import('../workbook/math-history').MathState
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

export function setScratch(p:Practice,index:number,objects:ScratchObject[]):Practice {
  const scratch = {...p.scratch}
  if (objects.length) scratch[index]=objects
  else delete scratch[index]
  return {...p,scratch}
}

export function clearScratch(p:Practice,questions:number[]):Practice {
  if (!questions.some(i=>p.scratch?.[i])) return p
  const scratch = {...p.scratch}
  for (const i of questions) delete scratch[i]
  return {...p,scratch}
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

// 笔顺题点选后立即保存，快照可能仍停在演示中的题目。续练和自动切题都优先向后找，再补漏题。
export function nextStrokeQuestion(sheet: Sheet, practice: Practice) {
  const { index, answers } = practice
  if (!sheet.questions[index]?.stroke) return -1
  for (let step = 1; step < sheet.questions.length; step++) {
    const i = (index + step) % sheet.questions.length
    if (sheet.questions[i].stroke && !answers[cells(sheet.questions[i], i)[0].key]?.text) return i
  }
  return -1
}

// Older attempts could accept a cloud reading even when the local readings
// conflicted. Revisit those cells only on an explicit check, never on opening.
export function forCheck(sheet: Sheet, state: Practice, indexes: number[]): Practice {
  const answers = { ...state.answers }
  for (const i of indexes) {
    const q = sheet.questions[i]
    if (q.region || q.reviewOnly || q.selfOnly || state.reviews[i]?.manualId || selfMarked(state.reviews[i])) continue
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

// 客观空须单独核对，开放部分的自评不能覆盖它。家长批改仍以原稿为准。
export function fixedFieldResult(q: Question, parts: string[]) {
  const index = q.fields.findIndex(field => field.fixedAnswer !== undefined)
  if (index < 0 || !parts[index]) return
  const field = q.fields[index]
  return { label: field.before, correct: parts[index] === field.fixedAnswer }
}

export function assess(sheet: Sheet, index: number, answers: Answers, review?: Review) {
  const q = sheet.questions[index]
  if (review?.manualId) {
    return review.result === '正确' ? '答对了' : review.result === '错误' ? '再想想' : '待复核'
  }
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
  if (entries.some(e => e?.paper?.some(m => !m.char || m.char === '□'))) return '请确认'
  if (q.region) {
    if (!entries[0]?.strokes.length && !(q.sentenceBoard && entries[0]?.text.trim())) return '未做'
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
  if (fixedFieldResult(q, parts)?.correct === false) return '再想想'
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

// The same gate is applied to the published question on the server.
export function supportsParentReview(q: Question, readingPage?: number) {
  if (q.guide || q.region || q.stroke || q.readingControl || !q.fields.length ||
      q.fields.some(field => field.kind === 'choice' || field.options) || q.daily?.given.every(Boolean)) return false
  return !!readingPage || q.fields.some(field => field.kind === 'hanzi' || field.kind === 'sentence')
}

export function canAutoCheck(q: Question) {
  return !!q.match && !q.open && !q.guide && !q.region && !q.stroke && !q.reviewOnly && !q.selfOnly &&
    q.readingControl?.kind !== 'mark' && q.fields.every(field =>
      field.kind !== 'sentence' && !field.optionalTens && !field.variableLength)
}

// 只由本次作答触发，恢复进度、切题和预览既有答案都不能触发结算。
export function autoCheck(sheet: Sheet, state: Practice, index: number) {
  const q = sheet.questions[index]
  if (!canAutoCheck(q) || state.reviews[index]?.manualId) return state
  const checked = forCheck(sheet, state, [index])
  const status = assess(sheet, index, checked.answers)
  if (!graded(status) && status !== '换个算式') return checked
  // 拼音输入仍可能是半个音节。完整带调音节或题目接受的数字声调才可提交。
  if (status !== '答对了' && cells(q,index).some(({field,key}) => field.kind === 'pinyin' &&
    !field.syllables?.includes(state.answers[key]?.text ?? '') &&
    !/^[a-zü]+[1-5]$/i.test(state.answers[key]?.text.trim() ?? ''))) return state
  return { ...checked, checked: { ...state.checked, [index]: true } }
}

export function nextAutoQuestion(sheet: Sheet, state: Practice, autoSkip: boolean) {
  for (let i = state.index + 1; i < sheet.questions.length; i++) {
    const status = assess(sheet,i,state.answers,state.reviews[i])
    if (!(state.checked[i] && graded(status)) && !(autoSkip && status === '选写')) return i
  }
  return -1
}

export function questionLabel(status: Status, checked: boolean) {
  return !checked && (graded(status) || status === '待复核' || status === '换个算式') ? '已填' : status
}

// 固定格和阅读填空实时展示转录。手动确认的文字始终可见。
export function visibleText(entry: Entry | undefined, showInk: boolean) {
  return entry?.strokes.length && !entry.confirmed && !showInk ? '' : entry?.text ?? ''
}

export function inkCandidates(entry: Entry) {
  return Array.from(new Set([entry.vision, entry.trace, entry.ocr, entry.word, ...(entry.candidates ?? [])]
    .filter((value): value is string => !!value))).slice(0, 4)
}

// 只在本题向后找空格。可变长度的词只展开当前词的续写格。
export function nextReadingBlank(list: Cell[], answers: Answers, from: number) {
  return list.findIndex((cell, i) => {
    if (i <= from || cell.given) return false
    if (cell.field.variableLength && cell.offset > 0 && cell.field !== list[from].field) return false
    const entry = answers[cell.key]
    return !entry?.strokes.length && !entry?.text.trim()
  })
}

export function canAdvanceHanzi(q: Question) {
  return !!q.match && !q.open && !q.reviewOnly && !q.selfOnly && q.fields.length === 1 &&
    q.fields[0].kind === 'hanzi' && !q.fields[0].variableLength
}

// 识别结束后才使用题目规则，限定在有确定答案的单字和词语题。
export function advanceHanzi(sheet: Sheet, state: Practice, cell: Cell, autoSkip: boolean) {
  const { index,answers } = state
  const q = sheet.questions[index]
  if (index !== cell.question || !canAdvanceHanzi(q)) return state
  const list = cells(q,index)
  const required = list.filter(c => !c.given)
  // 已填的位置必须属于同一个可接受词，避免把两种同音答案拼在一起。
  const matches = q.reference.split(' / ').some(word => {
    const chars = Array.from(word)
    return chars.length === list.length && list.every(c => {
      const entry = answers[c.key]
      if (c.given) return chars[c.offset] === c.given
      if (!entry) return c.key !== cell.key
      return !entry.reading && entry.text === chars[c.offset]
    })
  })
  if (!matches) return state
  const empty = required.find(c => c.offset > cell.offset && !answers[c.key]) ?? required.find(c => !answers[c.key])
  if (empty) return { ...state, active: empty.offset }
  if (assess(sheet,index,answers) !== '答对了') return state
  const checked = { ...state.checked, [index]: true }
  const next = nextAutoQuestion(sheet,state,autoSkip)
  return next >= 0 ? { ...state, checked, index: next, active: 0 } : { ...state, checked }
}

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
