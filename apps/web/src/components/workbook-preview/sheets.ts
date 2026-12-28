import type { WorkbookChoice } from '@rosie/workbook'
import day from './day1.png'
import division from './division.png'
import pictures from './pictures.png'
import continuation from './continuation.png'
import type { ReadingExplanation } from '../workbook/reading-explanations'

// Question crops and answer cells use PDF coordinates at half raster resolution.
export type Rect = [x: number, y: number, width: number, height: number]
export type Field = {
  box: Rect
  kind: 'hanzi' | 'digit' | 'op' | 'choice' | 'sentence' | 'pinyin'
  count: number
  options?: string[]
  syllables?: string[]
  before?: string
  optionalTens?: boolean
  variableLength?: boolean
  fixedAnswer?: string
}
export type ReadingControl =
  | { kind: 'select'; labels: string[]; answer: string; evidence: number[] }
  | { kind: 'judge'; statements: string[]; answers: string[] }
  | { kind: 'inline'; tokens: string[]; answers: string[] }
  | { kind: 'mark'; lines: { label: string; style: 'solid' | 'wavy'; expected: number[] }[] }

export type Question = {
  stroke?: WorkbookChoice['stroke']
  readingControl?: ReadingControl
  explanation?: ReadingExplanation
  solution?: { steps: string[]; correction?: string; answer?: string }
  daily?: { word: string; given: string[]; mark: string }
  region?: boolean
  sentenceBoard?: boolean
  guide?: boolean
  title: string
  crop: Rect
  printFixes?: { box: Rect; text: string; size: number }[]
  fields: Field[]
  reference: string
  // An unlisted open answer stays available for review.
  match?: (values: string[]) => boolean
  open?: boolean
  reviewOnly?: string
  selfOnly?: string
  regionIndex?: number
  languageTask?: string
  distinctFrom?: number
  distinctMethod?: boolean
}

export type Sheet = {
  pageKey?: string
  readingPage?: number
  tab: string
  name: string
  image: { src: string }
  extra?: typeof day
  width: number
  questions: Question[]
}

function word(x: number, y: number, w: number, count = 1, h = 21): Field {
  return { kind: 'hanzi', box: [x,y,w,h], count }
}
function number(x: number, y: number, w = 36, count = 1, h = 22): Field {
  return { kind: 'digit', box: [x,y,w,h], count }
}
function choice(box: Rect, options: string[]): Field {
  return { kind: 'choice', box, options, count: 1 }
}
function question(title: string, crop: Rect, fields: Field[], reference: string, open = false): Question {
  const keys = reference.split(' / ')
  return { title, crop, fields, reference, open, match: values => keys.includes(values.join(' ')) }
}

const chinese: Question[] = [
  ...['肚皮','池塘','乌龟','欢迎','鼓起','寻找','哪怕','跳动','两个','哪个'].map((answer, i) => {
    const x = [44,165,291,417,543][i % 5], y = i < 5 ? 143 : 199
    return question('看拼音写词语', [x - 12,y - 22,92,59], [word(x,y,67,2,34)], answer)
  }),
  question('选读音 · 捕鱼和迎接', [36,270,645,29], [
    choice([219,273,57,23], ['bǔ','pū']), choice([368,273,95,23], ['yín','yíng']),
  ], 'bǔ yíng'),
  question('选读音 · 教室和教唱', [36,299,610,29], [
    choice([168,302,90,23], ['jiāo','jiào']), choice([362,302,92,23], ['jiāo','jiào']),
  ], 'jiào jiāo'),
  ...['上','唐','兆','旁','那','亥','不','却'].map((base, i) => {
    const x = [40,251,462][i % 3], y = 353 + Math.floor(i / 3) * 24
    return { ...question('加偏旁再组词 · ' + base, [x-3,y-1,199,24],
      [word(x+76,y,21),word(x+133,y,40,2)],
      ['让 让座','塘 池塘','跳 跳高','傍 傍晚','哪 哪里','孩 孩子','坏 坏人','脚 脚步'][i], true),
      languageTask: '偏旁' + base }
  }),
  ...['小蝌蚪','鲤鱼','青蛙','乌龟','眼睛','尾巴'].map((noun, i) => {
    const x = [40,268,482][i % 3], y = i < 3 ? 449 : 473
    const units = ['只 / 条 / 群','条 / 尾 / 群','只 / 群','只 / 群','双 / 对 / 只','条 / 根']
    return { ...question('填量词 · ' + noun, [x-3,y-1,161,24], [word(x+37,y,22)], units[i], true),
      languageTask: '量词' + noun }
  }),
  question('皮 · 笔画和笔形', [36,517,313,28], [number(166,520,20),word(295,520,42,2)], '5 横钩'),
  { ...question('用「皮」组词', [36,517,480,28], [word(451,520,43,2)], '皮球 / 皮肤 / 皮鞋 / 皮毛 / 皮包', true), languageTask: '组词皮' },
  question('跳 · 第八笔', [36,544,216,26], [word(216,544,22)], '撇'),
  { ...question('用「跳」组词', [36,544,373,26], [word(350,544,40,2)], '跳高 / 跳动 / 跳绳 / 跳远 / 跳舞', true), languageTask: '组词跳' },
  { ...question('跳 · 偏旁和字义', [36,544,644,50], [word(538,544,22),word(211,569,22)], '足 脚 / 𧾷 脚'),
    match: ([radical,meaning]) => ['足','𧾷','⻊'].includes(radical) && ['脚','足'].includes(meaning) },
  ...['游过去','迎上去','追上去'].map((answer, i) => question('选词填空 · 第' + (i+1) + '句',
    [36, [640,664,688][i], 645, i === 2 ? 48 : 24],
    [choice([[450,641,62,22],[297,665,61,22],[57,713,62,22]][i] as Rect, ['迎上去','追上去','游过去'])], answer)),
  ...['那边','已经'].map((phrase, i): Question => ({
    title: '用「' + phrase + '」写一句话', crop: [36,769+i*60,340,56],
    languageTask: '造句' + phrase,
    fields: [{ kind: 'sentence', box: [40,795+i*60,210+i*40,27], count: 1 }],
    reference: i ? '天已经黑了，我们快回家吧。' : '那边有一片金黄的稻田。', open: true,
  })),
  question('课文填空 · 小蝌蚪', [36,905,647,41], [word(165,905,58,2),word(472,905,57,2),word(606,905,39,2)], '大大 长长 快活'),
  question('课文填空 · 青蛙', [36,946,647,40], [word(200,946,39,2),word(350,946,39,2),word(542,946,39,2)], '碧绿 雪白 鼓鼓'),
]

const row = (y: number, height = 32): Rect => [33,y,654,height]
function mathQuestion(title: string, crop: Rect, fields: Field[], reference: string | string[], steps: string[], correction?: string): Question {
  const key = Array.isArray(reference) ? reference.join(' ') : reference
  const answer = Array.isArray(reference) ? reference.join('。') + '。' :
    reference.split(' / ').map(group => group.split(' ').join('、')).join(' 或 ')
  return { ...question(title,crop,fields,key), solution: { steps, correction, answer } }
}

const maths: Question[] = [
  mathQuestion('说说 42 ÷ 7 的意思', row(161,60), [
    choice([177,163,144,23], ['均分 6 份，每份 7','均分 7 份，每份 6']),
    choice([417,163,200,23], ['42 里有 6 个 7','42 里有 7 个 6']),
    choice([40,194,228,23], ['42 是 7 的 6 倍','42 是 6 的 7 倍']),
  ], ['均分 7 份，每份 6','42 里有 6 个 7','42 是 7 的 6 倍'], [
    '把 42 个小球平均放进 7 个盒子，每盒有 6 个。',
    '换一种分法，每盒放 7 个，正好装满 6 盒。所以 42 里有 6 个 7，42 是 7 的 6 倍。',
  ]),
  mathQuestion('平均分和包含', row(227,61), [number(337,230,51),number(509,230,54),number(155,263,55),number(251,263,55)], '6 3 3 6', [
    '把 18 平均分成 6 份，每份有 3 个。',
    '如果每 6 个圈成一组，可以圈出 3 组，所以 18 里有 3 个 6。',
  ], '原书把 6 和 3 的位置写反了。请按题目中的 18 ÷ 6 = 3 填空。'),
  mathQuestion('蜗牛爬树', row(294,59), [number(435,327,52)], '7', [
    '前 5 天，蜗牛白天爬 2 米，晚上滑下 1 米，每天实际爬了 2 − 1 = 1 米。',
    '第 5 天晚上滑下来后，蜗牛离地面 5 × 1 = 5 米。',
    '第 6 天白天再爬 2 米就到了树梢，不用再减 1 米。树高 5 + 2 = 7 米。',
  ]),
  mathQuestion('对折绳子', row(358,60), [number(648,360,35),number(222,393,54)], '4 4', [
    '第一次对折分成 2 段，再对折一次，每段又分成 2 段，一共有 2 × 2 = 4 段。',
    '把 16 厘米平均分成 4 段，每段长 16 ÷ 4 = 4 厘米。',
  ]),
  mathQuestion('小动物各代表几', row(421,128), [number(309,523,53),number(460,523,53),number(599,523,54)], '5 3 7', [
    '4 只相同的小动物合起来是 20，第一种代表 20 ÷ 4 = 5。',
    '5 只相同的小动物合起来是 15，第二种代表 15 ÷ 5 = 3。',
    '从总数 15 里减去前两种，第三种代表 15 − 5 − 3 = 7。',
  ], '最后一行有三种不同的小动物，不能像原书答案那样把 15 平均分成 3 份。'),
  mathQuestion('分苹果 · 补上和去掉', row(553,94), [number(175,587,55),number(175,620,55)], '1 4', [
    '每人分 5 个，需要 5 × 5 = 25 个。最少补上 25 − 24 = 1 个。',
    '每人分 4 个，需要 5 × 4 = 20 个。最少去掉 24 − 20 = 4 个。',
  ]),
  mathQuestion('苹果可能有多少个', row(651,60), [number(551,652,27,2),number(636,652,28,2)], '33 34 / 34 33', [
    '7 个 5 是 7 × 5 = 35，8 个 4 是 8 × 4 = 32。',
    '比 32 多，又比 35 少，只有 33 和 34 这两个数。两个空可以交换顺序。',
  ]),
  mathQuestion('李老师分书', row(717,60), [number(635,717,28),number(185,749,26)], '2 3', [
    '5 个小朋友每人分 5 本，分掉 5 × 5 = 25 本，还剩 27 − 25 = 2 本。',
    '要把 27 本书都平均分给 6 人，每人 4 本会有剩余。每人 5 本需要 6 × 5 = 30 本，至少再加 30 − 27 = 3 本。',
  ]),
  mathQuestion('图形谜 · 菱形和圆', row(780,28), [number(443,782,27),number(529,782,27)], '3 6', [
    '4 个菱形相加是 12，所以每个菱形代表 12 ÷ 4 = 3。',
    '把菱形换成 3，圆就代表 18 ÷ 3 = 6。',
  ]),
  {
    ...mathQuestion('图形谜 · 星星和三角形', row(811,30), [number(535,814,27,2)], '15', [
      '☆ + ☆ + ☆ 是 3 个 ☆，所以 ☆ × ☆ = 3 × ☆。',
      '两边都乘了同一个不为 0 的数 ☆，另一个乘数也相同，所以 ☆ = 3。',
      '△ = 8 − 3 = 5，所以 ☆ × △ = 3 × 5 = 15。',
    ], '原卷左边的三个星星已改为 ☆ × ☆。'),
    printFixes: [{ box: [207,815,19,22], text: '×', size: 22 }],
  },
  mathQuestion('生日礼盒', row(845,60), [number(396,877,25,2)], '16', [
    '有 3 个中礼盒，每个里面有 4 个小礼盒，共有 3 × 4 = 12 个小礼盒。',
    '别漏掉最外面的大礼盒。把大、中、小礼盒加起来，一共有 1 + 3 + 12 = 16 个。',
  ]),
  {
    title: '写出四道不同的除法算式', crop: row(910,138),
    fields: [80,150,236,305,421,462,576,618].map((x,i) => ({
      ...number(x,1020,25,i === 0 || i === 2 ? 2 : 1,20), optionalTens: i === 0 || i === 2,
      before: [undefined,'÷6=','　','÷6=','　6÷','=','　6÷','='][i],
    })),
    reference: '例如 36÷6=6、48÷6=8、6÷2=3、6÷3=2',
    solution: { steps: [
      '前两道都要除以 6。先选两个不同的商，再分别乘 6，就能找到两个被除数。',
      '后两道都要用 6 去除以一个数。想一想 2 × 3 = 6，就能写出两道不同的除法算式。',
      '答案不唯一，最后检查四道算式有没有重复。',
    ] },
    match: values => {
      const [a,b,c,d,e,f,g,h] = values.map(Number)
      return values.every(v => /^(0|[1-9]\d?)$/.test(v)) && a === 6*b && c === 6*d && e*f === 6 && g*h === 6 &&
        new Set([a+'/6',c+'/6','6/'+e,'6/'+g]).size === 4
    },
  },
]

// Map each printed operand and operation separately. A fixed sign stays on the page.
function formula(x: number, y: number, terms: number, resultDigits = 2, sign?: string): Field[] {
  const parts: Field[] = []
  for (let i = 0; i < terms; i++) {
    if (i && !sign) parts.push({ kind: 'op', box: [x+i*63-31,y,28,28], count: 1 })
    parts.push({ ...number(x + i*(sign ? 54 : 63),y,28,1,28), before: i ? sign : undefined })
  }
  parts.push({ ...number(x + (terms-1)*(sign ? 54 : 63)+(sign ? 52 : 49),y,28,resultDigits,28), before: '=' })
  return parts
}
function equation(title: string, crop: Rect, fields: Field[], examples: string[], unitX?: number, units = ['个']): Question {
  if (unitX) fields.push(choice([unitX,fields[0].box[1]+4,40,26], ['个','元','本','朵','颗','枚','只']))
  return {
    title, crop, fields, reference: examples[0] + (unitX ? '（' + units[0] + '）' : ''),
    match: values => {
      if (unitX && !units.includes(values[values.length-1])) return false
      const expression = fields.map((field,i) => field.kind === 'choice' ? '' : (field.before ?? '') + values[i]).join('')
      return examples.includes(expression)
    },
  }
}
// Only accept decompositions supported by the picture, in either operand order.
function grouped(groups: number, each: number, extra: number, subtractFirst = false) {
  const total = groups*each + extra
  const add = [groups+'×'+each,each+'×'+groups].flatMap(product =>
    [product+'+'+extra+'='+total,extra+'+'+product+'='+total])
  const subtract = [(groups+1)+'×'+each,each+'×'+(groups+1)].map(product =>
    product+'−'+(each-extra)+'='+total)
  return subtractFirst ? [...subtract,...add] : [...add,...subtract]
}
const stars = (x: number, y: number, sign: string) => {
  const fields = formula(x,y,2,sign === '×' ? 2 : 1,sign)
  if (sign === '÷') fields[0].count = 2
  return fields
}
const cost = (x: number, reorder = false) => {
  const fields = formula(x,762,3)
  fields[0].count = 2
  if (reorder) {
    fields[4].count = 2
    fields[0].optionalTens = fields[4].optionalTens = true
  }
  return fields
}
const graphs: Question[] = [
  equation('花盆里一共有多少朵花', [34,157,205,133], formula(41,255,2), ['5×6=30','6×5=30']),
  {
    title: '分一分三角形，再列算式', crop: [247,157,213,133],
    fields: [number(296,215,36,1,30),number(341,215,36,1,30),...formula(259,255,2)],
    reference: '例如分成 6 和 4，6+4=10。也可分成两个 5，2×5=10。',
    match: ([a,b,c,op,d,sum]) => +a + +b === 10 && sum === '10' && (
      (op === '+' && ((a === c && b === d) || (a === d && b === c))) ||
      (op === '×' && a === b && ['25','52'].includes(c+d))),
  },
  {
    title: '几摞书 · 几个几', crop: [470,157,211,133],
    fields: [number(554,233,12,1,18),number(583,233,12,1,18),...formula(479,255,2)],
    reference: '4 个 5，4×5=20', match: v => ['454×520','455×420'].includes(v.join('')),
  },
  equation('杯子有多少个', [34,294,292,123], formula(41,378,3), grouped(3,6,5), 262, ['个','只']),
  equation('鸡蛋有多少个', [330,294,351,123], formula(389,378,3), grouped(3,5,2), 616, ['个','枚','颗']),
  ...[0,1,2,3].map(i => equation(['星星 · 第一道乘法','星星 · 第二道乘法','星星 · 每组几颗','星星 · 分成几组'][i],
    [36,421,643,207], stars(i%2 ? 394 : 119,i < 2 ? 551 : 595,i < 2 ? '×' : '÷'),
    [['4×8=32','8×4=32'],['8×4=32','4×8=32'],['32÷4=8'],['32÷8=4']][i])),
  equation('玩具一共多少钱', [35,635,300,163], cost(50,true), ['45+3×8=69','45+8×3=69','3×8+45=69','8×3+45=69'], 278, ['元']),
  equation('书包多少钱', [365,635,315,163], cost(376), ['92−3×9=65','92−9×3=65'], 604, ['元']),
  ...[0,1].map(i => equation('气球 · 第' + (i+1) + '种算法', [33,801,296,141], formula(41,861+i*44,3),
    grouped(3,3,2,!!i), 270, ['个','只'])),
  ...[0,1].map(i => equation('樱桃 · 第' + (i+1) + '种算法', [365,801,311,141], formula(376,861+i*44,3),
    grouped(4,3,2,!!i), 604, ['颗','个','枚'])),
]
// The second line in each pair asks for a different expression.
graphs[6].distinctFrom = 5
graphs[12].distinctFrom = 11
graphs[12].distinctMethod = true
graphs[14].distinctFrom = 13
graphs[14].distinctMethod = true

export const sheets: Sheet[] = [
  { tab: '语文 · 第一天', name: '期末冲刺每日一练', image: day, width: 714, questions: chinese },
  { tab: '数学 · 第 2 页', name: '1～6 的表内乘、除法', image: division, extra: continuation, width: 714, questions: maths },
  { tab: '数学 · 第 30 页', name: '看图列式', image: pictures, width: 714, questions: graphs },
]
