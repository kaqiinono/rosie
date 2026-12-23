import type { ReviewItem, ReviewTopic } from './types'
import type { Results } from './useReviewProgress'

export const sections = {
  sounds: ['拼音与字音', '多音字、易错音、轻声、全册认读'],
  writing: ['生字与字形', '形近字、同音字、部首、笔顺、写字表'],
  words: ['看拼音写词语', '课本词语、会写字组词、易错词'],
  vocabulary: ['词语积累与运用', '量词、搭配、近反义词、叠词、四字词'],
  sentence: ['句子与标点', '关联词、的地得、仿写、排序、标点'],
  dictionary: ['查字典', '音序、部首、剩余笔画、选字义'],
  recite: ['古诗与日积月累', '古诗、谚语、名言、指定背诵段落'],
  text: ['课文重点', '主要内容、人物、道理、复述'],
  reading: ['阅读理解', '找信息、猜词义、排顺序、说理由'],
  expression: ['口语交际与写话', '看图写话、留言条、讲故事、商量'],
} as const
export type SectionKey = keyof typeof sections
export const sectionKeys = Object.keys(sections) as SectionKey[]

export function sectionOf(topic: ReviewTopic): SectionKey {
  if (topic === 'recognize' || topic === 'polyphone') return 'sounds'
  return topic === 'confusable' ? 'writing' : topic
}

export function groupName(item: ReviewItem) {
  if (item.topic === 'recognize') return '识字表'
  if (item.topic === 'writing') return '写字表'
  if (item.id.startsWith('poem-')) return '古诗词'
  return item.group
}

export function byGroup(list: ReviewItem[]) {
  const groups = new Map<string, ReviewItem[]>()
  for (const item of list) {
    const name = groupName(item)
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name)!.push(item)
  }
  return [...groups]
}

// 题型名称走分类检索。普通字词即使以“字”或“词”结尾，也应能查到书写依据。
export function isScopeQuery(term: string, items: ReviewItem[]) {
  if (!/^[\u3400-\u9fff]{1,12}$/.test(term)) return false
  if (term.length === 1 || items.some(item => item.topic === 'words' && item.title === term)) return true
  return !sectionKeys.some(key => sections[key][0] === term) &&
    !items.some(item => groupName(item).includes(term) && !item.group.startsWith('第'))
}

export function findItems(items: ReviewItem[], query: string, units: number[]) {
  const term = query.trim().toLowerCase()
  return items.filter(item => {
    if (!units.includes(item.unit)) return false
    if (!term) return true
    return [sections[sectionOf(item.topic)][0], item.title, item.group, groupName(item), item.prompt,
      item.study, item.answer, item.passage, item.tip, item.source, item.story?.alt, item.story?.advanced.join(''),
      ...(item.story?.idioms.map(([, example]) => example) ?? [])].some(field => field?.toLowerCase().includes(term))
  }).sort((a, b) => Number(['recognize','writing'].includes(a.topic)) - Number(['recognize','writing'].includes(b.topic)))
}

export const sourceId = (id: string) => id.replace(/^ex-/, '')

// 同一知识点的旧自测与新交互形式只记一次。错题优先，已练会的排到本组末尾。
export function resultOf(id: string, results: Results) {
  const base = sourceId(id)
  return results[base] ?? results['ex-' + base]
}

function rank(item: ReviewItem, results: Results) {
  const status = resultOf(item.id, results)
  return status === 'weak' ? 0 : status ? 3 : item.priority === 'core' ? 1 : 2
}

function interleave(groups: ReviewItem[][], count: number) {
  const picked: ReviewItem[] = []
  for (let i = 0; picked.length < count; i++) {
    const layer = groups.flatMap(group => group[i] ? [group[i]] : [])
    if (!layer.length) break
    picked.push(...layer)
  }
  return picked.slice(0, count)
}

export function chooseRound(items: ReviewItem[], results: Results, count: number, mix = false) {
  const unique = [...new Map(items.map(item => [sourceId(item.id), item])).values()]
  const ordered = [...unique].sort((a, b) => rank(a, results) - rank(b, results))
  if (!ordered.length) return []
  if (!mix && ordered.every(item => item.topic === 'reading')) {
    return unique.filter(item => item.group === ordered[0].group)
  }
  if (!mix && ordered.every(item => item.topic === 'expression' || item.topic === 'recite')) return ordered.slice(0, 1)
  if (mix) {
    const pools = sectionKeys.map(key => ordered.filter(item => sectionOf(item.topic) === key))
    return interleave(pools.sort((a, b) => (a.length ? rank(a[0], results) : 4) - (b.length ? rank(b[0], results) : 4)), count)
  }
  return [0,1,2,3].flatMap(n => interleave(byGroup(ordered.filter(item => rank(item, results) === n))
    .map(([, list]) => list), count)).slice(0, count)
}
