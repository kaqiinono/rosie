import { notFound } from 'next/navigation'
import { StoryChapterView } from '@rosie/english'
import { getStoryBook, getStoryChapter } from '@/lib/story-library'

export default async function StoryChapterPage({
  params,
}: {
  params: Promise<{ seriesSlug: string; volumeSlug: string; chapterKey: string }>
}) {
  const { seriesSlug, volumeSlug, chapterKey } = await params
  const book = await getStoryBook(seriesSlug, volumeSlug)
  if (!book) notFound()
  const { series, volume, version } = book
  const chapter = await getStoryChapter(seriesSlug, volumeSlug, chapterKey, version)
  if (!chapter) notFound()
  return <StoryChapterView series={series} volume={volume} chapter={chapter} version={version} />
}
