import type { Metadata } from 'next'
import { asPet, asStage } from '@rosie/spirit-pets/catalog'
import SpiritPreview from '@/components/spirit-pets/SpiritPreview'

export const metadata: Metadata = {
  title: '灵宠成长图鉴 · Rosie',
  robots: { index: false, follow: false },
}

type Query = Record<string, string | string[] | undefined>

export default async function SpiritPetsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { pet, stage, mode } = await searchParams
  const initialPet = asPet(pet)
  const initialStage = stage ? asStage(stage) : undefined
  return (
    <SpiritPreview
      key={`${initialPet}-${initialStage}-${mode === 'alpha'}`}
      initialPet={initialPet}
      initialStage={initialStage}
      initialTransparent={mode === 'alpha'}
    />
  )
}
