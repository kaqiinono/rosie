import { lifeWishThreshold, type Rules } from './types'

export const wishBudgetYuan = 10
export const gemRewardPayout = { calc: 6, math: 6, english: 30 } as const

export function gemExchangeCost(rules: Rules) {
  return { academic: rules.wish, life: lifeWishThreshold(rules) }
}
