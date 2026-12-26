import type { ReviewItem } from './types'
import { exerciseOf } from './exerciseBank'

export function reviewReward(item: ReviewItem) {
  const kind = item.spelling ? 'spelling' : item.choices?.length || exerciseOf(item) ? 'choice'
    : item.ink ? 'ink' : item.id.startsWith('poem-') ? 'poem' : item.topic === 'recite' ? 'recite'
    : item.write || item.topic === 'sentence' || item.topic === 'expression' ? 'sentence' : 'choice'
  const target = item.rewardTarget ?? (item.ink
    ? item.dailySyllables || item.answer.length > 1 ? 'word:' + item.title : 'write:' + item.answer
    : null)
  return { kind, target }
}
