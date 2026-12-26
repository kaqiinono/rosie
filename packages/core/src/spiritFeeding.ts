// step is the coin exchange size. Star EXP has a separate practice rate.
export const spiritElementRates = {
  star: { step: 5, xpStep: 15, xp: 1, coins: 1 },
  moon: { step: 1, xp: 1, coins: 1 },
  sun: { step: 1, xp: 5, coins: 5 },
  cloud: { step: 1, xp: 1, coins: 1 },
} as const
