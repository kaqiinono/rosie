import type { SupabaseClient } from '@supabase/supabase-js'
import { buildSpecialBank, isCharHeld, isTextHeld, readSpecialCatalog, resolveCharacterChoice, sharedReviewIds,
  specialKindLabels, specialKindsForBook, type ChineseBookSlug } from '@rosie/chinese/special-bank'
import { languageItems, readingItems } from '@rosie/chinese/review-material'
import type { Bank } from './challenge-bank'
import type { ChineseFavorites } from './challenge-chinese-favorites'
import { includes, type Catalog, type Rule } from './challenge-rules'
import { questions, shuffle, type Question } from './questions'

const books = [
  { id:'g1b', label:'一下', grade:1, semester:'下' },
  { id:'g2a', label:'二上', grade:2, semester:'上' },
  { id:'g2b', label:'二下', grade:2, semester:'下' },
] as const
const reviews = [...languageItems,...readingItems].filter(q => q.choices?.includes(q.answer) &&
  q.choices.every(c => c.length <= 160))
const units = [1,2,3,4,5,6,7,8]
const local = (key: string) => key.split('::').at(-1)!

export async function chineseCatalog(db: SupabaseClient): Promise<Catalog> {
  const { data,error } = await db.from('chinese_lessons').select('lesson_key,unit,lesson_title,grade,semester').order('sort_order')
  if (error) throw error
  return {
    book: books.map(({id,label}) => ({ id,label })),
    cnUnit: units.map(unit => ({ id:String(unit), label:'第 ' + unit + ' 单元' })),
    cnLesson: books.flatMap(b => data.filter(l => l.grade === b.grade && l.semester === b.semester)
      .map(l => ({ id:b.id + ':' + local(l.lesson_key), parent:b.id, label:b.label + ' · 第 ' + l.unit + ' 单元 · ' + l.lesson_title }))),
    cnKind: ['拼音选择','选字组词'].map(id => ({id,label:id})),
    special: Object.entries(specialKindLabels).filter(([key]) => key !== 'character')
      .map(([id,label]) => ({ id,label:label.replace('书写','').replace('默写','填空') })),
    review: [...new Set(reviews.map(q => q.group))].map(id => ({id,label:id})),
  }
}

function selected(rule: Rule, book: ChineseBookSlug, unit: number, lesson?: string) {
  return includes(rule,'book',book) && includes(rule,'cnUnit',String(unit)) &&
    includes(rule,'cnLesson',lesson && book + ':' + local(lesson))
}

async function characters({ db,rule,pool }: Bank, book: typeof books[number], holds: string[], favorites?: ChineseFavorites) {
  const [lessons,profiles] = await Promise.all([
    db.from('chinese_lessons').select('lesson_key,unit,chinese_lesson_chars(char_key,pinyin_in_lesson)')
      .eq('grade',book.grade).eq('semester',book.semester),
    db.from('chinese_char_entries').select('char_key,char,pinyin,pinyin_alt,phrases')
      .eq('grade',book.grade).eq('semester',book.semester),
  ])
  if (lessons.error || profiles.error) throw lessons.error ?? profiles.error
  const chars = new Map(profiles.data.map(p => [p.char_key,p]))
  const entries = new Map<string,typeof pool.chinese[number]>()
  for (const row of lessons.data) {
    if (!selected(rule,book.id,row.unit,row.lesson_key)) continue
    for (const placement of row.chinese_lesson_chars) {
      const entry = chars.get(placement.char_key)
      if (!entry || entry.pinyin_alt?.length || isCharHeld(holds,row.lesson_key,entry.char)) continue
      const key = placement.char_key + '::pinyin'
      entries.set(key,{ key,char:entry.char,pinyin:placement.pinyin_in_lesson || entry.pinyin,
        phrases:entry.phrases?.filter((p: string) => !isTextHeld(holds,row.lesson_key,p)) })
    }
  }
  const items = await questions({ ...pool,chinese:[...entries.values()] },'chinese',false,favorites?.keys)
  return items.filter(q => includes(rule,'cnKind',q.advanced ? '选字组词' : '拼音选择'))
    .map(q => ({ ...q,topic:q.key.split('::').slice(0,-1).join('::') }))
}

export async function chineseBank(bank: Bank, favorites?: ChineseFavorites) {
  const { db,owner,rule,evidence } = bank
  const items: Question[] = []
  const { data:held,error } = await db.rpc('chinese_review_holds')
  if (error) throw error
  const review = (rule.sources.includes('special') || rule.sources.includes('review')) && includes(rule,'book','g2a')
    ? await db.from('chinese_final_review').select('practiced,results').eq('user_id',owner).eq('book','g2a').maybeSingle()
    : null
  if (review?.error) throw review.error
  function recordReview(id: string, key: string) {
    const mark = review?.data?.results?.[id] ?? review?.data?.results?.['ex-' + id]
    const done = review?.data?.practiced?.[id] || review?.data?.practiced?.['ex-' + id]
    if (mark || done) evidence.history.push([key,mark === 'wrong' ? 1 : 0,mark === 'correct' || (!mark && !!done)])
  }
  const pending = new Set<string>()
  if (rule.sources.includes('special')) {
    const rows = await db.from('chinese_special_attempts').select('question_key').eq('user_id',owner).eq('pending',true)
    if (rows.error) throw rows.error
    for (const row of rows.data) pending.add(row.question_key)
  }
  for (const book of books) {
    const id = book.id
    if (!includes(rule,'book',id)) continue
    const holds = held?.[id] ?? []
    if (rule.sources.includes('chars')) items.push(...await characters(bank,book,holds,favorites))
    if (!rule.sources.includes('special')) continue
    const data = await readSpecialCatalog(db,id)
    const kinds = specialKindsForBook(id).filter(kind => kind !== 'character' && includes(rule,'special',kind))
    const scope = units.filter(u => includes(rule,'cnUnit',String(u)))
    const lessons = rule.filters.cnLesson?.length ? rule.filters.cnLesson.filter(l => l.startsWith(id + ':')).map(l => l.slice(4)) : undefined
    const source = buildSpecialBank(id,scope,kinds,{ ...data,holds },'lesson',lessons)
    // Divide a complete recitation across all scorable lines, even when a line is pending review.
    const lines = new Map<string,number>()
    for (const q of source) {
      if (q.recitationGroup && Array.from(q.answer).some((_,i) => !q.unlearned?.includes(i))) {
        lines.set(q.recitationGroup,(lines.get(q.recitationGroup) ?? 0)+1)
      }
    }
    for (const q of source) {
      if (pending.has(q.key)) continue
      const base = { subject:'chinese' as const, key:'special:' + q.key, topic:id + ':' + q.unit + ':' + q.kind,
        label:book.label + ' · ' + q.title, hint:'联系课文，想一想学过的字词。' }
      if (q.choicePool) {
        const strokes = favorites?.strokes.get(base.key)
        const { choice } = resolveCharacterChoice(q,crypto.randomUUID(),strokes)
        if (choice?.strokeNumber && strokes?.includes(choice.strokeNumber)) favorites?.keys.add(base.key)
        if (choice) items.push({ ...base, kind:'choice', answer:choice.correct, choices:choice.options,
          prompt:'「' + q.answer + '」的' + (choice.strokeNumber ? '第 ' + choice.strokeNumber + ' 笔' : '部首') + '是什么？' })
        continue
      }
      for (const reviewId of sharedReviewIds(q)) {
        recordReview(reviewId,base.key)
        if (favorites?.keys.has('review:' + reviewId)) favorites.keys.add(base.key)
      }
      const word = q.kind === 'word' || q.kind === 'extension'
      const chars = Array.from(q.answer)
      const blank = chars.map((c,i) => q.unlearned?.includes(i) ? c : '□').join('')
      const answer = chars.filter((_,i) => !q.unlearned?.includes(i)).join('')
      if (!answer || answer.length > 160 || (word && !q.hint)) continue
      const rewardUnits = q.recitationGroup
        ? (q.kind === 'poem' || q.recitationGroup.includes(':poem:') ? 5 : 3) / lines.get(q.recitationGroup)!
        : 2
      items.push({ ...base, kind:'word', answer, rewardUnits, identity: word && id === 'g2a' ? 'dictation:' + q.answer : undefined,
        prompt:[q.idiom?.meaning || q.hint,q.before + blank + q.after].filter(Boolean).join('\n'),
        label:base.label + ' · 只填方框中的汉字' })
    }
  }
  if (rule.sources.includes('review') && includes(rule,'book','g2a')) {
    for (const item of reviews) {
      if (!selected(rule,'g2a',item.unit,item.lessonKey) || !includes(rule,'review',item.group) ||
        item.lessonKey && isTextHeld(held?.g2a,item.lessonKey,[item.study,item.prompt,item.answer,item.passage].join(''))) continue
      const key = 'review:' + item.id
      recordReview(item.id,key)
      items.push({ subject:'chinese', key, topic:item.group, kind:'choice', choices:shuffle(item.choices!),
        prompt:[item.passage,item.prompt].filter(Boolean).join('\n'), answer:item.answer, label:item.group, hint:item.tip })
    }
  }
  return items
}
