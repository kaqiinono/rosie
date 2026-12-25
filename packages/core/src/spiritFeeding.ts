// XP is credited automatically. Coins require exchanging a complete group of step elements.
export const spiritElementRates = {
  star: { step: 5, xp: 1, coins: 1 },
  moon: { step: 1, xp: 1, coins: 1 },
  sun: { step: 1, xp: 5, coins: 5 },
  cloud: { step: 1, xp: 1, coins: 1 },
} as const

// Stable purchase identifiers. Legacy berry and cake are now peach and nectar.
export const foodCodes = [
  'apple', 'strawberry', 'berry', 'cream_cake', 'rainbow', 'cake', 'lotus', 'feast', 'banquet',
] as const
export type SpiritFoodCode = (typeof foodCodes)[number]
