import Link from 'next/link'
import { BookOpen, List } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { StoryChapter, StorySeries, StoryVolume } from '../../utils/story-types'
import { standaloneChineseStoryVolume } from '../../utils/story-types'
import StoryReader from './StoryReader'

export default function StoryChapterView({
  series,
  volume,
  chapter,
  version,
}: {
  series: StorySeries
  volume: StoryVolume
  chapter: StoryChapter
  version: string
}) {
  const index = volume.chapters.findIndex((entry) => entry.key === chapter.key)
  const previous = volume.chapters[index - 1]
  const next = volume.chapters[index + 1]
  const base = `/stories/${series.slug}/${volume.slug}`
  const standalone = Boolean(standaloneChineseStoryVolume(series))
  const contents = standalone ? `/stories/${series.slug}` : base
  const guide = volume.kind === 'guide'
  const contentsLabel = guide ? '分节目录' : '章节目录'
  const fullReadingLabel = standalone ? '阅读整本' : guide ? '阅读整册' : '阅读整辑'
  return (
    <main className="font-nunito relative z-[1] flex h-dvh w-full flex-col px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-5">
      <StoryReader
        language={series.language}
        seriesSlug={series.slug} volume={{ slug: volume.slug, title: volume.title, kind: volume.kind, originalAudioFiles: volume.originalAudioFiles }}
        directory={[chapter]} version={version} viewMode="chapter"
        chapterShortcuts={{
          previous: previous && (
            <Button asChild variant="soft" color="amber" size="2" className="min-h-11 whitespace-nowrap">
              <Link href={`${base}/${previous.key}`} title={previous.title}
                aria-label={`${guide ? '上一节' : '上一章'} ${previous.title}`}>
                <span aria-hidden="true">←</span> {guide ? '上一节' : '上一章'}
              </Link>
            </Button>
          ),
          next: next && (
            <Button asChild variant="soft" color="amber" size="2" className="min-h-11 whitespace-nowrap">
              <Link prefetch={true} href={`${base}/${next.key}`} title={next.title}
                aria-label={`${guide ? '下一节' : '下一章'} ${next.title}`}>
                {guide ? '下一节' : '下一章'} <span aria-hidden="true">→</span>
              </Link>
            </Button>
          ),
        }}
        navigation={(
          <nav aria-label="章节导航" className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <Link href={contents} className="story-toolbar-button inline-flex items-center justify-center rounded-full text-amber-700"
              aria-label={contentsLabel} title={contentsLabel}>
              <span className="story-toolbar-icon"><List aria-hidden size={18} /></span>
              <span className="story-toolbar-label">← {contentsLabel}</span>
            </Link>
            <Button asChild variant="soft" color="amber" size="2" data-soft-outline="none" className="story-toolbar-button">
              <Link href={`${base}/full`} aria-label={fullReadingLabel} title={fullReadingLabel}>
                <span className="story-toolbar-icon"><BookOpen aria-hidden size={18} /></span>
                <span className="story-toolbar-label">{fullReadingLabel}</span>
              </Link>
            </Button>
          </nav>
        )}
        footer={(
          <nav className="flex justify-between gap-3 p-1">
            {previous ? (
              <Button key="previous" asChild variant="soft" color="gray" size="2" data-soft-outline="none">
                <Link href={`${base}/${previous.key}`}>
                  ← {previous.title}
                </Link>
              </Button>
            ) : (
              <span key="previous" />
            )}
            {next ? (
              <Button key="next" asChild variant="solid" color="amber" size="2">
                <Link prefetch={true} href={`${base}/${next.key}`}>
                  {next.title} →
                </Link>
              </Button>
            ) : (
              <Button key="next" asChild variant="solid" color="green" size="2">
                <Link href={contents}>
                  {standalone || guide ? '完成阅读' : '完成本辑'}
                </Link>
              </Button>
            )}
          </nav>
        )}
      />
    </main>
  )
}
