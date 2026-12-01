import { getDecorationQuote, withOwnedDecoration, type DecorationCollection, type DecorationDuration, type DecorationOffer, type DecorationWallet } from '@/lib/time-tree/decorations'

export type ExchangeState = DecorationWallet & { now: number; owned: DecorationCollection }

export const initialExchange: ExchangeState = {
  now: Date.parse('2026-12-01T16:00:00+08:00'),
  sun: 32,
  water: 18,
  owned: {},
}

export function applyExchange(state: ExchangeState, offer: DecorationOffer, days: DecorationDuration): ExchangeState {
  const quote = getDecorationQuote(state, state.owned[offer.id], offer, days, state.now)
  if (quote.missingSun || quote.missingWater) return state
  return {
    ...state,
    sun: state.sun - quote.sun,
    water: state.water - quote.water,
    owned: withOwnedDecoration(state.owned, offer, { expiresAt: quote.expiresAt, shown: quote.shown }),
  }
}
