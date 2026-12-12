import type { ExamAnswer } from '../types/attempts'
import type { Question } from '../types/questions'

export function isExamAnswerComplete(question: Question, answer: ExamAnswer | undefined): boolean {
  if (!answer || answer.type !== question.answerType) return false
  if (answer.type === 'single_choice') return !!answer.optionId
  if (answer.type === 'multiple_choice' && question.answerType === 'multiple_choice') return answer.optionIds.length === question.selectionCount
  if (answer.type === 'gap_fill' && question.answerType === 'gap_fill') return question.gaps.every(gap => !!answer.values[gap.id]?.trim() || !!answer.ink?.[gap.id]?.strokes.length)
  if (answer.type === 'matching' && question.answerType === 'matching') return question.items.every(item => !!answer.matches[item.id])
  if (answer.type === 'writing') return !!answer.text.trim()
  if (answer.type === 'speaking') return answer.recordingIds.length > 0
  return answer.type === 'self_check' && answer.checkedIds.length > 0
}
