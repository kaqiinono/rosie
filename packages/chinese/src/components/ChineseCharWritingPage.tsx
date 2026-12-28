'use client'

import { PracticeCompanion } from '@rosie/ui'
import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { todayStr } from '@rosie/core'
import {
  CharWriter,
  buildDayQuizItems,
  buildTodayQuizItems,
  getLessonGroup,
  useChineseContext,
} from '@rosie/chinese'
import { Button } from '@rosie/ui/themes'
import { FavoriteButton } from '../favorites/FavoriteButton'
import { writingFavorite } from '../favorites/questions'
import type { WritingSummary } from './chars/CharWriter'

export default function ChineseCharWritingPage() {
  const searchParams = useSearchParams()
  const lessonParam = searchParams.get('lesson')
  const {
    weeklyPlan,
    lessonGroups,
    charByKey,
    getCharProfile,
    masteryMap,
    recordBatch,
    isCharDataReady,
    charKeyForBook,
    bookSlug,
  } = useChineseContext()
  const today = todayStr()
  const todayPlan = weeklyPlan?.days.find((d) => d.date === today)

  const items = useMemo(() => {
    if (!isCharDataReady) return []
    const all =
      lessonParam && getLessonGroup(lessonGroups, lessonParam, bookSlug)
        ? (() => {
            const group = getLessonGroup(lessonGroups, lessonParam, bookSlug)!
            const writeKeys = group.write.map((ch) => charKeyForBook(ch))
            return buildDayQuizItems(
              lessonGroups,
              charByKey,
              lessonParam,
              [],
              writeKeys,
              [],
              [],
              bookSlug,
            )
          })()
        : todayPlan
          ? buildTodayQuizItems(lessonGroups, charByKey, masteryMap, todayPlan, today)
          : []
    return all.filter((i) => i.track === 'write')
  }, [
    lessonParam,
    todayPlan,
    lessonGroups,
    charByKey,
    masteryMap,
    isCharDataReady,
    today,
    charKeyForBook,
    bookSlug,
  ])

  const [idx, setIdx] = useState(0)
  const [retry, setRetry] = useState(0)
  const [lastResult, setLastResult] = useState<WritingSummary | null>(null)

  const current = items[idx]
  const profile = current ? getCharProfile(current.charKey) : undefined

  const handleQuizComplete = useCallback(
    (summary: WritingSummary) => {
      if (!current) return
      setLastResult(summary)
      if (summary.assisted) return
      recordBatch([
        {
          charKey: current.charKey,
          track: 'write',
          correct: summary.totalMistakes <= 2,
          answeredAt: summary.answeredAt,
        },
      ])
    },
    [current, recordBatch],
  )

  if (!isCharDataReady) {
    return (
      <p className="p-6 text-center text-sm text-text-secondary">
        字库未就绪，请先在 Supabase 灌入一年级下册字表。
      </p>
    )
  }

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-md p-6 text-center text-sm text-text-secondary">
        <p>今天没有会写字练习。</p>
        <Link href="/chinese/chars" className="mt-4 inline-block text-orange-700 no-underline">
          去生字库选课文 →
        </Link>
      </div>
    )
  }

  if (!current) {
    return <p className="p-6 text-center text-sm text-rose-600">无法加载当前生字。</p>
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-6">
      <header className="text-center">
        <h1 className="text-lg font-extrabold text-text-primary">笔顺书写</h1>
        <p className="mt-1 text-xs text-text-secondary">
          {idx + 1} / {items.length} · {current.lessonTitle}
          {current.isReview && <span className="ml-1 text-violet-600">复习</span>}
        </p>
        <p className="mt-1 text-sm font-semibold text-rose-800">
          {current.char}
          <span className="ml-2 font-normal text-text-secondary">{current.pinyin}</span>
        </p>
        <FavoriteButton question={writingFavorite(bookSlug, current.char)} />
        {profile?.radicalName && (
          <p className="mt-0.5 text-xs text-indigo-700">部首：{profile.radicalName}</p>
        )}
        {profile?.structure && (
          <p className="mt-0.5 text-xs text-text-secondary">结构：{profile.structure}</p>
        )}
      </header>

      <PracticeCompanion subject="chinese" track="characters" compact silent />
      <div className="mx-auto mt-4 w-full max-w-[340px]">
        <CharWriter key={`${idx}-${current.charKey}-${retry}`} char={current.char}
          mode={current.isReview || retry > 0 ? 'quiz' : 'animate'} showOutline={!current.isReview && !retry}
          edgeToEdge showModes onQuizComplete={handleQuizComplete} />
      </div>

      {lastResult && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <p className="text-sm text-emerald-700">
            {lastResult.assisted ? '练写完成！这次不计入独立掌握。'
              : lastResult.totalMistakes ? `完成！有 ${lastResult.totalMistakes} 次重试` : '完成！每一笔都一次写对了'}
          </p>
          <Button type="button" variant="soft" color="orange" onClick={() => {
            setLastResult(null)
            setRetry(value => value + 1)
          }}>独立再写一次</Button>
        </div>
      )}

      <div className="mt-6 flex justify-center gap-3">
        <Button
          type="button"
          disabled={idx === 0}
          onClick={() => {
            setIdx((i) => i - 1)
            setLastResult(null)
            setRetry(0)
          }}
          variant="outline"
          color="gray"
          size="2"
        >
          上一字
        </Button>
        <Button
          type="button"
          disabled={idx >= items.length - 1}
          onClick={() => {
            setIdx((i) => i + 1)
            setLastResult(null)
            setRetry(0)
          }}
          variant="solid"
          color="amber"
          size="2"
        >
          下一字
        </Button>
      </div>
    </div>
  )
}
