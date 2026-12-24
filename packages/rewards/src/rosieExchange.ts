import { spiritElementRates } from '@rosie/core/spirit-feeding'

export type RosieAmounts = Record<keyof typeof spiritElementRates, number>

export function quoteRosieExchange(amounts: RosieAmounts) {
  return (Object.keys(spiritElementRates) as (keyof RosieAmounts)[]).reduce(
    (sum, key) => sum + amounts[key] * spiritElementRates[key].coins, 0,
  )
}
