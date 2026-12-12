import type { QuestionGroup } from '../types/content'

/** Keep the original groups for persistence, even when several share one printed Part. */
export function groupByPart(groups: readonly QuestionGroup[]): QuestionGroup[][] {
  const parts = new Map<number, QuestionGroup[]>()
  for (const group of groups) {
    const part = parts.get(group.partNumber)
    if (part) part.push(group)
    else parts.set(group.partNumber, [group])
  }
  return [...parts.values()]
}

export function questionRange(groups: readonly QuestionGroup[]): string {
  const numbers = groups.flatMap(group => group.questions
    .filter(question => question.scoring.kind !== 'example')
    .map(question => question.location.questionNumber))
  if (numbers.length < 2) return numbers[0] ?? ''
  return numbers.every((number, index) => Number(number) === Number(numbers[0]) + index)
    ? `${numbers[0]}–${numbers.at(-1)}`
    : numbers.join('、')
}

function plainInstruction(group: QuestionGroup) {
  const [block] = group.instructions
  if (group.instructions.length !== 1 || block.kind !== 'text' || block.presentation
    || block.answerSlots?.length || block.sentences?.length || group.activities?.length) return
  return block.text.trim().replace(/\s+/g, ' ')
}

export type ReadingLayout = { kind: 'message'; number: string; hideRepeatedInstruction: boolean } | { kind: 'passage' }

export function readingLayout(group: QuestionGroup, first: QuestionGroup): ReadingLayout | undefined {
  if (group.sectionId !== 'reading_writing' || group.role !== 'exam' || !group.materialIds.length) return
  const question = group.questions.find(item => item.scoring.kind !== 'example')
  const type = question?.classification.questionTypeId
  if (group.partNumber === 1 && group.questions.length === 1 && question && type === 'short_messages') {
    const instruction = plainInstruction(first)
    return {
      kind: 'message', number: question.location.questionNumber,
      hideRepeatedInstruction: first.id !== group.id && !!instruction && instruction === plainInstruction(group),
    }
  }
  if (type === 'multiple_text_matching' || type === 'long_text_choice') return { kind: 'passage' }
}
