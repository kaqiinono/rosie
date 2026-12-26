import type { ReviewItem } from '../final-review/types'
import type { SpecialAttempt } from '../special/types'
import { specialKindLabels } from '../special/types'
import type { ChineseBookSlug } from '../utils/chinese-books'
import type { PinyinWriteQuizItem } from '../utils/chinese-pinyin-write-helpers'
import { buildPinyinOptions, hashSeed } from '../utils/chinese-helpers'

export type WorkbookQuestion = { type: 'workbook'; page: string; index: number; kind: string }
export type QuestionPayload =
  | { type: 'choice'; prompt: string; answer: string; options: string[]; lesson?: string }
  | { type: 'write'; char: string }
  | { type: 'word'; item: PinyinWriteQuizItem }
  | { type: 'review'; item: ReviewItem; kind: string; target: string | null }
  | { type: 'special'; source: string }
  | WorkbookQuestion

export type Favorite = {
  book: ChineseBookSlug
  question_key: string
  category: string
  title: string
  payload: QuestionPayload
}

export function writingFavorite(book: ChineseBookSlug, char: string): Favorite {
  return { book, question_key: 'write:' + char, category: '笔顺书写', title: char, payload: { type:'write', char } }
}

export function soundFavorite(book: ChineseBookSlug, item: {
  char: string; pinyin: string; phrases?: string[]; alternatives?: string[]
}, pool: string[], options?: string[]): Favorite {
  const prompt = '给“' + item.char + '”选读音' + (item.phrases?.length ? ' · ' + item.phrases.slice(0,3).join('、') : '')
  return { book, question_key: 'recognize:' + item.char + ':' + item.pinyin, category: '生字认读', title: prompt,
    payload: { type: 'choice', prompt, answer: item.pinyin,
      options: options ?? buildPinyinOptions(item, pool, hashSeed(item.char, 7)) } }
}

export function specialFavorite(book: ChineseBookSlug, attempt: Pick<SpecialAttempt,'id' | 'question'>): Favorite {
  const q = attempt.question
  const line = q.recitationGroup || q.kind === 'poem' || q.kind === 'accumulation'
  const stroke = q.choice?.strokeNumber
  const title = line ? q.title + ' · ' + (q.answerText ?? q.answer)
    : q.answer + (stroke ? ' · 第 ' + stroke + ' 笔' : '') + ' · ' + q.title
  return { book, question_key: 'special:' + q.key + (stroke ? ':' + stroke : ''),
    title, category: specialKindLabels[q.kind], payload: { type:'special', source: attempt.id } }
}
