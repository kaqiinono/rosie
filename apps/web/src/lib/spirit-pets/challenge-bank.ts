import type { SupabaseClient } from '@supabase/supabase-js'
import { conceptKeyOf } from '@rosie/calc/utils/spirit-questions'
import type { Subject } from '../spirit-pets'
import { chineseFavorites, type ChineseFavorites } from './challenge-chinese-favorites'
import { defaults, includes, type Catalog, type Rule, type Settings } from './challenge-rules'
import { questions, type Pool, type Question } from './questions'

type Evidence = {
  history: [string, number, boolean][]
  favorites: string[]
  previous: Question[]
  pages: Record<string, { checked?: Record<number, boolean>; wrong?: number[]; pending?: number[] }>
}

export type Bank = { db: SupabaseClient; owner: string; pool: Pool; rule: Rule; evidence: Evidence }

export async function readSettings(db: SupabaseClient, owner: string): Promise<Settings> {
  const { data, error } = await db.from('spirit_challenge_settings').select('revision,rules').eq('user_id', owner).maybeSingle()
  if (error) throw error
  // Old vocabulary filters are still present in saved family settings.
  const filters = data?.rules.english.filters
  if (filters?.wordKind?.some((id: string) => !['E','F'].includes(id))) {
    filters.wordKind = filters.wordKind.every((id: string) => id === '例句填空') ? ['F'] : []
  }
  return data ?? { rules: defaults(), revision: null }
}

export async function catalogFor(db: SupabaseClient, owner: string, subject: Subject) {
  const catalog: Catalog = {}
  if (subject === 'calc') {
    const { data, error } = await db.from('calc_settings').select('id,name,is_active').eq('user_id', owner).order('created_at')
    if (error) throw error
    catalog.strategy = data.map(s => ({ id: s.id, label: s.name + (s.is_active ? '（当前）' : '') }))
  }
  if (subject === 'math') {
    const { SEA_LESSONS, SEA_POOL } = await import('@rosie/math/utils/sea-data')
    const { canTeachProblem } = await import('@rosie/math-kit/utils/teachable-problem')
    catalog.lesson = SEA_LESSONS.map(l => ({ id: l.id, label: l.id.split('-')[0] + ' 年级 · ' + l.title }))
    const sections = { pretest: '课前测', lesson: '例题', homework: '课后题', workbook: '配套练习', supplement: '补充题' }
    catalog.section = Object.entries(sections).map(([id,label]) => ({ id,label }))
    catalog.stars = [1,2,3,4,5].map(n => ({ id: String(n), label: n + ' 星' }))
    catalog.problem = SEA_POOL.filter(p => canTeachProblem(p.problem)).map(({ lessonId, section, problem: p }) =>
      ({ id: p.id, parent: lessonId, label: [lessonId, sections[section as keyof typeof sections], p.displayId ?? p.id, p.title].join(' · ') }))
  }
  if (subject === 'english') Object.assign(catalog, await (await import('./challenge-english')).englishCatalog(db))
  if (subject === 'chinese') Object.assign(catalog, await (await import('./challenge-chinese')).chineseCatalog(db))
  if (subject === 'math' || subject === 'chinese') {
    Object.assign(catalog, await (await import('./challenge-workbook')).workbookCatalog(db, subject))
  }
  return catalog
}

async function candidates(bank: Bank, subject: Subject, aliases: Map<string,string>, chinese?: ChineseFavorites) {
  const { pool, rule } = bank
  if (subject === 'calc') return (await import('./challenge-calc')).calcBank(bank)
  const custom = rule.sources.length > 0
  const items: Question[] = []
  if (subject === 'math' && (!custom || rule.sources.includes('lesson'))) {
    const { SEA_POOL } = await import('@rosie/math/utils/sea-data')
    const { canTeachProblem } = await import('@rosie/math-kit/utils/teachable-problem')
    const learned = new Set(pool.math)
    const lessons = new Set(SEA_POOL.filter(p => learned.has(p.problem.id)).map(p => p.lessonId))
    for (const { lessonId, section, problem: p } of SEA_POOL) {
      if (!canTeachProblem(p) || (!custom && !lessons.has(lessonId))) continue
      if (custom && (!includes(rule,'lesson',lessonId) || !includes(rule,'section',section) ||
        !includes(rule,'stars',String(p.difficulty)) || !includes(rule,'problem',p.id))) continue
      items.push({ subject, key: p.id, kind: 'number', topic: lessonId + ':' + p.tag,
        prompt: p.text, answer: String(p.finalAns), math: { title: p.title, finalQ: p.finalQ, finalUnit: p.finalUnit },
        label: [p.finalQ,p.finalUnit].filter(Boolean).join(' · '), hint: '圈出已知条件，想想先求什么，再列式。' })
    }
  }
  if (subject === 'english') return (await import('./challenge-english')).englishBank(bank,aliases)
  if (!custom && subject !== 'math') {
    return (await questions(pool, subject, false, chinese?.keys)).map(q => ({ ...q,
      topic: q.key.split('::').slice(0,-1).join('::') }))
  }
  if (subject === 'chinese') items.push(...await (await import('./challenge-chinese')).chineseBank(bank,chinese))
  if (rule.sources.includes('workbook')) items.push(...await (await import('./challenge-workbook')).workbookBank(bank, subject))
  return items
}

// Collapse equivalent items before choosing a tier. Solved items are eligible only for the final fill.
function rank(bank: Bank, subject: Subject, items: Question[], aliases: Map<string,string>, nativeFavorites?: Set<string>) {
  const { evidence, pool } = bank
  for (const q of items) if (q.identity) aliases.set(q.key,q.identity)
  const keyOf = (key: string) => subject === 'calc' ? conceptKeyOf(key) : aliases.get(key) ?? key
  const solved = new Set<string>()
  const wrong = new Map<string,number>()
  for (const [key, count, correct] of evidence.history) {
    const id = keyOf(key)
    if (correct) solved.add(id)
    if (count > 0) wrong.set(id,(wrong.get(id) ?? 0) + count)
  }
  for (const row of pool.mistakes) {
    if (row.subject !== subject) continue
    const id = keyOf(row.target)
    if (row.mastered) solved.add(id)
    else if (!row.corrected && !wrong.has(id)) wrong.set(id,1)
  }
  const recent = new Set(pool.recent.map(keyOf))
  const saved = new Set(evidence.favorites.map(keyOf))
  nativeFavorites?.forEach(key => saved.add(keyOf(key)))
  const unique = new Map<string,Question>()
  const weak = new Set<string>()
  for (const q of items) {
    const id = keyOf(q.key)
    if (!unique.has(id)) unique.set(id,q)
    if (wrong.has(id) && q.topic) weak.add(q.topic)
  }
  const stats = { total: unique.size, wrong: 0, favorites: 0, fresh: 0, solved: 0 }
  const ordered = Array.from(unique, ([id,q]) => {
    const errors = wrong.get(id) ?? 0
    const tier = solved.has(id) ? 3 : errors ? 0 : saved.has(id) ? 1 : 2
    stats[(['wrong','favorites','fresh','solved'] as const)[tier]]++
    const weight = tier !== 3 && q.topic && weak.has(q.topic) ? 3 : 1
    return { q, tier, errors: tier === 0 ? errors : 0, recent: Number(recent.has(id)), draw: Math.random() ** (1 / weight) }
  }).sort((a,b) => a.tier-b.tier || b.errors-a.errors || a.recent-b.recent || b.draw-a.draw)
  return { stats, deck: ordered.slice(0,bank.rule.count).map(({ q }) => q) }
}

export async function challengeBank(db: SupabaseClient, owner: string, subject: Subject, rule: Rule, pool: Pool) {
  const [{ data, error }, chinese] = await Promise.all([
    db.rpc('spirit_challenge_evidence',{ p_owner: owner, p_subject: subject }),
    subject === 'chinese' ? chineseFavorites(db,owner) : undefined,
  ])
  if (error) throw error
  const bank: Bank = { db, owner, pool, rule, evidence: data }
  const aliases = subject === 'chinese' && rule.sources.length
    ? (await import('./challenge-workbook')).dictationAliases(bank.evidence) : new Map<string,string>()
  const items = await candidates(bank,subject,aliases,chinese)
  chinese?.matchSounds(items)
  if (subject === 'english' && (!rule.sources.length || rule.sources.includes('words'))) {
    await (await import('./challenge-english')).addSavedWords(bank,items)
  }
  // Native Chinese favorites affect selection only. The challenge star has its own save/remove action.
  return { ...rank(bank,subject,items,aliases,chinese?.keys), favorites: bank.evidence.favorites }
}
