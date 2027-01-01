import { coinReward, conceptKeyOf, replayQuestion } from '@rosie/calc/utils/spirit-questions'
import { questionStars } from '@rosie/english/utils/englishQuestionTypes'
import type { Question } from './questions'

// Freeze source units with the server's question. Only the database knows the submitted
// answer, independent streak, previous credits and remaining daily allowance.
export function pricedQuestion(q: Question, position: number): Question {
  switch (q.subject) {
    case 'calc': {
      const coinBase = q.coinBase ?? replayQuestion({ signature:q.key, level:0,
        blockId:q.sourceBlockId, mixedOpId:q.sourceMixedOpId })?.coinBase
      if (!coinBase) throw new Error('missing_calc_reward')
      // Like a regular untimed session, pass the streak before the current answer.
      const streakUnits = Array.from({ length:position+1 },(_,prior) => coinReward({ coinBase },prior))
      return { ...q, identity:conceptKeyOf(q.key), coinBase, rewardUnits:coinBase, streakUnits }
    }
    case 'english': {
      if (q.english) return { ...q, rewardUnits:questionStars(q.english.type) }
      // Grammar has no separate wallet tariff. Use the equivalent selection / contextual blank.
      const type = q.kind === 'choice' ? 'B' : q.key.startsWith('spelling:') && !q.prompt.includes('____') ? 'C' : 'E'
      return { ...q, rewardUnits:questionStars(type) }
    }
    case 'math':
      return { ...q, rewardUnits:1 }
    case 'chinese':
      return { ...q, rewardUnits:q.rewardUnits ?? (q.kind === 'choice' ? 1 : 2) }
  }
}
