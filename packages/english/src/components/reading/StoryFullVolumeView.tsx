import Link from 'next/link'
import { List } from '@rosie/ui'
import type { StorySeries, StoryVolume } from '../../utils/story-types'
import { standaloneChineseStoryVolume } from '../../utils/story-types'
import StoryReader from './StoryReader'

export default function StoryFullVolumeView({
  series,
  volume,
}: {
  series: StorySeries
  volume: StoryVolume
}) {
  const standalone = Boolean(standaloneChineseStoryVolume(series))
  const contents = standalone ? `/stories/${series.slug}` : `/stories/${series.slug}/${volume.slug}`
  const guide = volume.kind === 'guide'
  const contentsLabel = guide ? '分节目录' : '章节目录'
  const chapters = volume.chapters.map((chapter) => {
    const illustrations = chapter.illustrations
    if (!illustrations?.some(({ chapterOnly }) => chapterOnly)) return chapter
    return { ...chapter, illustrations: illustrations.filter(({ chapterOnly }) => !chapterOnly) }
  })
  return (
    <main className="font-nunito relative z-[1] flex h-dvh w-full flex-col px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-5">
      <StoryReader
        language={series.language}
        seriesSlug={series.slug} volume={{ slug: volume.slug, title: volume.title, kind: volume.kind, originalAudioFiles: volume.originalAudioFiles }}
        chapters={chapters} viewMode="volume"
        navigation={(
          <nav className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold">
            <Link href={contents} className="story-toolbar-button inline-flex items-center justify-center rounded-full text-amber-700"
              aria-label={contentsLabel} title={contentsLabel}>
              <span className="story-toolbar-icon"><List aria-hidden size={18} /></span>
              <span className="story-toolbar-label">← {contentsLabel}</span>
            </Link>
            <span className="story-toolbar-label text-slate-500">
              {standalone ? '整本阅读' : guide ? '整册阅读' : '整辑阅读'} · {volume.chapters.length} {guide ? '节' : '章'}
            </span>
          </nav>
        )}
      />
    </main>
  )
}
