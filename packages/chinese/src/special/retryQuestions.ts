import type { SpecialQuestion } from './bank'

// 正练按字存进度。加练时同字不同笔次各占一个位置，批改仍回到原字的对应笔次。
export function workbookKey(key: string) {
  return key.startsWith('g2a:stroke-order:') ? key.replace(/#\d+$/, '') : key
}

export function retryKey(question: SpecialQuestion) {
  const stroke = question.choice?.strokeNumber
  return stroke ? workbookKey(question.key) + '#' + stroke : question.key
}

// 只允许选择当前教材仍可用的原题及有效笔次。选项和正确答案由题库生成。
export function selectWorkbookQuestions(bank: SpecialQuestion[], keys: readonly string[]) {
  if (!keys.length) return []
  const allowed = new Set(keys)
  return bank.flatMap(question => {
    if (allowed.has(question.key)) return [question]
    if (question.kind !== 'stroke-order' || !question.choicePool) return []
    const pool = question.choicePool
    return pool.answers.flatMap((_, index) => {
      const key = question.key + '#' + (index + 1)
      return allowed.has(key) ? [{ ...question, key, choicePool: { ...pool, fixedStroke: index + 1 } }] : []
    })
  })
}
