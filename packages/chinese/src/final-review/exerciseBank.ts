import type { ReviewItem } from './types'

/** Options can be reused for pronunciation and blanks, but not for ordering or matching. */
export type Exercise = { expected: string[]; options: string[] } & (
  | { kind: 'sound' | 'pair'; labels: string[] }
  | { kind: 'fill'; fragments: string[] }
  | { kind: 'order' }
)

type ExerciseItem = ReviewItem & { exercise: Exercise }

export function exerciseOf(item: ReviewItem): Exercise | undefined {
  return (item as Partial<ExerciseItem>).exercise
}

function upgrade(item: ReviewItem, prompt: string, exercise: Exercise, answer: string): ExerciseItem {
  return { ...item, id: 'ex-' + item.id, choices: undefined, prompt, exercise, answer }
}

// 在原词两侧加简短的练习语境，读音只取本题核过的词例。顺序与原题中的两组词一致。
const contexts: Record<string, [string, string]> = {
  'u1-l1-chang': ['小蝌蚪的□。', '它们慢慢□。'],
  'u1-l2-mo': ['洪水□，冲毁房屋。', '今天□。'],
  'u1-l3-zha': ['太阳一晒，□了。', '爸爸正在□。'],
  'u2-l4-chang': ['秋季里，□。', '同学们在□上跑步。'],
  'u3-l6-shu': ['我和爷爷一起□。', '天上有□颗星星。'],
  'u3-l6-zhuan': ['我看着□。', '他一□，看见了妈妈。'],
  'u4-l8-du': ['那座山峰叫□。', '欢迎□做客。'],
  'u4-l9-sheng': ['湖边的树木很□。', '我帮妈妈□。'],
  'u4-garden-pu': ['妈妈买了两张□票。', '睡觉前，我自己□。'],
  'u5-garden-dou': ['小鸟□飞走了。', '我国的□是北京。'],
  'u5-garden-jiao': ['妈妈是一名□。', '她在小学□。'],
  'u5-garden-hao': ['同学们大声喊□。', '寒风在山谷里□。'],
  'u5-l12-hao': ['喜鹊劝□做窝。', '校园里响起了□声。'],
  'u6-l16-sheng': ['请在碗里□。', '春天到了，□。'],
  'u7-l18-si': ['“□，笼盖四野。”', '棉花像□白。'],
  'u8-l23-chong': ['小河□起来。', '河水不停地□。'],
}

function sound(item: ReviewItem) {
  const pairs = Array.from(item.study.matchAll(/([^（\s]+)（([^）]+)）/gu))
  if (pairs.length < 2 || !pairs.every(([, phrase]) => phrase.includes(item.title))) return
  const expected = pairs.map(match => match[2])
  if (item.answer !== expected.join('、')) return
  const sentences = contexts[item.id.slice('lang-polyphone-'.length)]
  const labels = pairs.map(([, phrase], i) => sentences?.[i]?.replace('□', phrase) ?? phrase)
  return upgrade(item, `读一读，给每个“${item.title}”选读音。`,
    { kind: 'sound', labels, expected, options: [...new Set(expected)] }, item.study)
}

function pair(item: ReviewItem, prompt: string, rows: string[][]) {
  if (rows.length < 2 || rows.some(row => row.length !== 2 || !row[0] || !row[1])) return
  const labels = rows.map(row => row[0])
  const expected = rows.map(row => row[1])
  if (new Set(expected).size !== rows.length || new Set(labels).size !== rows.length) return
  return upgrade(item, prompt, { kind: 'pair', labels, expected, options: expected },
    rows.map(([left, right]) => left + '　→　' + right).join('\n'))
}

function vocabulary(item: ReviewItem) {
  if (item.group === '量词搭配') {
    const rows = item.study.split('、').map(phrase => {
      const match = /^一((.)\2?)(.+)$/u.exec(phrase)
      return match ? [match[3], match[1]] : []
    })
    const from = item.lessonKey === 'u2-l1' ? '照《场景歌》' : '照学过的搭配'
    const exercise = pair(item, from + '，给每个词配上量词。', rows)
    if (exercise) return { ...exercise, answer: item.study }
  }
  if (item.group === '近义词和反义词') {
    if (item.title.startsWith('反义词')) {
      return pair(item, '给每个词找一个意思相反的朋友。', item.study.split('、').map(text => text.split('和')))
    }
    const similar = Array.from(item.study.matchAll(/([\u4e00-\u9fff]+)和([\u4e00-\u9fff]+?)(?:意思相近|都说)/gu),
      ([, first, second]) => [first, second])
    return pair(item, '给每个词找一个意思相近的朋友。', similar)
  }
  if (item.group === '选准动词' && ['u2-l4', 'u3-garden', 'u6-l15'].includes(item.lessonKey ?? '')) {
    const exercise = pair(item, '按课本里的搭配，选出每个词前面的动作。', item.study.split('、').map(phrase => [phrase.slice(1), phrase[0]]))
    if (exercise) return { ...exercise, answer: item.study }
  }
}

function blanks(item: ReviewItem, prompt: string, text: string, expected: string[], options: string[]) {
  const fragments = text.split('□')
  const pool = [...new Set(options)]
  if (fragments.length !== expected.length + 1 || pool.length < 2 || expected.some(v => !v || !pool.includes(v))) return
  const answer = fragments.map((fragment, i) => fragment + (expected[i] ?? '')).join('')
  return upgrade(item, prompt, { kind: 'fill', fragments, expected, options: pool }, answer)
}

// 由原题的完整正确句挖空。先交代原意，以免同时、先后等不同说法都讲得通。
const connectives: Record<string, [string, string[], string[]]> = {
  'u1-garden-sometimes': ['小米周六有时在家，有时出门。', ['有时候', '有时候'], ['有时候', '一边', '所以']],
  'u6-l16-same-time': ['小雨唱歌和拍手是同时做的。', ['一边', '一边'], ['一边', '先', '再']],
  'u3-garden-fix': ['按做纸花的先后顺序填一填。', ['先', '再'], ['先', '再', '一边']],
  'u6-l16-because': ['先说原因，再说结果。', ['因为', '所以'], ['因为', '但是', '所以']],
  'u4-l8-every-time': ['妈妈每次回家，小狗都跑到门口。', ['每当', '就'], ['每当', '就', '但是']],
}

function fill(item: ReviewItem) {
  const choices = item.choices
  if (!choices) return
  const connection = connectives[item.id.slice('lang-sentence-'.length)]
  if (item.group === '关联词' && connection) {
    const [prompt, expected, options] = connection
    const text = expected.reduce((s, token) => s.replace(token, '□'), item.answer)
    return blanks(item, prompt, text, expected, options)
  }
  if (item.group === '标点符号' && item.prompt.includes('□')) {
    const split = (s: string) => s.split('　')
    return blanks(item, '选标点，填到句子里。', item.prompt.replace('，两个方框按顺序填什么？', '。').replace('依次填什么？', ''),
      split(item.answer), choices.flatMap(split))
  }
  if (!item.prompt.includes('（　）')) return
  // 原来的整组选项排除了“冲毁庄稼”等其他可通的搭配，拆开后仍保留原题。
  if (item.id === 'lang-vocabulary-u1-l2-water' || item.id === 'lang-vocabulary-u1-garden-move') return
  const chars = item.topic === 'confusable' || item.group === '的、地、得'
  if (!chars && item.group !== '关联词' && item.group !== '选准动词' && item.group !== '听声音，选词语') return
  const text = item.prompt.replace(/^依次填哪两个字？|^选出依次能组成词语的字。|^依次选字。|依次选字。$|按顺序选词。$/u, '')
    .replaceAll('（　）', '□')
  return blanks(item, chars ? '选字填空。' : '选词填空。', text, item.answer.split('、'), choices.flatMap(value => value.split('、')))
}

function order(item: ReviewItem, prompt: string, expected: string[], joined = false) {
  if (expected.length < 2 || expected.some(s => !s) || new Set(expected).size !== expected.length) return
  if (joined && expected.join('') + '。' !== item.answer) return
  return upgrade(item, prompt, { kind: 'order', expected, options: expected },
    joined ? item.answer : expected.join(' → '))
}

function sequence(item: ReviewItem) {
  if (/^[①②③④]+$/u.test(item.answer)) {
    const [prefix, ...pieces] = item.prompt.replace(/。$/u, '').split(/[①②③④]/u)
    if (pieces.length !== item.answer.length) return
    const expected = [...item.answer].map(mark => pieces['①②③④'.indexOf(mark)]?.trim())
    return order(item, item.lessonKey === 'u1-l1' ? '小蝌蚪变青蛙，先发生哪件事？' : prefix, expected)
  }
  switch (item.id) {
    case 'lang-sentence-u4-l9-words':
      return order(item, '连词成句，从“晨星”说起。', ['晨星', '倒映', '在', '湖水中'], true)
    case 'lang-sentence-u7-l19-ba':
      return order(item, '“雾把城市藏起来了。”用“被”换个说法。', ['城市', '被', '雾', '藏起来了'], true)
    case 'read-story-seeds-order':
    case 'lang-dictionary-u2-garden-steps':
    case 'lang-dictionary-u8-l23-abc':
      return order(item, item.prompt, item.answer.split('、'))
  }
}

/** Only transform exercises still present after textbook holds. One slot per original item. */
export function exerciseBank(items: ReviewItem[]): ReviewItem[] {
  return items.map(item => {
    if (!item.choices || exerciseOf(item)) return item
    if (item.topic === 'polyphone') return sound(item) ?? item
    if (item.topic === 'vocabulary') return vocabulary(item) ?? fill(item) ?? item
    if (item.topic === 'confusable' || item.topic === 'sentence') return fill(item) ?? sequence(item) ?? item
    return sequence(item) ?? item
  })
}
