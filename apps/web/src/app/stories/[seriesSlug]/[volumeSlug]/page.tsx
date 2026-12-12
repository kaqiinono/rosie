import { notFound, redirect } from 'next/navigation'
import { standaloneChineseStoryVolume, storyVolumeContents, StoryVolumeView } from '@rosie/english'
import { getStoryBook } from '@/lib/story-library'

export default async function StoryVolumePage({
  params,
}: {
  params: Promise<{ seriesSlug: string; volumeSlug: string }>
}) {
  const { seriesSlug, volumeSlug } = await params
  const book = await getStoryBook(seriesSlug, volumeSlug)
  if (!book) notFound()
  const { series, volume, hasPinyin } = book
  if (standaloneChineseStoryVolume(series)) redirect(`/stories/${series.slug}`)
  return <StoryVolumeView
    series={{ slug: series.slug, title: series.title, language: series.language, author: series.author, seasonNumber: series.seasonNumber }}
    volume={{ ...storyVolumeContents(volume), hasPinyin }}
  />
}
