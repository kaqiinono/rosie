import { notFound } from 'next/navigation'
import { findStorySeries, findStoryVolume, StoryFullVolumeView } from '@rosie/english'
import { storySeries } from '@rosie/english/utils/story-data'

export default async function StoryFullPage({
  params,
}: {
  params: Promise<{ seriesSlug: string; volumeSlug: string }>
}) {
  const { seriesSlug, volumeSlug } = await params
  const series = findStorySeries(storySeries, seriesSlug)
  if (!series) notFound()
  const volume = findStoryVolume(series, volumeSlug)
  if (!volume || volume.poemTitles) notFound()
  return <StoryFullVolumeView series={series} volume={volume} />
}
