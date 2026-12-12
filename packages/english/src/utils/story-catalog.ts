import { standaloneChineseStoryVolume, type StorySeries } from './story-types'

export type StoryShelfEntry = Omit<StorySeries, 'volumes'> & {
  count: number
  unit: '本' | '辑' | '季' | '卷'
}

function toStoryShelfEntry({ volumes, ...series }: StorySeries): StoryShelfEntry {
  return {
    ...series,
    count: volumes.filter((volume) => volume.kind !== 'guide').length,
    unit: volumes.some((volume) => volume.poemTitles) ? '卷'
      : series.language === 'zh' || series.seasonNumber ? '本' : '辑',
  }
}

export type StoryBookSearchEntry = Pick<StorySeries, 'language' | 'author'> & {
  href: string
  title: string
  description: string
  seriesSlug: string
  seriesTitle: string
}

export function storyCatalog(storySeries: StorySeries[]) {
  const warriorsSeries = storySeries.filter(series => series.slug.startsWith('warriors-') && series.seasonNumber)
  const standaloneStorySeries = storySeries.filter(series => !warriorsSeries.includes(series))
  const warriorsSeasonEntries = warriorsSeries.map(toStoryShelfEntry)

  const warriorsCollection = {
    entry: {
      slug: 'warriors',
      title: 'Warriors',
      language: 'en',
      author: 'Erin Hunter',
      description: 'Explore the lives of the warrior cats and their Clans.',
      count: warriorsSeasonEntries.length,
      unit: '季',
    } satisfies StoryShelfEntry,
    seasons: warriorsSeasonEntries,
  }

  const storyShelfEntries = [
    ...standaloneStorySeries.map(toStoryShelfEntry),
    ...(warriorsSeasonEntries.length ? [warriorsCollection.entry] : []),
  ]

  const storyBookSearchEntries: StoryBookSearchEntry[] = storySeries
    .filter((series) => !standaloneChineseStoryVolume(series))
    .flatMap((series) => series.volumes.map((volume) => ({
      href: `/stories/${series.slug}/${volume.slug}`,
      title: volume.title,
      description: volume.description,
      author: series.author,
      language: series.language,
      seriesSlug: series.slug,
      seriesTitle: series.title,
    })))
  return { storyShelfEntries, storyBookSearchEntries, warriorsCollection }
}
