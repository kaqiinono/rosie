import type { Problem, ProblemSet } from '@rosie/core'
import CalculationGrid from '../../components/lesson/g3/lesson2/Figure/CalculationGrid'

export const LESSON_TIP = '先找能凑整的数，再想是交换、结合，还是把一个因数拆开。'

export const KNOWLEDGE_POINTS = [
  '交换两个因数的位置，积不变。改变三个因数的结合方式，积也不变。',
  '熟悉凑整搭档：2×5＝10，4×25＝100，8×125＝1000。找不到搭档时，可以把一个因数分解。',
  '连续除以两个数，等于除以这两个数的积。交换这两个除数，结果也不变。',
  '没有括号的同级乘除混合运算中，可以把一个数连同它前面的乘号或除号一起换位置。',
]

export const PROBLEM_TYPES = [
  { tag: 'review', icon: '📝', label: '加减巧算复习', desc: '调整加数或减数的顺序，先凑整。' },
  { tag: 'multiply-grid', icon: '🔲', label: '看图理解乘法', desc: '按行、列和小组分别数出方格总数。' },
  { tag: 'multiply', icon: '✖️', label: '乘法凑整', desc: '用交换、结合和拆分找到凑整搭档。' },
  { tag: 'special', icon: '✨', label: '特殊数巧算', desc: '用已知的特殊乘积化简新算式。' },
  { tag: 'divide-grid', icon: '🧩', label: '看图理解除法', desc: '比较不同分组顺序得出的每组数量。' },
  { tag: 'divide', icon: '➗', label: '连除巧算', desc: '合并除数，或者先除以更容易整除的数。' },
  { tag: 'mixed', icon: '🔄', label: '乘除混算', desc: '换位置时带着前面的符号，再找能约掉的数。' },
] as const

type Tag = (typeof PROBLEM_TYPES)[number]['tag']

export const TAG_STYLE: Record<Tag, string> = {
  review: 'bg-amber-100 text-amber-800',
  'multiply-grid': 'bg-sky-100 text-sky-800',
  multiply: 'bg-teal-100 text-teal-800',
  special: 'bg-orange-100 text-orange-800',
  'divide-grid': 'bg-indigo-100 text-indigo-800',
  divide: 'bg-violet-100 text-violet-800',
  mixed: 'bg-rose-100 text-rose-800',
}

type ProblemInput = Omit<Problem, 'id' | 'tag' | 'tagLabel' | 'type'> & { id: string; tag: Tag }

function question({ id, tag, ...details }: ProblemInput): Problem {
  return {
    ...details,
    id: `3-2-${id}`,
    tag,
    tagLabel: PROBLEM_TYPES.find((item) => item.tag === tag)!.label,
    type: 'none',
  }
}

function calculation(
  id: string,
  title: string,
  tag: Tag,
  expression: string,
  finalAns: number,
  explanation: string,
  difficulty: Problem['difficulty'] = 2,
) {
  return question({
    id, title, tag, text: `请用简便方法计算：${expression}。`, difficulty,
    analysis: [explanation], finalQ: '结果是多少？', finalAns, finalUnit: '',
  })
}

function multipleChoice(
  id: string,
  title: string,
  tag: Tag,
  expression: string,
  options: readonly [number, number, number],
  explanation: string,
) {
  const [a, b, c] = options
  return question({
    id, title, tag, difficulty: 2,
    text: `请选择正确的计算结果：${expression}。<br />A. ${a}　B. ${b}　C. ${c}`,
    analysis: [explanation, `所以选 C，结果是 <strong>${c}</strong>。`],
    finalQ: '写出正确选项中的数', finalAns: c, finalUnit: '',
  })
}

function countQuestions(labels: string[], answers: number[]) {
  return labels.map((finalQ, index) => ({ finalQ, finalAns: answers[index], finalUnit: '个' }))
}

const [firstProductCount, ...otherProductCounts] = countQuestions([
  '（1）① 按行数，共多少个？',
  '（1）② 按列数，共多少个？',
  '（2）① 先看一行，共多少个？',
  '（2）② 先数有几组，共多少个？',
  '（3）① 一组 3 个，有 8 组，共多少个？',
  '（3）② 一行 2 组，共 4 行，共多少个？',
], [24, 24, 24, 24, 24, 24])

const [firstDivisionCount, ...otherDivisionCounts] = countQuestions([
  '（1）① 先分成 4 行，一组有多少个？',
  '（1）② 先算总组数，一组有多少个？',
  '（2）① 先分行，一组有多少个？',
  '（2）② 先分左右，一组有多少个？',
  '（3）① 先数左边再翻一倍，一行有多少个？',
  '（3）② 先合左右两边再分行，一行有多少个？',
], [3, 3, 3, 3, 6, 6])

export const PROBLEMS: ProblemSet = {
  pretest: [
    calculation('P1', '复习（1）· 交换加数', 'review', '995＋623＋5', 1623, '先算 995＋5＝1000，再加 623，得 <strong>1623</strong>。', 1),
    calculation('P2', '复习（2）· 结合加数', 'review', '385＋89＋11', 485, '先算 89＋11＝100，再加 385，得 <strong>485</strong>。', 1),
    calculation('P3', '复习（3）· 合并减数', 'review', '787－129－71', 587, '连减两个数可以减它们的和。787－(129＋71)＝787－200＝<strong>587</strong>。', 1),
    calculation('P4', '复习（4）· 交换减数', 'review', '261－28－61', 172, '先减 61 凑成 200，再减 28，得 <strong>172</strong>。', 1),
  ],
  lesson: [
    question({
      id: 'L1', title: '题组一例 1 · 方格里的乘法', tag: 'multiply-grid', difficulty: 2,
      figureNode: <CalculationGrid />,
      text: [
        '观察方格图。把每组左边的两个问题和相应的算式连起来，再说说你发现的规律。',
        '（1）① 一行有 6 个正方形，有 4 行。② 一列有 4 个正方形，有 6 列。备选：4×6＝24，6×4＝24。',
        '（2）① 一组有 3 个，一行有 2 组，有 4 行。② 每行有 2 组，一共有 4 行，一组有 3 个。备选：3×2×4＝24，3×(2×4)＝24。',
        '（3）① 一组有 3 个，有 8 组。② 一组有 3 个，一行有 2 组，有 4 行。备选：3×2×4＝24，3×8＝24。',
      ].join('<br />'),
      analysis: [
        '（1）按行数用 6×4，按列数用 4×6。都有 24 个。交换两个因数的位置，积不变。',
        '（2）先数每行有多少个用 (3×2)×4，先数有多少组用 3×(2×4)。都有 24 个。改变因数的结合方式，积不变。',
        '（3）一组 3 个、共 8 组时用 3×8。每行 2 组、有 4 行时用 3×2×4。都有 24 个。把 8 拆成 2×4，积不变。',
      ],
      ...firstProductCount, additionalQuestions: otherProductCounts,
    }),
    question({
      id: 'L1-1', title: '核心思考 · 运算律为什么能帮我们凑整', tag: 'multiply', difficulty: 2,
      text: '观察 5×96×2＝5×2×96 和 13×25×4＝13×(25×4)。这两道算式为什么要这样变形？',
      analysis: [
        '第一式用了乘法交换律。把 2 换到 5 旁边，先算 5×2＝10，原式等于 10×96＝960。',
        '第二式用了乘法结合律。先算 25×4＝100，原式等于 13×100＝1300。',
      ],
      finalQ: '说明两种凑整方法', finalAns: 0, finalUnit: '', selfAssessment: true,
    }),
    calculation('L2a', '题组一例 2（1）· 换位置凑百', 'multiply', '25×76×4', 7600, '用乘法交换律把 25 和 4 放在一起，100×76＝<strong>7600</strong>。'),
    calculation('L2b', '题组一例 2（2）· 先算最后两个因数', 'multiply', '77×125×8', 77000, '用乘法结合律先算 125×8＝1000，77×1000＝<strong>77000</strong>。'),
    calculation('L3a', '题组一例 3（1）· 找到两组搭档', 'multiply', '2×25×5×4', 1000, '重组为 (2×5)×(25×4)＝10×100＝<strong>1000</strong>。'),
    calculation('L3b', '题组一例 3（2）· 拆 32 凑整', 'multiply', '125×32×25×2', 200000, '拆开 32＝8×4，再算 (125×8)×(25×4)×2＝<strong>200000</strong>。', 3),
    question({
      id: 'L4a', title: '题组一例 4（1）· 先凑出 111', tag: 'special', difficulty: 2,
      text: '已知 3×37＝111，请口算 37×27。',
      analysis: ['27＝3×9，37×27＝(37×3)×9＝111×9＝<strong>999</strong>。'],
      finalQ: '37×27 等于多少？', finalAns: 999, finalUnit: '',
    }),
    question({
      id: 'L4b', title: '题组一例 4（2）· 缺 8 数乘 72', tag: 'special', difficulty: 2,
      text: '已知 12345679×9＝111111111，请口算 12345679×72。',
      analysis: ['72＝9×8，原式＝111111111×8＝<strong>888888888</strong>。'],
      finalQ: '12345679×72 等于多少？', finalAns: 888888888, finalUnit: '',
    }),
    question({
      id: 'L4c', title: '题组一例 4（3）· 凑 2002 后抵消', tag: 'special', difficulty: 3,
      text: '已知 7×11×13＝1001，请口算 2×3×5×7×11×13÷(2004－2)。',
      analysis: ['2004－2＝2002，2×7×11×13＝2002，两者抵消后剩 3×5＝<strong>15</strong>。'],
      finalQ: '这个算式等于多少？', finalAns: 15, finalUnit: '',
    }),
    question({
      id: 'L5', title: '题组二例 1 · 方格里的除法和乘除换位', tag: 'divide-grid', difficulty: 3,
      figureNode: <CalculationGrid split />,
      text: [
        '观察方格图。每种分法都列式，比较同一小题的两种算式，说说你发现了什么。',
        '（1）有 24 个正方形。① 平均分成 4 行，每行分 2 组。② 一边有 4 组，有 2 边。两种情况各求一组有几个正方形。',
        '（2）有 24 个正方形。① 先平均分成 4 行，每行再分 2 组。② 先平均分成左右两边，每边再分 4 组。两种情况各求一组有几个正方形。',
        '（3）① 左边有 12 个正方形，平均分成 4 组，每行有 2 组。② 左右两边各有 12 个正方形，平均分成 4 行。两种情况各求一行有几个正方形。',
      ].join('<br />'),
      analysis: [
        '（1）① 24÷4÷2＝3。② 24÷(4×2)＝3。连续除以两个数，等于除以这两个数的积。',
        '（2）① 24÷4÷2＝3。② 24÷2÷4＝3。交换两个除数的位置，商不变。',
        '（3）① 12÷4×2＝6。② 12×2÷4＝6。同级乘除运算中，调换位置时带上前面的乘号或除号。',
      ],
      ...firstDivisionCount, additionalQuestions: otherDivisionCounts,
    }),
    calculation('L6a', '题组二例 2（1）· 连除合并', 'divide', '4300÷25÷4', 43, '4300÷(25×4)＝4300÷100＝<strong>43</strong>。'),
    calculation('L6b', '题组二例 2（2）· 调整除数顺序', 'divide', '65000÷125÷65', 8, '先算 65000÷65＝1000，再算 1000÷125＝<strong>8</strong>。'),
    calculation('L7a', '题组二例 3（1）· 换顺序再凑整', 'divide', '31000÷25÷31÷4', 10, '(31000÷31)÷(25×4)＝1000÷100＝<strong>10</strong>。', 3),
    calculation('L7b', '题组二例 3（2）· 拆除数找两组搭档', 'divide', '60000÷125÷16÷5', 6, '拆 16＝8×2，三个除数的积是 (125×8)×(2×5)＝10000，所以 60000÷10000＝<strong>6</strong>。', 3),
    calculation('L8a', '题组二例 4（1）· 先算能整除的一对', 'mixed', '2÷7×14', 4, '把 14 连同乘号放到前面，先算 14÷7＝2，再乘 2，得 <strong>4</strong>。'),
    calculation('L8b', '题组二例 4（2）· 直接抵消相同的数', 'mixed', '9×8÷9×8', 64, '把 ÷9 移到第一个 9 后面，(9÷9)×8×8＝<strong>64</strong>。'),
  ],
  homework: [],
  workbook: [],
  supplement: [
    multipleChoice('S1', '一坑时刻 1 · 连乘凑整', 'multiply', '8×5×2×125×4×25', [1110, 100000, 1000000], '先找三组搭档，(8×125)×(5×2)×(4×25)＝1000×10×100。'),
    multipleChoice('S2', '一坑时刻 2 · 拆 64 再凑整', 'multiply', '5×25×125×64', [1110, 100000, 1000000], '拆 64＝8×2×4，分别配成 (5×2)×(25×4)×(125×8)。'),
    multipleChoice('S3', '一坑时刻 3 · 按乘除顺序算', 'mixed', '200÷25×4', [2, 8, 32], '没有括号时，乘除同级，从左到右计算。200÷25＝8，8×4＝32。'),
    calculation('S4a', '思维拓展（1）· 把可整除的数配对', 'mixed', '810×15÷90÷5', 27, '(810÷90)×(15÷5)＝9×3＝<strong>27</strong>。', 3),
    calculation('S4b', '思维拓展（2）· 先乘出整千再除', 'mixed', '6200÷8÷125×10', 62, '6200×10÷(8×125)＝62000÷1000＝<strong>62</strong>。', 3),
  ],
}
