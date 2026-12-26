import type { SupabaseClient } from '@supabase/supabase-js'
import { books, isGuide, pageChoices, pageLabel, stageLabels } from '@rosie/workbook'
import { buildSheet } from '@/components/workbook/buildSheet'
import { passages } from '@/components/workbook/reading-passages'
import type { Bank } from './challenge-bank'
import { includes, type Catalog } from './challenge-rules'
import type { Question } from './questions'

type Subject = 'math' | 'chinese'

async function available(db: SupabaseClient, subject: Subject) {
  const { data,error } = await db.from('workbook_moderation').select('page_key').eq('status','hold')
  if (error) throw error
  const hidden = new Set(data.map(row => row.page_key))
  return books.filter(book => book.subject === (subject === 'math' ? '数学' : '语文')).map(book => ({
    id: book.stage + ':' + book.id, label: stageLabels[book.stage] + ' · ' + book.title,
    pages: book.pages.filter(p => !hidden.has(p.key) && !isGuide(p) && (pageChoices(p.key) ||
      p.words.length || p.key.startsWith('g2a-cn-reading-') || p.sample !== null)),
  })).filter(b => b.pages.length)
}

export async function workbookCatalog(db: SupabaseClient, subject: Subject): Promise<Catalog> {
  const list = await available(db,subject)
  return { workbook: list.map(({id,label}) => ({id,label})),
    page: list.flatMap(book => book.pages.map(p => ({ id:p.key, label:pageLabel(p), parent:book.id }))) }
}

// Match whole-word dictation across workbook pages and the G2A special bank, including
// past answers from pages outside the selected scope. Only the selected pages can supply prompts.
export function dictationAliases(evidence: Bank['evidence']) {
  const aliases = new Map<string,string>()
  for (const book of books) {
    if (book.stage !== 'g2a' || book.subject !== '语文') continue
    for (const page of book.pages) {
      if (!/^g2a-cn-(unit-words-)?\d+$/.test(page.key)) continue
      const state = evidence.pages[page.key]
      const words = page.sample === null ? page.words.map(([word]) => word) :
        buildSheet(page,'').questions.map(q => q.daily?.word)
      words.forEach((word,i) => {
        if (!word) return
        const key = 'workbook:' + page.key + ':' + i
        const identity = 'dictation:' + word
        aliases.set(key,identity)
        aliases.set('special:g2a:word:' + word,identity)
        if (!state || state.pending?.includes(i)) return
        const wrong = state.wrong?.includes(i)
        if (wrong || state.checked?.[i]) evidence.history.push([key,wrong ? 1 : 0,!wrong])
      })
    }
  }
  return aliases
}

export async function workbookBank({ db, rule, evidence }: Bank, subject: Subject) {
  const items: Question[] = []
  for (const book of await available(db,subject)) {
    if (!includes(rule,'workbook',book.id)) continue
    for (const page of book.pages) {
      if (!includes(rule,'page',page.key)) continue
      const state = evidence.pages[page.key]
      const sheet = buildSheet(page,'')
      sheet.questions.forEach((q,i) => {
        if (state?.pending?.includes(i) || q.reviewOnly || q.selfOnly || q.open || q.region || q.guide ||
          !q.reference || q.fields.length !== 1 || q.reference.length > 160) return
        const key = 'workbook:' + page.key + ':' + i
        const base = { subject, key, topic: book.id + ':' + page.group,
          label: pageLabel(page), hint: q.stroke?.tip || '再读一次题目，留意要填的位置。' }
        const control = q.readingControl
        if (control?.kind === 'select') {
          const index = q.fields[0].options?.indexOf(control.answer) ?? -1
          if (index < 0 || !control.labels[index]) return
          const passage = passages[page.page-1].map(p => p.join('')).join('\n')
          items.push({ ...base, kind:'choice', prompt:passage + '\n\n' + q.title,
            choices:control.labels, answer:control.labels[index] })
        } else {
          if (control || sheet.readingPage || sheet.width !== 714 || q.crop[1]+q.crop[3] > 1010) return
          const field = q.fields[0]
          const options = field.options
          if (options ? !options.includes(q.reference) : field.kind !== 'hanzi') return
          // A homophone or an optional character needs the workbook's full marking flow.
          if (q.daily && (q.daily.given.some(Boolean) || q.reference !== q.daily.word)) return
          const identity = q.daily ? 'dictation:' + q.daily.word : undefined
          items.push({ ...base, identity, kind:options ? 'choice' : 'word', choices:options,
            prompt:q.title, answer:q.reference, image:{ page:page.key,crop:q.crop,box:field.box } })
        }
        if (q.daily) return
        const wrong = state?.wrong?.includes(i)
        if (wrong || state?.checked?.[i]) evidence.history.push([key,wrong ? 1 : 0,!wrong])
      })
    }
  }
  return items
}
