import catalog from './catalog.json'
export { mathChoices } from './choices'
export { pageNotes, regionPolicy } from './corrections'

export type Box = [number, number, number, number]
export type Page = {
  key: string
  group: string
  page: number
  image: string
  refs: string[]
  sample: number | null
  words: [string, Box][]
  regions: [string, Box][]
}
export type Book = { id: string; title: string; pages: Page[] }
export type Summary = {
  count: number
  complete: number
  correct: number
  assessed: number
  wrong: number[]
  pending: number[]
  done: boolean
}
export type RecordRow = { page_key: string; updated_at: string; summary: Summary }
export type Plan = { page_key: string; planned_on: string }
export type Moderation = { page_key: string; status: 'published' | 'reviewed' | 'hold'; note: string }

export const books = catalog as Book[]
export const pages = books.flatMap(book => book.pages)
export const pageByKey = new Map(pages.map(page => [page.key,page]))
export const pageLabel = (page: Page) => page.group + ' · P' + page.page
export const isGuide = (page:Page) => ['g2a-sprint-3','g2a-sprint-5','g2a-sprint-7','g2a-sprint-9','g2a-sprint-13','g2a-sprint-15'].includes(page.key)

export function schedule(book: Book, start: string, hidden: Set<string>) {
  const days = [...new Set(book.pages.map(p => p.group))]
  return book.pages.filter(p => !hidden.has(p.key)).map(p => {
    const date = new Date(start + 'T00:00:00Z')
    date.setUTCDate(date.getUTCDate() + days.indexOf(p.group))
    return { page_key: p.key, planned_on: date.toISOString().slice(0,10) }
  })
}

// Keep wrong answers during edits. Submitted pending items belong only in review.
export function progress(statuses: string[], checked: Record<number,boolean>, previous: number[]): Summary {
  const wrong = new Set(previous)
  const pending: number[] = []
  let correct = 0, assessed = 0, complete = 0, submitted = 0
  statuses.forEach((s,i) => {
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
