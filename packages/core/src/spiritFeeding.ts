export const spiritElementRates = {
  star: { step: 5, xp: 1, coins: 1 },
  moon: { step: 1, xp: 1, coins: 2 },
  sun: { step: 1, xp: 5, coins: 10 },
  cloud: { step: 1, xp: 1, coins: 2 },
} as const

export type SpiritFeedingRequest = {
  subject: 'calc' | 'english' | 'math' | 'chinese'
  amount: number
  pet: 'baize' | 'qinglong' | 'suanni' | 'unicorn' | 'xuanwu'
  /** Local feedback for this result screen only, never sent with the debit. */
  onConfirmed?: (used: number) => void
}

const listeners = new Set<(request: SpiritFeedingRequest) => void>()

/** Opens a preview only. The owner still has to confirm any spending. */
export function openSpiritFeeding(request: SpiritFeedingRequest) {
  for (const listener of listeners) listener(request)
}

export function subscribeSpiritFeeding(listener: (request: SpiritFeedingRequest) => void) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
