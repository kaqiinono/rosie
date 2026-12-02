import { group, variant } from './model'

export type LinearForm = readonly [number, number]

export const groupingMeasures = [
  { id: 'heads', label: '按头数分组', prefix: '头', quantity: '只数', unit: '只', weights: [1, 1] },
  { id: 'legs', label: '按腿数分组', prefix: '腿', quantity: '总腿数', unit: '条', weights: [2, 4] },
] as const

export const groupingRelations = [
  { id: 'difference', label: '差', factors: [1], offsetSign: 1 },
  { id: 'ratio', label: '倍', factors: [2, 3, 4], offsetSign: 0 },
  { id: 'ratio-more', label: '倍多几', factors: [2, 3, 4], offsetSign: 1 },
  { id: 'ratio-less', label: '倍少几', factors: [2, 3, 4], offsetSign: -1 },
] as const

export const groupingDirections = [
  { id: 'chicken', index: 0, animal: '鸡', other: '兔' },
  { id: 'rabbit', index: 1, animal: '兔', other: '鸡' },
] as const

export type GroupingMeasure = typeof groupingMeasures[number]
export type GroupingRelation = typeof groupingRelations[number]
export type GroupingDirection = typeof groupingDirections[number]

export function flock(chickens: number, rabbits: number) {
  return '鸡 ' + chickens + ' 只，兔 ' + rabbits + ' 只'
}

export function comparisonForm(measure: GroupingMeasure, direction: GroupingDirection, factor: number): LinearForm {
  const [chicken, rabbit] = measure.weights
  return direction.index === 0 ? [chicken, -factor * rabbit] : [-factor * chicken, rabbit]
}

export function comparisonText(measure: GroupingMeasure, direction: GroupingDirection, factor: number, offset: number) {
  if (factor === 1 && offset === 0) return `鸡和兔的${measure.quantity}相等`
  const subject = `${direction.animal}的${measure.quantity}`
  const reference = `${direction.other}的${measure.quantity}`
  const comparison = factor === 1 ? reference : `${reference}的 ${factor} 倍`
  if (!offset) return `${subject}是${comparison}`
  return `${subject}比${comparison}${offset > 0 ? '多' : '少'} ${Math.abs(offset)} ${measure.unit}`
}

export function groupingOffsetUnit(measure: GroupingMeasure, relation: GroupingRelation, direction: GroupingDirection) {
  // A leg difference can be adjusted on the chicken side in increments of two.
  return relation.id === 'difference' ? measure.weights[0] : measure.weights[direction.index]
}

function groupingAnswer(measure: GroupingMeasure, direction: GroupingDirection, factor: number) {
  if (measure.id === 'heads') return direction.index === 0 ? flock(factor, 1) : flock(1, factor)
  if (direction.index === 0) return flock(2 * factor, 1)
  const divisor = factor % 2 === 0 ? 2 : 1
  return flock(2 / divisor, factor / divisor)
}

export const groupingPractice = groupingMeasures.map(measure => group(`group-by-${measure.id}`, measure.label, [
  variant('equal', measure.prefix + '数相等', () => ({
    text: `${comparisonText(measure, groupingDirections[0], 1, 0)}。画出最小的一组鸡和兔。`,
    answer: groupingAnswer(measure, groupingDirections[0], 1),
  })),
  ...groupingRelations.flatMap(relation => groupingDirections.map(direction =>
    variant(`${relation.id}-${direction.id}`, `${measure.prefix}${relation.label} · ${direction.animal}对${direction.other}`, random => {
      const factor = relation.id === 'difference' ? 1 : random.int(2, 4)
      const offset = relation.offsetSign ? relation.offsetSign * random.int(1, 4) * groupingOffsetUnit(measure, relation, direction) : 0
      const drawing = offset ? '' : '画出最小的一组鸡和兔。'
      return {
        text: `${comparisonText(measure, direction, factor, offset)}。${drawing}`,
        answer: groupingAnswer(measure, direction, factor),
      }
    }),
  )),
]))
