import { questionCounts, subjectNames, type Subject } from '../spirit-pets'

export const subjects = Object.keys(subjectNames) as Subject[]
export const sources = {
  calc: { strategy: '口算策略' },
  math: { lesson: '讲次习题', workbook: '练习册' },
  english: { words: '单词', houhai: '厚海语法', cambridge: '剑桥语法' },
  chinese: { chars: '教材基础', special: '专项练习', review: '分项自测', workbook: '练习册' },
}
export const fields = {
  strategy: '选择策略', lesson: '年级与讲次', section: '习题范围', stars: '难度', problem: '指定习题',
  stage: '词库', unit: '单词单元与课次', wordKind: '词汇题型',
  houhai: '厚海课次与知识点', cambridge: '剑桥册次与单元', grammarKind: '语法题型',
  book: '教材', cnUnit: '单元', cnLesson: '课次', cnKind: '教材题型', special: '专项题型', review: '自测题组',
  workbook: '练习册', page: '指定页码',
}
export type Field = keyof typeof fields
export type Option = { id: string; label: string; parent?: string }
export type Catalog = Partial<Record<Field, Option[]>>
export type Rule = {
  enabled: boolean
  count: number
  sources: string[]
  filters: Partial<Record<Field, string[]>>
}
export type Rules = Record<Subject, Rule>
export type Settings = { rules: Rules; revision: string | null }
export type Estimate = { total: number; wrong: number; favorites: number; fresh: number; solved: number }

export function defaults(): Rules {
  const initial = (s: Subject): Rule => ({ enabled: true, count: questionCounts[s], sources: [], filters: {} })
  return { calc: initial('calc'), math: initial('math'), english: initial('english'), chinese: initial('chinese') }
}

export function validRule(s: Subject, rule: Rule) {
  return !!rule && typeof rule.enabled === 'boolean' && Number.isInteger(rule.count) && rule.count >= 1 && rule.count <= 10 &&
    Array.isArray(rule.sources) && rule.sources.every(key => typeof key === 'string' && Object.hasOwn(sources[s], key)) &&
    !!rule.filters && typeof rule.filters === 'object' && !Array.isArray(rule.filters) &&
    Object.entries(rule.filters).every(([field, ids]) => Object.hasOwn(fields, field) && Array.isArray(ids) &&
      ids.length <= (field === 'strategy' ? 1 : 2000) && ids.every(id => typeof id === 'string' && id.length <= 240))
}

export function includes(rule: Rule, field: Field, id?: string) {
  const selected = rule.filters[field]
  return !selected?.length || (!!id && selected.includes(id))
}

export function scopeLabel(s: Subject, rule: Rule) {
  const names: Record<string, string> = sources[s]
  return rule.sources.map(key => names[key]).join('、') || '已学范围'
}
