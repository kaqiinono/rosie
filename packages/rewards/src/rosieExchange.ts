import { spiritElementRates } from '@rosie/core/spirit-feeding'

export type RosieAmounts = Record<keyof typeof spiritElementRates, number>

export function quoteRosieExchange(amounts: RosieAmounts) {
  return (Object.keys(spiritElementRates) as (keyof RosieAmounts)[]).reduce(
    (sum, key) => sum + Math.floor(amounts[key] / spiritElementRates[key].step) * spiritElementRates[key].coins, 0,
  )
}
