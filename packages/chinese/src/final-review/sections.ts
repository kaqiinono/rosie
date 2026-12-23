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

export const sectionIllustrations: Record<SectionKey, string> = {
  sounds: '/english-adventure/practice.webp',
  writing: '/math-adventure/notes.webp',
  words: '/english-adventure/notebook.webp',
  vocabulary: '/english-adventure/words.webp',
  sentence: '/english-adventure/grammar.webp',
  dictionary: '/english-adventure/library.webp',
  recite: '/home-stickers/calligraphy.webp',
  text: '/home-stickers/story-house.webp',
  reading: '/english-adventure/reading.webp',
  expression: '/chinese-adventure/rosie-writing.webp',
}

export function sectionOf(topic: ReviewTopic): SectionKey {
  if (topic === 'recognize' || topic === 'polyphone') return 'sounds'
  return topic === 'confusable' ? 'writing' : topic
}

export function isPictureWriting(item: ReviewItem) {
  return item.id === 'picture-story' || !!item.story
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

export function trainingGroups(section: SectionKey, list: ReviewItem[]) {
  const groups = byGroup(list)
  if (section === 'words') {
    const repeated = list.filter(item => item.frequent)
    if (repeated.length) groups.unshift(['样题复现词', repeated])
  }
  return groups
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

export function needsRetry(item: ReviewItem, results: Results) {
  const status = resultOf(item.id, results)
  return status === 'weak' || status === 'wrong' || (!status && item.id.startsWith('retry-') && !item.id.startsWith('retry-missed-'))
}

function rank(item: ReviewItem, results: Results) {
  const status = resultOf(item.id, results)
  return status === 'weak' || status === 'wrong' ? 0 : status ? 3 : item.priority === 'core' ? 1 : 2
}

function interleave(groups: ReviewItem[][]) {
  const picked: ReviewItem[] = []
  const longest = Math.max(0, ...groups.map(group => group.length))
  for (let i = 0; i < longest; i++) {
    for (const group of groups) if (group[i]) picked.push(group[i])
  }
  return picked
}

export function chooseRound(items: ReviewItem[], results: Results, mix = false) {
  const unique = [...new Map(items.map(item => [sourceId(item.id), item])).values()]
  // 每篇按最需要练习的一题参与轮换，排好后按原顺序展开本次选中的题。
  const passages = new Map(byGroup(unique.filter(item => item.topic === 'reading')))
  const seen = new Set<string>()
  const ordered = unique.sort((a, b) => rank(a, results) - rank(b, results)).filter(item => {
    if (item.topic !== 'reading') return true
    if (seen.has(item.group)) return false
    seen.add(item.group)
    return true
  })
  let queue: ReviewItem[]
  if (mix) {
    const pools = sectionKeys.map(key => ordered.filter(item => sectionOf(item.topic) === key)).filter(pool => pool.length)
    queue = interleave(pools.sort((a, b) => rank(a[0], results) - rank(b[0], results)))
  } else {
    queue = [0,1,2,3].flatMap(n => interleave(byGroup(ordered.filter(item => rank(item, results) === n))
      .map(([, list]) => list)))
  }
  return queue.flatMap(item => item.topic === 'reading' ? passages.get(item.group)! : [item])
}
