import type { RosieAmounts } from './rosieExchange'
import type { SpiritFoodCode } from '@rosie/core/spirit-feeding'

export type FoodCode = SpiritFoodCode
export type FoodProduct = { sku: FoodCode; title: string; price: number; active: boolean; version: number }
export type ClothingProduct = Omit<FoodProduct, 'sku'> & {
  sku: string
  slot: 'head' | 'neck' | 'back' | 'effect'
  exclusive_pet: string | null
  unlocked: boolean
}
export type ShopRules = Record<keyof RosieAmounts | 'holiday' | 'clothes' | 'exchange' | 'shopping' | 'apple', boolean> & {
  weekLimit: number | null
  threshold: number | null
  goal: number | null
}
export type ShopCommand =
  | { kind: 'exchange'; amounts: RosieAmounts; expected: RosieAmounts; rateVersion: number }
  | { kind: 'claim'; sku: 'apple' }
  | { kind: 'buy'; sku: string; quantity: number; price: number; version: number }
  | { kind: 'eat'; sku: FoodCode; pet?: string }
  | { kind: 'refund'; orderId: string; reason: string }
  | { kind: 'grant'; sku: FoodCode; quantity: number; reason: string }
  | { kind: 'settings'; rules: ShopRules; reason: string }

export type ShopReceipt = {
  id: string
  revision: number
  kind: ShopCommand['kind']
  at: string
  before: number
  after: number
  delta: number
  sku: string | null
  title: string | null
  quantity: number
  stock: number | null
  pets: string[]
  amounts: RosieAmounts | null
  original: RosieAmounts | null
  orderId: string | null
  reason: string | null
  refundable?: boolean
  rules: ShopRules | null
}
export type RosieWallet = {
  day: string
  balance: number
  earned: number
  spent: number
  weekly: number
  revision: number
  rateVersion: number
  claimed: boolean
  admin: boolean
  products: FoodProduct[]
  clothes: ClothingProduct[]
  owned: string[]
  stock: Partial<Record<FoodCode, number>>
  rules: ShopRules
  history: ShopReceipt[]
  lookup: ShopReceipt | null
}
