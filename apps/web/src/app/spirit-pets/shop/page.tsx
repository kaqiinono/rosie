import { asPet } from '@rosie/spirit-pets/catalog'
import { SpiritShop } from '@/components/spirit-pets/SpiritShop'

export default async function FoodShopPage({ searchParams }: { searchParams: Promise<{ pet?: string }> }) {
  const { pet } = await searchParams
  return <SpiritShop initial={pet ? asPet(pet) : undefined} />
}
