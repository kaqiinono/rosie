import { notFound } from 'next/navigation'
import { StoryFullVolumeView } from '@rosie/english'
import { getStoryBook } from '@/lib/story-library'

export default async function StoryFullPage({
  params,
}: {
  params: Promise<{ seriesSlug: string; volumeSlug: string }>
}) {
  const { seriesSlug, volumeSlug } = await params
  const book = await getStoryBook(seriesSlug, volumeSlug)
  if (!book || book.volume.poemTitles || !book.volume.chapters.length) notFound()
  return <StoryFullVolumeView series={book.series} volume={book.volume} version={book.version} />
}
