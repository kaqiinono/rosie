'use client'

import Link from 'next/link'
import clsx from 'clsx'
import { useAuth } from '@rosie/core'
import { PageAccountRow, StickerCard } from '@rosie/ui'
import { useStoryReadingProgress } from '../../hooks/useStoryReadingProgress'
import { useStoryRecordings } from '../../hooks/useStoryRecordings'
import type { StorySeries, StoryVolumeContents } from '../../utils/story-types'
import { hasSeparateStoryChapterNumber, storyContentKey } from '../../utils/story-types'
import { Button } from '@rosie/ui/themes'
import StoryVolumeAudio from './StoryVolumeAudio'
import StoryPinyinSwitch, { useStoryPinyinPreference } from './StoryPinyinSwitch'

type StoryVolumeViewProps = {
  series: Pick<StorySeries, 'slug' | 'title' | 'language' | 'author' | 'seasonNumber'>
  volume: StoryVolumeContents
  standaloneChinese?: boolean
}

export default function StoryVolumeView(props: StoryVolumeViewProps) {
  const { series, volume, standaloneChinese } = props
  if (!volume.poemTitles) return <ReadableStoryVolumeView {...props} />

  return (
    <main className="font-nunito relative z-[1] mx-auto max-w-5xl px-4 py-8 pb-24">
      <PageAccountRow>
        <Link href={standaloneChinese ? '/stories' : `/stories/${series.slug}`} className="text-sm font-bold text-amber-700">
          {standaloneChinese ? '← 返回故事屋' : `← 返回 ${series.title}`}
        </Link>
      </PageAccountRow>
      <StickerCard as="section" aria-labelledby="poem-contents-title" className="mt-4" size="lg" elevation="sm">
        <h1 id="poem-contents-title" className="font-fredoka text-3xl font-black text-text-primary">{volume.title}</h1>
        <p className="mt-2 text-sm text-text-secondary">{volume.description}</p>
        <ol aria-label="诗歌篇目" className="mt-5 list-decimal pl-7 text-base leading-8 text-text-primary sm:columns-2 sm:gap-10">
          {volume.poemTitles.map((title, index) => (
            <li key={`${volume.slug}-${index + 1}`} className="break-inside-avoid py-1 pl-1 marker:font-bold marker:text-amber-700">
              {title}
            </li>
          ))}
        </ol>
      </StickerCard>
    </main>
  )
}

function ReadableStoryVolumeView({ series, volume, standaloneChinese = false }: StoryVolumeViewProps) {
  const { user } = useAuth()
  const [showPinyin, setShowPinyin] = useStoryPinyinPreference()
  const guide = volume.kind === 'guide'
  const { progress, clearProgress } = useStoryReadingProgress(user, volume.slug)
  const { recordingsFor } = useStoryRecordings(user)
  const recordedClips = volume.chapters.reduce(
    (total, chapter) => total + recordingsFor(storyContentKey(volume, chapter), 'chapter').length,
    0,
  )
  const resumeChapter = progress
    ? volume.chapters.find((chapter) => chapter.key === progress.chapterKey)
    : undefined

  return (
    <main className="font-nunito relative z-[1] mx-auto max-w-5xl px-4 py-8 pb-24">
      <PageAccountRow>
        <Link href={standaloneChinese ? '/stories' : `/stories/${series.slug}`} className="text-sm font-bold text-amber-700">
          {standaloneChinese ? '← 返回故事屋' : `← 返回 ${series.title}`}
        </Link>
      </PageAccountRow>
      <header className="mt-4 rounded-3xl bg-orange-50 p-6 ring-1 ring-amber-200">
        {!standaloneChinese && (
          <p className="text-xs font-extrabold tracking-wider text-amber-600 uppercase">
            {series.seasonNumber ? `第 ${series.seasonNumber} 季 · 第 ${volume.number} 册` : guide ? '特别版指南' : `第 ${volume.number} 辑`}
          </p>
        )}
        <h1 className="font-fredoka mt-1 text-3xl font-black text-slate-900">{volume.title}</h1>
        {standaloneChinese && <p className="mt-2 text-sm font-bold text-text-secondary">{series.author}</p>}
        <p className="mt-3 text-slate-600">{volume.description}</p>
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {series.language === 'zh' && volume.hasPinyin && (
            <StoryPinyinSwitch checked={showPinyin} onCheckedChange={setShowPinyin} label="阅读时显示拼音" />
          )}
          <Link
            href={`/stories/${series.slug}/${volume.slug}/full`}
            className="rounded-full bg-amber-600 px-4 py-2 text-sm font-bold text-white no-underline"
          >
            {standaloneChinese ? '阅读整本' : guide ? '阅读整册' : '阅读整辑'}
          </Link>
          {series.language === 'en' && (
            <StoryVolumeAudio key={user?.id} series={series.slug} volume={volume}
              progress={resumeChapter ? progress : null} />
          )}
          {resumeChapter && (
            <Link
              href={`/stories/${series.slug}/${volume.slug}/${resumeChapter.key}`}
              className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white no-underline"
            >
              继续阅读 · {hasSeparateStoryChapterNumber(resumeChapter)
                ? `第 ${resumeChapter.number} ${guide ? '节' : '章'}`
                : resumeChapter.title}
            </Link>
          )}
          {progress && (
            <Button
              type="button"
              onClick={() => void clearProgress()}
              variant="outline"
              color="gray"
              size="2"
            >
              清除标记
            </Button>
          )}
        </div>
        <p className="mt-4 text-xs font-bold text-slate-500">已保存 {recordedClips} 个朗读片段</p>
      </header>
      <ol aria-label={guide ? '分节目录' : '章节目录'} className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {volume.chapters.map((chapter) => {
          const recordingCount = recordingsFor(storyContentKey(volume, chapter), 'chapter').length
          const isReading = chapter.key === resumeChapter?.key
          return (
            <StickerCard as="li" key={chapter.key} size="none" radius="md" elevation="sm"
              tone={isReading ? 'mint' : 'white'} className="h-full">
              <Link
                href={`/stories/${series.slug}/${volume.slug}/${chapter.key}`}
                aria-current={isReading ? 'true' : undefined}
                className="group flex h-full items-start gap-3 rounded-2xl p-4 no-underline"
              >
                {hasSeparateStoryChapterNumber(chapter) && (
                  <span
                    className={clsx(
                      'font-fredoka flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-black',
                      isReading ? 'bg-emerald-500 text-white' : 'bg-amber-100 text-amber-800',
                    )}
                  >
                    {chapter.number}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <span className="flex min-h-10 items-center font-bold text-slate-900 group-hover:underline">
                    {chapter.title}
                  </span>
                  {chapter.summary && (
                    <p className="mt-1 text-sm leading-relaxed text-text-secondary">{chapter.summary}</p>
                  )}
                  {(isReading || recordingCount > 0) && (
                    <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {isReading && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-extrabold text-emerald-700">
                          📖 正在阅读
                        </span>
                      )}
                      {recordingCount > 0 && (
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">
                          🎙 {recordingCount} 段录音
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </Link>
            </StickerCard>
          )
        })}
      </ol>
    </main>
  )
}
