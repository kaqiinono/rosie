import type { SupabaseClient } from '@supabase/supabase-js'
import type { GrammarExerciseGroup } from '@rosie/english/grammar/types'
import { hardWordKey } from '@rosie/english/utils/hard-words'
import type { WordEntry } from '@rosie/core'
import { PLAN_QUESTION_PROFILES } from '@rosie/english/utils/englishQuestionTypes'
import { findPassage, findSentenceForWord } from '@rosie/english/utils/reading-data'
import { acceptedSpellings, normalizeSpelling } from '@rosie/english/utils/spellingAnswers'
import { spellingPool } from '@rosie/english/utils/spellingTraining'
import { normalizeWordForms } from '@rosie/english/utils/word-forms'
import { createExampleQuestionPicker } from '@rosie/english/word-rounds/example-question'
import type { Bank } from './challenge-bank'
import { includes, type Catalog, type Rule } from './challenge-rules'
import { shuffle, type Question } from './questions'

type Position = { stage: string; unit: string; lesson: string }
const stageName = (p: Position) => p.stage || '未分组'
const positionId = (p: Position) => [stageName(p),p.unit,p.lesson].filter(Boolean).join(' · ')
const labels = (values: string[]) => Array.from(new Set(values)).sort((a,b) => a.localeCompare(b,'en',{ numeric: true }))
  .map(id => ({ id, label: id }))
async function houhaiCatalog() {
  const { houhaiLessons } = await import('@rosie/english/grammar/houhai-grammar')
  return houhaiLessons.flatMap(({ passage, sections, code }) => sections.map(section => ({
    id: passage.key + ':' + section.id, label: code + ' · ' + (section.titleZh || section.title), section,
  })))
}

async function pages<T>(read: (offset: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const result: T[] = []
  for (;;) {
    const { data,error } = await read(result.length)
    if (error || !data) throw error
    result.push(...data)
    if (data.length < 1000) return result
  }
}

export async function englishCatalog(db: SupabaseClient): Promise<Catalog> {
  const [positions,units] = await Promise.all([
    pages<Position>(offset => db.from('vocabulary_positions').select('stage,unit,lesson')
      .is('archived_at',null).order('id').range(offset,offset+999)),
    db.from('grammar_units').select('book,unit_number,title_zh,title').order('book').order('unit_number'),
  ])
  if (units.error) throw units.error
  return {
    stage: labels(positions.map(stageName)),
    unit: labels(positions.map(positionId)).map(o => ({ ...o, parent: o.id.split(' · ')[0] })),
    wordKind: (['E','F'] as const).map(id => ({ id, label: id + ' · ' + PLAN_QUESTION_PROFILES[id].label })),
    grammarKind: labels(['选择题','填空题']),
    houhai: (await houhaiCatalog()).map(({id,label}) => ({ id,label })),
    cambridge: units.data.map(u => ({ id: u.book + ':' + u.unit_number,
      label: u.book + ' · Unit ' + u.unit_number + ' · ' + (u.title_zh || u.title) })),
  }
}

function grammar(items: Question[], rule: Rule, prefix: string, groups: GrammarExerciseGroup[], topic: string) {
  if (!Array.isArray(groups)) return
  groups.forEach((group,index) => {
    if (group.figure || !Array.isArray(group.items)) return
    for (const item of group.items) {
      if (item.type !== 'fill_blank' && item.type !== 'multiple_choice') continue
      const choice = item.type === 'multiple_choice'
      if (!includes(rule,'grammarKind',choice ? '选择题' : '填空题')) continue
      const answer = item.answer?.trim()
      if (!answer || answer.length > 160 || /[\n|/]/.test(answer) || !item.prompt?.trim() ||
        item.acceptedAnswerSets?.some(set => set.length !== 1 || set[0] !== answer)) continue
      if (choice && (!item.options?.includes(answer) || item.options.some(v => v.length > 160))) continue
      if (!choice && item.prompt.match(/_{2,}/g)?.length !== 1) continue
      items.push({ subject:'english', key: prefix + ':' + index + ':' + item.number, topic,
        prompt: [group.instruction,item.prompt].filter(Boolean).join('\n'), kind: choice ? 'choice' : 'word',
        choices: choice ? item.options ?? undefined : undefined, answer,
        label: choice ? '选择正确答案' : '补全句子', hint: '先看主语和时间词，再检查单词的形式。' })
    }
  })
}

type Entry = WordEntry & { id: string; receiptKeys?: string[] }
type Word = Position & { id: string; word: string; display_chinese_def: string; display_explanation: string;
  example: string | null; practice_sense_id: string | null; spelling_group_id: string | null
  word_forms: unknown; accepted_spellings: string[] | null; case_sensitive: boolean }

export async function addSavedWords({ db,owner,evidence }: Bank, items: Question[]) {
  const read = (table: string) => pages<{ term:string }>(offset => db.from(table).select('term')
    .eq('user_id',owner).order('term').range(offset,offset+999))
  const [stories,reading,films] = await Promise.all([
    read('story_sentence_difficult_words'), read('english_reading_hard_words'),
    pages<{ detail:string; item_key:string }>(offset => db.from('theater_study_items')
      .select('detail,item_key').eq('user_id',owner).eq('kind','word').order('film_id').order('item_key').range(offset,offset+999)),
  ])
  const saved = new Set([...stories,...reading].map(row => hardWordKey(row.term)))
  for (const film of films) saved.add(hardWordKey(film.detail || film.item_key))
  for (const q of items) {
    if (q.english && q.topic && [q.topic, ...acceptedSpellings(q.topic), q.answer].some(w => saved.has(hardWordKey(w)))) {
      evidence.favorites.push(q.key)
    }
  }
}

// The default pool contains receipts, not lesson coordinates. Only enrich a receipt
// with its own catalog position. Its original example can still supply F without a match.
async function vocabulary({ db, rule, pool }: Bank) {
  const learned = !rule.sources.length
  const terms = [...new Set(pool.english.map(item => item.word))]
  if (learned && !terms.length) return []
  const read = (words?: string[]) => pages<Word>(offset => {
    let query = db.from('vocabulary_positions')
      .select('id,stage,unit,lesson,word,display_chinese_def,display_explanation,example,practice_sense_id,spelling_group_id,word_forms,accepted_spellings,case_sensitive')
      .is('archived_at',null)
    if (words) query = query.in('word',words)
    else if (rule.filters.stage?.length && !rule.filters.stage.includes('未分组')) {
      query = query.in('stage',rule.filters.stage)
    }
    return query.order('id').range(offset,offset+999)
  })
  const toEntry = (p: Word): Entry => ({
    id:p.id, stage:p.stage, unit:p.unit, lesson:p.lesson, word:p.word.trim(),
    explanation:p.display_explanation || '', chineseDef:p.display_chinese_def || undefined,
    example:p.example || undefined, practiceSenseId:p.practice_sense_id || undefined,
    spellingGroupId:p.spelling_group_id || undefined, wordForms:normalizeWordForms(p.word_forms),
    acceptedSpellings:p.accepted_spellings ?? undefined, caseSensitiveSpelling:p.case_sensitive,
  })
  if (!learned) {
    const rows = await read()
    return rows.filter(p => includes(rule,'stage',stageName(p)) && includes(rule,'unit',positionId(p))).map(toEntry)
  }

  // Keep requests bounded for large histories without fetching the entire catalog.
  const batches: string[][] = []
  let size = 0
  for (const term of terms) {
    const length = encodeURIComponent(term).length + 9
    if (!batches.length || size + length > 4000) {
      batches.push([])
      size = 0
    }
    batches[batches.length - 1].push(term)
    size += length
  }
  const rows: Word[] = []
  for (let i = 0; i < batches.length; i += 4) {
    rows.push(...(await Promise.all(batches.slice(i,i+4).map(read))).flat())
  }
  const positions = new Map<string, Word>()
  const positionKey = (key: string, word: string, example: string | null) => JSON.stringify([key,word,example])
  for (const row of rows) {
    for (const key of ['meaning:' + (row.practice_sense_id || row.id), 'spelling:' + (row.spelling_group_id || row.id)]) {
      positions.set(positionKey(key,row.word,row.example),row)
    }
  }
  const entries = new Map<string,Entry>()
  for (const item of pool.english) {
    const position = positions.get(positionKey(item.key,item.word,item.example))
    if (position) {
      entries.set(position.id,toEntry(position))
      continue
    }
    const fallback = JSON.stringify([item.word,item.example])
    const previous = entries.get(fallback)
    if (previous?.receiptKeys) {
      previous.receiptKeys.push(item.key)
      if (item.key < previous.id) previous.id = item.key
    } else {
      entries.set(fallback,{
        id:item.key, receiptKeys:[item.key], word:item.word, unit:'', lesson:'', example:item.example ?? undefined,
        explanation:item.meaning ?? '',
      })
    }
  }
  return [...entries.values()]
}

function contextQuestions(words: Entry[], rule: Rule, aliases: Map<string,string>) {
  const items: Question[] = []
  const seen = new Map<string,string>()
  const pick = createExampleQuestionPicker(words, Math.floor(Math.random() * 2 ** 32))
  const allow = (type: 'E' | 'F') => !rule.sources.length || includes(rule,'wordKind',type)
  for (const [index, word] of words.entries()) {
    if (!word.word || word.word.length > 160) continue
    const passage = allow('E') && word.stage && findPassage(word.stage,word.unit,word.lesson)
    const sentence = passage && findSentenceForWord(passage,word)?.sentence
    // Use the same word-form matcher and distractors for both sources. Never ask for the
    // dictionary form if the blank in the source sentence was a plural or a past tense.
    const e = sentence ? pick({ ...word, example:sentence },index) : undefined
    const f = allow('F') ? pick(word,index) : undefined
    const keys: Partial<Record<'E' | 'F',string>> = {}
    for (const [type,material] of [['E',e],['F',f]] as const) {
      if (!material) continue
      const { prompt, clue } = material
      const answer = normalizeSpelling(material.answer,true)
      if (!answer || answer.length > 160 || /[()<>]/.test(answer) || /[<>]/.test(prompt) ||
        prompt.match(/_{2,}/g)?.length !== 1) continue
      const spellings = acceptedSpellings(word).filter(w => w && w.length <= 160 && !/[()<>]/.test(w))
      const variants = spellings.some(w => normalizeSpelling(w) === normalizeSpelling(answer))
        ? spellings.filter(w => normalizeSpelling(w) !== normalizeSpelling(answer)) : []
      const choices = [...new Set(material.options.map(w => normalizeSpelling(w,true))
        .filter(w => w && w.length <= 160 && !/[()<>]/.test(w)))]
      if (choices.length < 2 || !choices.includes(answer)) continue
      // Only the original sentence and its blank identify an exercise, regardless of input mode.
      const signature = JSON.stringify([hardWordKey(prompt),normalizeSpelling(answer)])
      const key = (type === 'E' ? 'passage:' : 'cloze:') + word.id
      const existing = seen.get(signature)
      keys[type] = existing ?? key
      if (existing) {
        aliases.set(key,existing)
        continue
      }
      seen.set(signature,key)
      const letters = shuffle(spellingPool([answer,...variants],undefined,6,undefined,[],index))
      items.push({
        subject:'english', kind:'word', key, topic:hardWordKey(word.word), prompt, choices, answer,
        label:type + ' · ' + PLAN_QUESTION_PROFILES[type].label,
        english:{ type, letters, clue, hasVariants:variants.length > 0 || undefined },
        englishVariants:variants.length ? variants : undefined,
        hint:'首字母是 ' + answer[0] + '，注意句子里的词形。',
      })
    }
    // Receipts guide ranking only. Never let a selection in a context exercise
    // mark a native spelling or meaning mistake as corrected or mastered.
    const first = keys.E ?? keys.F
    if (!first) continue
    if (word.receiptKeys) {
      for (const key of word.receiptKeys) aliases.set(key,first)
    } else {
      aliases.set('meaning:' + (word.practiceSenseId || word.id),first)
      aliases.set('spelling:' + (word.spellingGroupId || word.id),keys.F ?? first)
    }
  }
  return items
}

export async function englishBank(bank: Bank, aliases = new Map<string,string>()) {
  const { db,rule } = bank
  const items: Question[] = []
  if (!rule.sources.length || rule.sources.includes('words')) {
    items.push(...contextQuestions(await vocabulary(bank),rule,aliases))
  }
  if (rule.sources.includes('houhai')) {
    for (const {id,section} of await houhaiCatalog()) if (includes(rule,'houhai',id)) {
      grammar(items,rule,'houhai:' + id,section.groups,section.topic || id)
    }
  }
  if (rule.sources.includes('cambridge')) {
    const selected = rule.filters.cambridge
    let query = db.from('grammar_units').select('book,unit_number,exercises')
    if (selected?.length) query = query.in('book',[...new Set(selected.map(s => s.split(':')[0]))])
      .in('unit_number',[...new Set(selected.map(s => Number(s.split(':')[1])))])
    const { data,error } = await query
    if (error) throw error
    for (const u of data) {
      const id = u.book + ':' + u.unit_number
      if (includes(rule,'cambridge',id)) grammar(items,rule,'cambridge:' + id,u.exercises,id)
    }
  }
  return items
}
