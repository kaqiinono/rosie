import { asPet } from '@rosie/spirit-pets/catalog'
import { Teach } from '@/components/spirit-pets/Teach'

export default async function TeachPage({ searchParams }: { searchParams: Promise<{ pet?: string; subject?: string; target?: string }> }) {
  const { pet,subject,target } = await searchParams
  return <Teach requested={(subject === 'math' || subject === 'chinese') && typeof target === 'string' && target && target.length <= 400
    ? { subject,key:target } : undefined} initial={pet ? asPet(pet) : undefined} />
}
