import catalog from './catalog.json'
import { accumulationCatalog, accumulationId, type AccumulationScores, type Section } from './accumulation/catalog'
export { accumulationId, topics as accumulationTopics, modes as accumulationModes, type Section as AccumulationSection, type AccumulationScores } from './accumulation/catalog'
export { scanFigures } from './math-figures'
import { mathReviewBook,mathQuestions } from './math-review'
export * from './math-review'
export * from './math-work'
export { skillNames } from './math-variants'
export { mathChoices, pageChoices } from './choices'
export type { WorkbookChoice } from './choices'
export { pageNotes, regionPolicy } from './corrections'

export type Box = [number, number, number, number]
export type Page = {
  accumulation?: Section
  key: string
  group: string
  page: number
  image: string
  refs: string[]
  rotateAnswer?: -90 | 90
  sample: number | null
  words: [string, Box][]
  regions: [string, Box][]
}
export const stageLabels = {
  g1a:'一年级上册', g1b:'一年级下册', g2a:'二年级上册', g2b:'二年级下册',
  g3a:'三年级上册', g3b:'三年级下册', g4a:'四年级上册', g4b:'四年级下册',
  g5a:'五年级上册', g5b:'五年级下册', g6a:'六年级上册', g6b:'六年级下册',
}
type Stage = keyof typeof stageLabels
export type Book = { id: string; title: string; subject: '语文' | '数学'; stage: Stage; pages: Page[]; continuous?: boolean }
type CatalogBook = Book & { groupStages?: Record<string, Stage> }
export type Summary = {
  accumulation?: AccumulationScores
  count: number
  complete: number
  correct: number
  assessed: number
  wrong: number[]
  pending: number[]
  done: boolean
}
export type RecordRow = { page_key: string; revision?: number; updated_at: string; summary: Summary }
// Keep the published page URL, plan and moderation key. Never read scan-era field indices as text answers.
export const isTenPage = (key:string) => /^g2a-math-\d+$/.test(key)
export const progressKey = (key:string) => isTenPage(key) ? key.replace('math-','math-text-') : key
export function currentRecords(records:RecordRow[]) {
  return records.filter(row=>!isTenPage(row.page_key)).map(row=>
    /^g2a-math-text-\d+$/.test(row.page_key) ? {...row,page_key:row.page_key.replace('math-text-','math-')} : row)
}
export type Plan = { page_key: string; planned_on: string }
export type Moderation = { page_key: string; status: 'published' | 'reviewed' | 'hold'; note: string }

// A mixed book has one shelf entry per stage. Keep the original page objects and keys.
function splitByStage({groupStages,...book}: CatalogBook): Book[] {
  if (book.id === accumulationId) return [accumulationCatalog(book)]
  if (!groupStages) return [book]
  const groups = new Map<Stage,Page[]>()
  for (const page of book.pages) {
    const stage = groupStages[page.group] ?? book.stage
    const list = groups.get(stage) ?? []
    list.push(page)
    groups.set(stage,list)
  }
  return Array.from(groups,([stage,pages])=>({...book,stage,pages}))
}

export const books = [...(catalog as CatalogBook[]).flatMap(splitByStage),mathReviewBook]
export const pages = books.flatMap(book => book.pages)
export const pageByKey = new Map(pages.map(page => [page.key,page]))
export const bookByPage = new Map(books.flatMap(book => book.pages.map(page => [page.key,book] as const)))
export const shelfHref = (book: Book) => '/workbook?book='+book.id+'&stage='+book.stage
export const pageLabel = (page: Page) => page.accumulation || mathQuestions(page) ? page.group : page.group + ' · P' + page.page
export const isGuide = (page:Page) => ['g2a-sprint-3','g2a-sprint-5','g2a-sprint-7','g2a-sprint-9','g2a-sprint-13','g2a-sprint-15'].includes(page.key)

// records 按最近保存时间倒序。续练时保留上次未交的页，交完再顺序找下一页，最后补前面的漏页。
export function resumePage(book: Book, records: RecordRow[], hidden: Set<string>, completed?: Page) {
  const available = book.pages.filter(page => !hidden.has(page.key))
  const saved = new Map(records.map(row => [row.page_key, row.summary]))
  const latest = records.find(row => available.some(page => page.key === row.page_key))
  const index = available.findIndex(page => page.key === (completed?.key ?? latest?.page_key))
  const start = index < 0 ? 0 : completed || latest?.summary.done ? index + 1 : index
  return [...available.slice(start), ...available.slice(0, start)].find(page =>
    page.key !== completed?.key && !saved.get(page.key)?.done)
}

export function schedule(book: Book, start: string, hidden: Set<string>) {
  if (book.continuous) return []
  const days = [...new Set(book.pages.map(p => p.group))]
  return book.pages.filter(p => !hidden.has(p.key)).map(p => {
    const date = new Date(start + 'T00:00:00Z')
    date.setUTCDate(date.getUTCDate() + days.indexOf(p.group))
    return { page_key: p.key, planned_on: date.toISOString().slice(0,10) }
  })
}

// 汇总可见页。当前页可能尚未同步，必须覆盖而非叠加书架上的旧成绩。
export function bookScore(pages: Page[], records: RecordRow[], current: Page, summary: Summary) {
  const saved = new Map(records.map(row => [row.page_key, row.summary]))
  saved.set(current.key, summary)
  const score = { correct: 0, graded: 0, pending: 0 }
  for (const page of pages) {
    const row = saved.get(page.key)
    if (!row?.done) return
    score.correct += row.correct
    score.graded += row.assessed
    score.pending += row.pending.length
  }
  return score
}

// Keep wrong answers during edits. Submitted pending items belong only in review.
export function progress(statuses: string[], checked: Record<number,boolean>, previous: number[]): Summary {
  const wrong = new Set(previous)
  const pending: number[] = []
  let correct = 0, assessed = 0, complete = 0, submitted = 0
  statuses.forEach((s,i) => {
    // 整题都是选写格时无需提交，保留原题位但不进入批改分母。
    if (s === '选写') { complete++; submitted++; wrong.delete(i); return }
    if (!['答对了','再想想','待复核','已读'].includes(s)) return
    complete++
    if (!checked[i]) return
    submitted++
    if (s === '已读') return
    if (s === '待复核') { pending.push(i); wrong.delete(i); return }
    assessed++
    if (s === '答对了') { correct++; wrong.delete(i) }
    else wrong.add(i)
  })
  return { count: statuses.length, correct, assessed, complete, wrong: [...wrong], pending, done: submitted === statuses.length }
}
