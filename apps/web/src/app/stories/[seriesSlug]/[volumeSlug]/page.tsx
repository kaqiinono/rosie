import { notFound, redirect } from 'next/navigation'
import { findStorySeries, findStoryVolume, standaloneChineseStoryVolume, storyVolumeContents, StoryVolumeView } from '@rosie/english'
import { storySeries } from '@rosie/english/utils/story-data'

export default async function StoryVolumePage({
  params,
}: {
  params: Promise<{ seriesSlug: string; volumeSlug: string }>
}) {
  const { seriesSlug, volumeSlug } = await params
  const series = findStorySeries(storySeries, seriesSlug)
  if (!series) notFound()
  const volume = findStoryVolume(series, volumeSlug)
  if (!volume) notFound()
  if (standaloneChineseStoryVolume(series)) redirect(`/stories/${series.slug}`)
  return <StoryVolumeView
    series={{ slug: series.slug, title: series.title, language: series.language, author: series.author, seasonNumber: series.seasonNumber }}
    volume={storyVolumeContents(volume)}
  />
}
