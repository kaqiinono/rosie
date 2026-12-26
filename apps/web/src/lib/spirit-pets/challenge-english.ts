import type { SupabaseClient } from '@supabase/supabase-js'
import type { GrammarExerciseGroup } from '@rosie/english/grammar/types'
import { hardWordKey } from '@rosie/english/utils/hard-words'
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
    wordKind: labels(['选词义','单词拼写','例句填空']),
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

type Word = Position & { id: string; word: string; display_chinese_def: string; display_explanation: string;
  example: string; practice_sense_id: string; spelling_group_id: string }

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
    const word = q.key.startsWith('meaning:') ? q.prompt : /^(spelling|cloze):/.test(q.key) ? q.answer : ''
    if (word && saved.has(hardWordKey(word))) evidence.favorites.push(q.key)
  }
}

export async function englishBank({ db,rule }: Bank) {
  const items: Question[] = []
  if (rule.sources.includes('words')) {
    const rows = await pages<Word>(offset => {
      let query = db.from('vocabulary_positions')
        .select('id,stage,unit,lesson,word,display_chinese_def,display_explanation,example,practice_sense_id,spelling_group_id')
        .is('archived_at',null)
      if (rule.filters.stage?.length && !rule.filters.stage.includes('未分组')) query = query.in('stage',rule.filters.stage)
      return query.order('id').range(offset,offset+999)
    })
    const vocab = rows.filter(p => includes(rule,'stage',stageName(p)) && includes(rule,'unit',positionId(p))).map(p => ({
      ...p, word: p.word.trim(), meaning: (p.display_chinese_def || p.display_explanation || '').trim(),
    })).filter(p => p.word && p.word.length <= 160 && p.meaning && p.meaning.length <= 160)
    const alternatives = shuffle([...new Set(vocab.map(w => w.meaning))])
    for (const p of vocab) {
      const { word,meaning } = p
      const base = { subject:'english' as const, topic: hardWordKey(word), hint: '想想这个单词在课文中的用法。' }
      if (includes(rule,'wordKind','选词义') && alternatives.length > 1) {
        const start = Math.floor(Math.random() * alternatives.length)
        const others = Array.from({ length: Math.min(4,alternatives.length) },(_,i) => alternatives[(start+i)%alternatives.length])
        items.push({ ...base, key:'meaning:' + (p.practice_sense_id || p.id), kind:'choice', prompt:word, answer:meaning,
          choices: shuffle([meaning,...others.filter(v => v !== meaning).slice(0,3)]), label:'选择正确的意思' })
      }
      const spelling = 'spelling:' + (p.spelling_group_id || p.id)
      if (includes(rule,'wordKind','单词拼写')) items.push({ ...base, key:spelling,
        kind:'word', prompt:meaning, answer:word, label:'拼出这个英语单词' })
      const sentence = p.example?.trim() ?? ''
      const at = sentence.toLowerCase().indexOf(word.toLowerCase())
      if (includes(rule,'wordKind','例句填空') && at >= 0 && sentence.length <= 180 && !/[<>]/.test(sentence) &&
        !/[a-z]/i.test(sentence[at-1] ?? '') && !/[a-z]/i.test(sentence[at+word.length] ?? '') &&
        !sentence.slice(at+word.length).toLowerCase().includes(word.toLowerCase())) {
        items.push({ ...base, key:'cloze:' + p.id, kind:'word', answer:word, label:'补全例句中的单词',
          prompt: sentence.slice(0,at) + '____' + sentence.slice(at+word.length) + '\n' + meaning })
      }
    }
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
