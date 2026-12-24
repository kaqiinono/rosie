import type { Metadata } from 'next'
import { asPet } from '@rosie/spirit-pets/catalog'
import { SpiritHome } from '@/components/spirit-pets/SpiritHome'

export const metadata: Metadata = {
  title: '我的灵宠 · Rosie',
  robots: { index: false, follow: false },
}

export default async function SpiritPetsPage({
  searchParams,
}: {
  searchParams: Promise<{ pet?: string | string[]; album?: string }>
}) {
  const { pet, album } = await searchParams
  return <SpiritHome album={album ? asPet(album) : undefined} initialPet={pet ? asPet(pet) : undefined} />
}
