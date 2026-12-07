import { notFound } from 'next/navigation'
import TheaterLibrary from '@/components/theater/TheaterLibrary'
import { validTheaterCollectionSlug } from '@/lib/theater/types'

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  if (!validTheaterCollectionSlug(slug)) notFound()
  return <TheaterLibrary collectionSlug={slug} />
}
