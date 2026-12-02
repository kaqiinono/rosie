import {
  comparisonForm, comparisonText, flock, groupingDirections, groupingMeasures, groupingOffsetUnit, groupingRelations,
  type GroupingDirection, type GroupingMeasure, type LinearForm,
} from './lesson10-grouping'
import { shuffled, type WorksheetQuestion, type WorksheetRandom } from './model'

type AnimalCounts = readonly [chickens: number, rabbits: number]
type Stem = { text: string; form: LinearForm; offset: number }
type Supplement = {
  type: string
  label: string
  clue(stem: Stem, counts: AnimalCounts): string | undefined
}

function value([a, b]: LinearForm, [chickens, rabbits]: AnimalCounts) {
  return a * chickens + b * rabbits
}

function determinant([a, b]: LinearForm, [c, d]: LinearForm) {
  return a * d - b * c
}

function gcd(a: number, b: number): number {
  return b === 0 ? Math.abs(a) : gcd(b, a % b)
}

const totals = [
  { label: '鸡兔总只数', prefix: '鸡和兔一共有', form: [1, 1], unit: '只' },
  { label: '鸡兔总腿数', prefix: '鸡和兔的腿一共有', form: [2, 4], unit: '条' },
] as const

const sideCounts = [
  { label: '鸡的只数', prefix: '鸡有', form: [1, 0], unit: '只' },
  { label: '兔的只数', prefix: '兔有', form: [0, 1], unit: '只' },
  { label: '鸡的总腿数', prefix: '鸡的腿一共有', form: [2, 0], unit: '条' },
  { label: '兔的总腿数', prefix: '兔的腿一共有', form: [0, 4], unit: '条' },
] as const

function quantitySupplement(type: string, measurement: (typeof totals | typeof sideCounts)[number]): Supplement {
  const { label, form, prefix, unit } = measurement
  return {
    type, label,
    clue: (stem, counts) => determinant(stem.form, form) ? `${prefix} ${value(form, counts)} ${unit}` : undefined,
  }
}

function comparisonSupplements(measure: GroupingMeasure): Supplement[] {
  const first = groupingDirections[0]
  const equalForm = comparisonForm(measure, first, 1)
  const shortName = measure.id === 'heads' ? '只数' : '腿数'
  const [chickenWeight, rabbitWeight] = measure.weights
  const maxOffset = 8 * Math.max(chickenWeight, rabbitWeight)
  return [
    {
      type: '差与相等', label: `${shortName}相等`,
      clue: (stem, counts) => determinant(stem.form, equalForm) && value(equalForm, counts) === 0
        ? comparisonText(measure, first, 1, 0) : undefined,
    },
    ...groupingDirections.flatMap<Supplement>(direction => {
      const { animal, other, index } = direction
      const difference = comparisonForm(measure, direction, 1)
      const differenceSign = index === 0 ? 1 : -1
      return [
        {
          type: '差与相等', label: `${shortName} · 鸡比兔${differenceSign > 0 ? '多' : '少'}`,
          clue(stem, counts) {
            const offset = value(difference, counts)
            if (offset > 0 && determinant(stem.form, difference)) return comparisonText(measure, first, 1, differenceSign * offset)
          },
        },
        {
          type: '整倍数', label: `${shortName} · ${animal}是${other}的几倍`,
          clue(stem, counts) {
            const factor = measure.weights[index] * counts[index] / (measure.weights[1 - index] * counts[1 - index])
            if (Number.isInteger(factor) && factor >= 2 && factor <= 8 && determinant(stem.form, comparisonForm(measure, direction, factor))) {
              return comparisonText(measure, direction, factor, 0)
            }
          },
        },
        ...(['多', '少'] as const).map<Supplement>(word => ({
          type: '倍数带余量', label: `${shortName} · ${animal}比${other}的几倍${word}几`,
          clue(stem, counts) {
            for (const factor of [2, 3, 4]) {
              const form = comparisonForm(measure, direction, factor)
              const offset = value(form, counts)
              if (offset * (word === '多' ? 1 : -1) <= 0 || Math.abs(offset) > maxOffset) continue
              if (determinant(stem.form, form)) return comparisonText(measure, direction, factor, offset)
            }
          },
        })),
      ]
    }),
    {
      type: '非整倍数的比', label: `${shortName}比`,
      clue(stem, [chickens, rabbits]) {
        const chicken = chickenWeight * chickens
        const rabbit = rabbitWeight * rabbits
        const divisor = gcd(chicken, rabbit)
        const a = chicken / divisor
        const b = rabbit / divisor
        if (a < 2 || b < 2 || a > 9 || b > 9 || !determinant(stem.form, [b * chickenWeight, -a * rabbitWeight])) return
        return `鸡的${measure.quantity}与兔的${measure.quantity}之比是 ${a}∶${b}`
      },
    },
  ]
}

const supplements = [
  ...totals.map(measurement => quantitySupplement('总量', measurement)),
  ...sideCounts.map(measurement => quantitySupplement('单边数量', measurement)),
  ...groupingMeasures.flatMap(comparisonSupplements),
  ...[...totals, ...sideCounts].map<Supplement>(({ label, form, unit }) => ({
    type: '数量范围', label: `${label}范围`,
    clue(stem, counts) {
      // The integer solutions move by the primitive step of the stem's equation.
      const step = Math.abs(determinant(stem.form, form)) / gcd(...stem.form)
      if (!step) return
      const amount = value(form, counts)
      return `${label}比 ${Math.max(0, amount - step)} ${unit}多，比 ${amount + step} ${unit}少`
    },
  })),
]

function makeStem(measure: GroupingMeasure, direction: GroupingDirection, factor: number, offset: number): Stem {
  return { text: comparisonText(measure, direction, factor, offset), form: comparisonForm(measure, direction, factor), offset }
}

function buildStemPool() {
  const stems = groupingMeasures.flatMap(measure => [
    makeStem(measure, groupingDirections[0], 1, 0),
    ...groupingRelations.flatMap(relation => groupingDirections.flatMap(direction => {
      const offsetUnit = relation.offsetSign * groupingOffsetUnit(measure, relation, direction)
      const offsets = offsetUnit ? [1, 2, 3, 4].map(n => n * offsetUnit) : [0]
      return relation.factors.flatMap(factor => offsets.map(offset => makeStem(measure, direction, factor, offset)))
    })),
  ])

  const possibleCounts: AnimalCounts[] = []
  for (let chickens = 1; chickens <= 24; chickens++) {
    for (let rabbits = 1; rabbits <= 24; rabbits++) possibleCounts.push([chickens, rabbits])
  }

  return stems.map(stem => {
    const compatible = possibleCounts.filter(counts => value(stem.form, counts) === stem.offset)
    return supplements.map(supplement => compatible.flatMap<WorksheetQuestion>(counts => {
      const clue = supplement.clue(stem, counts)
      return clue ? [{
        type: supplement.type, variant: supplement.label, sharedStem: stem.text,
        text: `如果${clue}，原来鸡、兔各有多少只？`, answer: flock(...counts), source: '生成新题',
      }] : []
    }))
  }).filter(stem => stem.some(questions => questions.length))
}

let stemPool: ReturnType<typeof buildStemPool> | undefined

function generate(random: WorksheetRandom): WorksheetQuestion[] {
  const stems = shuffled(stemPool ??= buildStemPool(), random)
  const remaining = new Set(supplements.keys())
  const questions: WorksheetQuestion[] = []

  while (remaining.size) {
    const choices = stems.map(stem => ({ stem, types: [...remaining].filter(index => stem[index].length) }))
    // Sample the first stem freely. Then reuse each later stem for as many uncovered types as possible.
    const { stem, types } = questions.length
      ? choices.reduce((best, current) => current.types.length > best.types.length ? current : best)
      : choices[0]
    if (!types.length) throw new Error('补充条件专项缺少可用题型')
    const usedAnswers = new Set<string>()
    for (const index of types) {
      const unused = stem[index].filter(question => !usedAnswers.has(question.answer))
      const question = random.pick(unused.length ? unused : stem[index])
      usedAnswers.add(question.answer)
      remaining.delete(index)
      questions.push({ ...question })
    }
  }
  return questions
}

export const supplementPractice = { count: supplements.length, generate }
