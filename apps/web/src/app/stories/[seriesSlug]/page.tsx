import { notFound } from 'next/navigation'
import {
  findStorySeries, standaloneChineseStoryVolume, StorySeriesView, StoryShelf,
  storyVolumeContents, StoryVolumeView,
} from '@rosie/english'
import { storyCatalog } from '@rosie/english/utils/story-catalog'
import { getStoryBook, getStoryCatalog } from '@/lib/story-library'

export default async function StorySeriesPage({
  params,
}: {
  params: Promise<{ seriesSlug: string }>
}) {
  const { seriesSlug } = await params
  const storySeries = await getStoryCatalog()
  const { warriorsCollection } = storyCatalog(storySeries)
  if (seriesSlug === warriorsCollection.entry.slug) {
    return <StoryShelf entries={warriorsCollection.seasons} collectionTitle={warriorsCollection.entry.title} />
  }

  const series = findStorySeries(storySeries, seriesSlug)
  if (!series) notFound()
  const standalone = standaloneChineseStoryVolume(series)
  if (standalone) {
    const book = await getStoryBook(series.slug, standalone.slug)
    if (!book) notFound()
    return <StoryVolumeView
      series={{ slug: series.slug, title: series.title, language: series.language, author: series.author }}
      volume={{ ...storyVolumeContents(book.volume), hasPinyin: book.hasPinyin }}
      standaloneChinese
    />
  }
  const collection = warriorsCollection.seasons.some(({ slug }) => slug === seriesSlug)
    ? warriorsCollection.entry
    : undefined
  return <StorySeriesView series={series} collection={collection} />
}
