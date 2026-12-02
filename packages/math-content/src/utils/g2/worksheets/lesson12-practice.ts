import { shuffled, variant, type LessonPractice, type Original, type WorksheetQuestion, type WorksheetRandom } from './model'

type Couplet = readonly [string, string]
type CoupletProblem = { context: string; question: string; answer: string; couplet: Couplet; drawContext?: string }
type CoupletVariant = ReturnType<typeof variant> & { draw?: (random: WorksheetRandom) => WorksheetQuestion }
export type CoupletGroup = { id: string; label: string; variants: CoupletVariant[] }

export function coupletLine(each: string, balance: number, unit: string) {
  return `${each}，${balance === 0 ? '恰好' : `${balance > 0 ? '余' : '缺'}${Math.abs(balance)}${unit}`}`
}

function writtenCouplet(couplet: Couplet) {
  return couplet.map(line => `${line}。`).join('\n')
}

export function coupletVariant(id: string, label: string, make: (random: WorksheetRandom) => CoupletProblem, originals: Original[]) {
  return {
    ...variant(id, label, random => {
      const { context, question, answer } = make(random)
      return { text: context + question, answer }
    }, originals),
    draw(random: WorksheetRandom): WorksheetQuestion {
      const { context, drawContext, couplet } = make(random)
      return { type: '转化对联', variant: label, text: drawContext ?? context, answer: writtenCouplet(couplet), source: '生成新题' }
    },
  }
}

const contexts = [
  { setup: '把一批贴纸分给同一组同学', each: '每人分', unit: '张', objects: '同学人数', objectAnswer: '人', total: '贴纸总张数' },
  { setup: '给同一批同学安排座位', each: '每桌坐', unit: '人', objects: '桌子张数', objectAnswer: '张', total: '同学总人数' },
  { setup: '计划在固定天数内读完同一本书', each: '每天读', unit: '页', objects: '原计划的天数', objectAnswer: '天', total: '全书的页数' },
] as const

const targets = [
  { label: '求分配对象数', objects: true, total: false },
  { label: '求总量', objects: false, total: true },
  { label: '求分配对象数和总量', objects: true, total: true },
] as const

type Category = '盈盈' | '盈恰' | '盈亏' | '恰亏' | '亏亏'
type StandardCase = {
  category: Category
  context: typeof contexts[number]
  firstEach: number
  secondEach: number
  firstBalance: number
  objects: number
  target: typeof targets[number]
}

function standardCases(random: WorksheetRandom): StandardCase[] {
  const [surplusContext, exactContext, shortageContext] = shuffled(contexts, random)
  const surplusEach = random.int(3, 7)
  const surplus = 6 * random.int(3, 5)
  const steps = shuffled([1, 2, 3], random)
  const surplusCases = targets.flatMap<StandardCase>((target, index) => {
    const step = steps[index]
    const exactObjects = surplus / step
    const base = { context: surplusContext, firstEach: surplusEach, secondEach: surplusEach + step, firstBalance: surplus, target }
    return [
      { ...base, category: '盈盈', objects: exactObjects - random.int(1, 3) },
      { ...base, category: '盈恰', objects: exactObjects },
      { ...base, category: '盈亏', objects: exactObjects + random.int(1, 3) },
    ]
  })

  const exactEach = random.int(3, 8)
  const shortageEach = random.int(3, 8)
  const shortage = -random.int(1, shortageEach)
  const exactCases = targets.map<StandardCase>((target, index) => ({
    category: '恰亏', context: exactContext, firstEach: exactEach, secondEach: exactEach + steps[index],
    firstBalance: 0, objects: random.int(4, 12), target,
  }))
  const shortageCases = targets.map<StandardCase>((target, index) => ({
    category: '亏亏', context: shortageContext, firstEach: shortageEach, secondEach: shortageEach + steps[index],
    firstBalance: shortage, objects: random.int(4, 12), target,
  }))
  return [...surplusCases, ...exactCases, ...shortageCases]
}

function standardLines(problem: StandardCase): Couplet {
  const { context, firstEach, firstBalance, secondEach, objects } = problem
  const secondBalance = firstBalance - objects * (secondEach - firstEach)
  return [
    coupletLine(`${context.each}${firstEach}${context.unit}`, firstBalance, context.unit),
    coupletLine(`${context.each}${secondEach}${context.unit}`, secondBalance, context.unit),
  ]
}

function calculationAnswer({ context, firstEach, secondEach, firstBalance, objects }: StandardCase) {
  const secondBalance = firstBalance - objects * (secondEach - firstEach)
  const total = firstEach * objects + firstBalance
  const totalDifference = firstBalance < 0 ? `${-secondBalance}−${-firstBalance}` : secondBalance < 0
    ? `${firstBalance}＋${-secondBalance}` : `${firstBalance}−${secondBalance}`
  const objectsFormula = `（${totalDifference}）÷（${secondEach}−${firstEach}）＝${objects}${context.objectAnswer}`
  const balanceCorrection = firstBalance > 0 ? `＋${firstBalance}` : firstBalance < 0 ? `−${-firstBalance}` : ''
  const totalFormula = `${firstEach}×${objects}${balanceCorrection}＝${total}${context.unit}`
  return { objectsFormula, totalFormula, total }
}

function calculationQuestion(problem: StandardCase): WorksheetQuestion {
  const { category, context, target } = problem
  const [first, second] = standardLines(problem)
  const { objectsFormula, totalFormula, total } = calculationAnswer(problem)
  const asks = [target.objects && context.objects, target.total && context.total].filter(Boolean).join('和')
  return {
    type: category, variant: target.label, sharedStem: `${context.setup}。第一行：${first}`,
    text: `第二行：${second}。列式求${asks}。`,
    answer: target.total ? `${objectsFormula}\n${totalFormula}` : objectsFormula, source: '生成新题',
    gradingAnswer: [target.objects && `${context.objects} ${problem.objects}${context.objectAnswer}`,
      target.total && `${context.total} ${total}${context.unit}`].filter(Boolean).join('，'),
  }
}

function individualAdjustment(random: WorksheetRandom): WorksheetQuestion {
  const missed = random.int(3, 6)
  const each = missed + random.int(2, 4)
  const text = `同学们去植树。每人种${each - 1}棵，正好种完。如果有一人只种${each - missed}棵，其他人每人种${each}棵，也正好种完。`
  return { type: '转化对联', variant: '个别人少分', text, answer: writtenCouplet([
    coupletLine(`每人种${each - 1}棵`, 0, '棵'), coupletLine(`每人种${each}棵`, -missed, '棵'),
  ]), source: '生成新题' }
}

function lighterLastDay(random: WorksheetRandom): WorksheetQuestion {
  const slow = random.int(4, 8)
  const missing = random.int(1, 3)
  const text = `计划读完一本书。每天读${slow}页，要比原计划多读一天才能读完。如果每天读${slow + 1}页，可以按期读完，最后一天还可以少读${missing}页。`
  return { type: '转化对联', variant: '延后完成与最后一天少读', text, answer: writtenCouplet([
    coupletLine(`每天读${slow}页`, slow, '页'), coupletLine(`每天读${slow + 1}页`, -missing, '页'),
  ]), source: '生成新题' }
}

function packagesAndMissedRecipient(random: WorksheetRandom): WorksheetQuestion {
  const each = random.pick([3, 5])
  const pack = 2 * (each + 2)
  const packages = random.int(5, 10)
  const surplus = 4 * packages - each
  const text = `给同学们分果冻，每袋有${pack}个。每人分${each}个，还剩${Math.floor(surplus / pack)}整袋零${surplus % pack}个。每人改分${each + 2}个，恰好有1人完全没分到，也没有散件剩下。`
  return { type: '转化对联', variant: '整袋加散件与整份未领到', text, answer: writtenCouplet([
    coupletLine(`每人分${each}个`, surplus, '个'), coupletLine(`每人分${each + 2}个`, -(each + 2), '个'),
  ]), source: '生成新题' }
}

function removedAndPartial(random: WorksheetRandom): WorksheetQuestion {
  const capacity = random.int(6, 12)
  const missing = capacity % 2 === 0 ? 1 : 2
  const text = `旅游团来回乘坐同一批客车。去时每车通常坐${capacity - 2}人，最后一车多坐了1人。回来时有1辆车停用，剩下的车按每车${capacity}人安排，只有1辆车空了${missing}个座位，其余坐满。`
  return { type: '转化对联', variant: '个别超额、减少对象与未坐满', text, answer: writtenCouplet([
    coupletLine(`每车坐${capacity - 2}人`, 1, '人'), coupletLine(`每车坐${capacity}人`, -capacity - missing, '人'),
  ]), source: '生成新题' }
}

function totalInPacks(random: WorksheetRandom): WorksheetQuestion {
  const pack = random.int(5, 10)
  const each = random.int(3, 6)
  const problem: StandardCase = {
    category: '盈亏', context: contexts[0], firstEach: each, secondEach: each + 2,
    firstBalance: pack, objects: pack, target: targets[2],
  }
  const [first, second] = standardLines(problem)
  const { objectsFormula, totalFormula, total } = calculationAnswer(problem)
  return {
    type: '结果换算', variant: '由总量换成整袋数', sharedStem: `一批贴纸每袋装${pack}张。第一行：${first}`,
    text: `第二行：${second}。列式求一共有多少整袋贴纸。`,
    answer: `${objectsFormula}\n${totalFormula}\n${total}÷${pack}＝${total / pack}袋`, source: '生成新题',
    gradingAnswer: `${total / pack}袋`,
  }
}

function thirdSeatingPlan(random: WorksheetRandom): WorksheetQuestion {
  const each = random.int(3, 6)
  const tables = random.int(6, 12)
  const missing = random.int(1, 2)
  const thirdEach = each + random.int(4, 6)
  const problem: StandardCase = {
    category: '盈亏', context: contexts[1], firstEach: each, secondEach: each + 2,
    firstBalance: tables * 2 - missing, objects: tables, target: targets[2],
  }
  const [first, second] = standardLines(problem)
  const { objectsFormula, totalFormula, total } = calculationAnswer(problem)
  const needed = Math.ceil(total / thirdEach)
  return {
    type: '第三种方案', variant: '求最多可空出的整桌', sharedStem: `班会排座位。第一行：${first}`,
    text: `第二行：${second}。现在每桌最多坐${thirdEach}人，列式求最多能空出几张整桌。`,
    answer: `${objectsFormula}\n${totalFormula}\n${total}÷${thirdEach}，有余数时多用一张，至少要${needed}张。\n${tables}−${needed}＝${tables - needed}张`,
    source: '生成新题', gradingAnswer: `${tables - needed}张`,
  }
}

const extraDraw = [individualAdjustment, lighterLastDay, packagesAndMissedRecipient, removedAndPartial]
const extraCalculation = [totalInPacks, thirdSeatingPlan]

export function balancePracticeModes(groups: CoupletGroup[]): LessonPractice[] {
  const conversionDraw = groups.flatMap(group => group.variants.flatMap(item => item.draw ? [item.draw] : []))
  const categoriesPerTarget = 5
  return [
    {
      mode: 'balance-couplets', title: '画对联专项', count: categoriesPerTarget + conversionDraw.length + extraDraw.length,
      description: '练习从题意整理出两行盈亏条件。覆盖标准盈亏和单位换算、空桌、增减对象、时间变化等转化。',
      example: '例如每袋 6 个，余 2 整袋、缺 1 整袋，写对联时分别换成余 12 个、缺 6 个。',
      generate(random) {
        const standard = standardCases(random).filter(problem => problem.target === targets[0]).map<WorksheetQuestion>(problem => {
          const [first, second] = standardLines(problem)
          return {
            type: '基础对联', variant: problem.category,
            text: `${problem.context.setup}。第一种方案是${first}。改用第二种方案时，${second}。`,
            answer: writtenCouplet([first, second]), source: '生成新题',
          }
        })
        return [...standard, ...[...conversionDraw, ...extraDraw].map(draw => draw(random))]
      },
    },
    {
      mode: 'balance-calculation', title: '看对联列式', count: categoriesPerTarget * targets.length + extraCalculation.length,
      description: '根据整理好的对联列式，练习五种盈亏关系，并求对象数、总量、换算后的单位数或第三种方案的结果。',
      example: '例如每人分 4 个余 12 个，每人分 6 个缺 6 个，用（12＋6）÷（6－4）求人数。',
      generate: random => [...standardCases(random).map(calculationQuestion), ...extraCalculation.map(make => make(random))],
    },
  ]
}
