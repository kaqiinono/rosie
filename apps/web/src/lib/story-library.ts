import 'server-only'

import type { StoryChapter, StorySeries, StoryVolume, StoryVolumeContents } from '@rosie/english/utils/story-types'
import catalog from '../../story-library/catalog.json'
import { readStoryContent } from './story-content'

export class StoryVersionChanged extends Error {}

type PackedBook = StoryVolumeContents & { version: string }
type PackedSeries = Omit<StorySeries, 'volumes'> & { volumes: PackedBook[] }

if (catalog.format !== 1) throw Error('story_catalog_format')

// Build the lightweight directory once. Only a matched entry can select a file on disk.
const library = (catalog.series as PackedSeries[]).map(({ volumes, ...details }) => {
  const editions = volumes.map(({ chapters, version, hasPinyin, ...book }) => {
    const volume: StoryVolume = {
      ...book,
      chapters: chapters.map(entry => ({ ...entry, paragraphs: [], glossary: [] })),
    }
    return { volume, version, hasPinyin }
  })
  const series: StorySeries = { ...details, volumes: editions.map(entry => entry.volume) }
  return { series, editions }
})

export async function getStoryCatalog(): Promise<StorySeries[]> {
  return library.map(entry => entry.series)
}

export async function getStoryBook(seriesSlug: string, volumeSlug: string) {
  const entry = library.find(item => item.series.slug === seriesSlug)
  const edition = entry?.editions.find(item => item.volume.slug === volumeSlug)
  return entry && edition ? { series: entry.series, ...edition } : null
}

async function content(series: string, volume: string, version?: string) {
  const book = await getStoryBook(series, volume)
  if (!book) return null
  if (version && version !== book.version) throw new StoryVersionChanged()
  return readStoryContent(book.series.slug, book.volume.slug, book.version)
}

export async function getStoryChapter(series: string, volume: string, key: string, version?: string): Promise<StoryChapter | null> {
  const book = await content(series, volume, version)
  return book?.volume.chapters.find(chapter => chapter.key === key) ?? null
}

export async function getStoryVolume(series: string, volume: string, version?: string): Promise<StoryVolume | null> {
  return (await content(series, volume, version))?.volume ?? null
}

export async function getStoryTiming(series: string, volume: string, filename: string, version?: string): Promise<string | null> {
  const book = await content(series, volume, version)
  return book && Object.hasOwn(book.timings, filename) ? book.timings[filename] : null
}
