export const decorationPriceTiers = {
  plant: { label: '蘑菇与植物', sun: 6, water: 4 },
  critter: { label: '小动物与灯', sun: 8, water: 8 },
  fixture: { label: '小型设施', sun: 16, water: 10 },
  treehouse: { label: '树屋', sun: 28, water: 14 },
} as const

export const decorationOffers = [
  { id: 'acorn-treehouse', name: '橡果树屋', placement: 'trunk', tier: 'treehouse' },
  { id: 'blue-birdhouse', name: '蓝顶鸟屋', placement: 'trunk', tier: 'fixture' },
  { id: 'squirrel-mailbox', name: '松鼠信箱', placement: 'trunk', tier: 'fixture' },
  { id: 'firefly-lamp', name: '萤火虫小灯', placement: 'left-root', tier: 'critter' },
  { id: 'mushrooms', name: '红蘑菇丛', placement: 'left-root', tier: 'plant' },
  { id: 'snail', name: '背壳小蜗牛', placement: 'left-root', tier: 'critter' },
  { id: 'honey-mushrooms', name: '蜜黄小蘑菇', placement: 'left-root', tier: 'plant' },
  { id: 'hedgehog', name: '栗子小刺猬', placement: 'left-root', tier: 'critter' },
  { id: 'daisy-pot', name: '雏菊花盆', placement: 'right-root', tier: 'plant' },
  { id: 'strawberry-pot', name: '草莓盆栽', placement: 'right-root', tier: 'plant' },
  { id: 'frog-basin', name: '青蛙小水盆', placement: 'right-root', tier: 'critter' },
  { id: 'rabbit', name: '白耳小兔', placement: 'right-root', tier: 'critter' },
  { id: 'squirrel', name: '抱栗小松鼠', placement: 'right-root', tier: 'critter' },
] as const

export const decorationPlacements = [
  { id: 'trunk', label: '树干', position: '树干右侧' },
  { id: 'left-root', label: '左树根', position: '树根左侧' },
  { id: 'right-root', label: '右树根', position: '树根右侧' },
] as const satisfies readonly { id: DecorationPlacement; label: string; position: string }[]

export const decorationDurations = [7, 14, 30] as const
const multipliers = { 7: 1, 14: 1.5, 30: 2.5 }
const dayMs = 24 * 60 * 60 * 1000

export type DecorationOffer = (typeof decorationOffers)[number]
export type DecorationId = DecorationOffer['id']
export type DecorationPlacement = DecorationOffer['placement']
export type DecorationDuration = (typeof decorationDurations)[number]
export type OwnedDecoration = { expiresAt: number; shown: boolean }
export type DecorationCollection = Partial<Record<DecorationId, OwnedDecoration>>
export type DecorationWallet = { sun: number; water: number }
export type DecorationPrices = Partial<Record<DecorationId, DecorationWallet>>
export const defaultDecorationPrices = Object.fromEntries(decorationOffers.map(({ id, tier }) => {
  const { sun, water } = decorationPriceTiers[tier]
  return [id, { sun, water }]
})) as Record<DecorationId, DecorationWallet>
export const maxDecorationBasePrice = Math.floor(Number.MAX_SAFE_INTEGER / 2.5)
export type DecorationPurchase = DecorationWallet & {
  id: DecorationId
  days: DecorationDuration
  previousExpiry: number | null
}
export type DecorationVisibility = { id: DecorationId; shown: boolean }

export function withOwnedDecoration(
  collection: DecorationCollection | undefined, offer: DecorationOffer, owned: OwnedDecoration,
): DecorationCollection {
  const next = { ...collection, [offer.id]: owned }
  if (owned.shown) {
    for (const other of decorationOffers) {
      if (other.id === offer.id || other.placement !== offer.placement) continue
      const previous = next[other.id]
      if (previous?.shown) next[other.id] = { ...previous, shown: false }
    }
  }
  return next
}

export function getDecorationOffer(id: unknown) {
  return decorationOffers.find(offer => offer.id === id)
}

export function isDecorationDuration(days: unknown): days is DecorationDuration {
  return decorationDurations.some(duration => duration === days)
}

export function getDecorationQuote(
  wallet: DecorationWallet, owned: OwnedDecoration | undefined, offer: DecorationOffer, days: DecorationDuration, now: number,
  prices: DecorationPrices = defaultDecorationPrices,
) {
  const active = owned !== undefined && owned.expiresAt > now
  const base = prices[offer.id] ?? defaultDecorationPrices[offer.id]
  const firstSun = Math.ceil(base.sun * multipliers[days])
  const firstWater = Math.ceil(base.water * multipliers[days])
  const sun = owned ? Math.ceil(firstSun / 2) : firstSun
  const water = owned ? Math.ceil(firstWater / 2) : firstWater

  return {
    sun,
    water,
    missingSun: Math.max(0, sun - wallet.sun),
    missingWater: Math.max(0, water - wallet.water),
    expiresAt: (active ? owned.expiresAt : now) + days * dayMs,
    shown: active ? owned.shown : true,
  }
}

export type DecorationQuote = ReturnType<typeof getDecorationQuote>

export function decorationShortage(quote: DecorationQuote) {
  return [
    quote.missingSun ? `${quote.missingSun} 点阳光` : '',
    quote.missingWater ? `${quote.missingWater} 滴水` : '',
  ].filter(Boolean).join('、')
}

export function nextDecorationExpiry(decorations: DecorationCollection | undefined, now: number) {
  let next = Infinity
  for (const offer of decorationOffers) {
    const expiresAt = decorations?.[offer.id]?.expiresAt
    if (expiresAt !== undefined && expiresAt > now) next = Math.min(next, expiresAt)
  }
  return next
}
