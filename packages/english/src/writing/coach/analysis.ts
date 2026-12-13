import type { Genre } from '../types'
import type { TeachingPoint } from './material'

const words = (text: string) => text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*/g) ?? []
const key = (word: string) => word.toLowerCase().replace(/’/g, "'")

// These are optional frames from specific daily lessons, never required keywords.
const frames: Record<string, string[]> = {
  打个招呼: ['Hi'], 送一句喜欢: ['I like'], 谁送的卡片: ['From'],
  记下所见: ['I saw'], 问题也能记: ['Why', 'How'], 先说喜欢哪里: ['I like'],
  排好前两步: ['First', 'Next'], 写个一看就懂的标题: ['How to'],
  向大家提建议: ['We should'], 把成长写在最后: ['Now I can'],
  再做观察员: ['Learning Log'], 称呼和请求: ['Dear'], 借一双眼睛: ['I'],
  阅读日记留住反应: ['Reading Journal', 'because'], 猜一猜写诗的用意: ['I think', 'Maybe'],
  换个位置再看: ['On the back', 'Inside', 'Near the top'], 让步骤连起来: ['When'],
  '我还记得……': ['I remember'], 听出句子之间的关系: ['and', 'but', 'if', 'when'],
  让意见站在段首: ['We should'], 把句子说给耳朵听: ['because'],
  从现场开讲: ['I'], 用分行控制速度: ['I'], 第一页先让大家看见: ['On screen', 'See', 'Hear', 'Say'],
}

function frequencies(list: string[]) {
  const counts = new Map<string, number>()
  for (const word of list) counts.set(key(word), (counts.get(key(word)) ?? 0) + 1)
  return counts
}

export function writingStats(text: string, title: string) {
  const list = words(text)
  const counts = frequencies(list)
  const repeated = [...counts].filter(([word, n]) => n > 1 && word.length >= 3 &&
    !/^(?:the|and|for|you|was|are|her|his|our|its|but|with|that|they|from|this|has|had|can|have)$/.test(word))
    .sort((a, b) => b[1] - a[1]).slice(0, 3)
  const normalized = ' ' + list.map(key).join(' ') + ' '
  const targets = Object.hasOwn(frames, title) ? frames[title] : []
  const used = targets.filter(frame => normalized.includes(' ' + key(frame) + ' '))
  // Estimates only. A greeting, verse, note or signature need not be a sentence.
  const sentences = text.replace(/\b(?:Mrs?|Ms|Dr|St|Jr)\./gi, '')
    .match(/[A-Za-z][^.!?]*[.!?]+(?=["'”’)\s]|$)/g)?.length ?? 0
  return { wordCount: list.length, sentences, repeated, used }
}

export function draftChange(before: string, after: string) {
  const initial = words(before)
  const final = words(after)
  const left = frequencies(initial)
  const right = frequencies(final)
  return {
    before: initial.length,
    after: final.length,
    added: [...right.keys()].filter(word => !left.has(word)).slice(0, 4),
    removed: [...left.keys()].filter(word => !right.has(word)).slice(0, 4),
  }
}

// Surface ONE check on demand during editing only. Leave spelling suggestions to
// the device dictionary, especially for children's names and invented words.
export function editingHint(text: string, genre: Genre | null) {
  const pronoun = text.match(/\bi\b/)
  if (pronoun) return '找到单独写的「i」了。表示自己的时候，这个字母应该用大写还是小写？'
  const duplicate = text.match(/\b(the|a|an|my|your|to|and|is|are|in|on)[ \t]+\1\b/i)
  if (duplicate) return '读读「' + duplicate[0] + '」，这里想连用两次同一个词吗？'
  if (genre === 'creative') return
  const start = text.trim().match(/(?:^|[!?]\s+|\.\s+)[“"]?([a-z][A-Za-z'-]*)\b/)
  if (start) return '看一看「' + start[1] + '」，如果它是句子开头，首字母该怎么写？'
  const last = text.trim().split(/\n/).at(-1) ?? ''
  if (words(last).length >= 4 && /[A-Za-z]$/.test(last) &&
    !/^(dear|from|love|yours|by|source)\b/i.test(last)) {
    return '读到「' + words(last).slice(-3).join(' ') + '」时，如果这句话说完了，想让读者看到什么标点？'
  }
}

export function localCoachHint(text: string, genre: Genre | null, point: TeachingPoint) {
  const check = point.kind === 'edit' && text.trim() ? editingHint(text, genre) : undefined
  return check ?? point.question
}

// Do not send common contact details or links for review.
export function containsContact(text: string) {
  return /@|https?:\/\/|www\.|(?:\d[ ()+.-]*){7}/i.test(text)
}
