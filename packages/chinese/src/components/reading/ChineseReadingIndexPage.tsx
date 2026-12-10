'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { getWordMasteryLevel } from '@rosie/core'
import { useChineseContext } from '../../context/ChineseContext'
import { localLessonKey } from '../../utils/chinese-helpers'
import { getLessonPassage } from '../../utils/chinese-lesson-passage-helpers'
import { getLessonDisplayInfo, sortLessonsPedagogically } from '../../utils/chinese-lesson-display'
import { chineseRoute } from '../../utils/chinese-routes'
import { ChinesePageHeader, ChinesePageShell } from '../ChinesePageLayout'
import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'

export default function ChineseReadingIndexPage() {
  const {
    lessons,
    lessonGroups,
    getMastery,
    isCharDataLoading,
    isCharDataReady,
    bookSlug,
    charKeyForBook,
  } = useChineseContext()

  const cards = useMemo(() => {
    const withPassage = lessons.filter((l) => {
      const passage = getLessonPassage(l.lessonKey, bookSlug)
      return passage !== undefined && passage.paragraphs.length > 0
    })
    const ordered = sortLessonsPedagogically(withPassage)
    return ordered.map((lesson) => {
      const unitLessons = lessons.filter((l) => l.unit === lesson.unit)
      const display = getLessonDisplayInfo(lesson, unitLessons)
      const group = lessonGroups.find((g) => g.lessonKey === lesson.lessonKey)
      const recognize = group?.recognize ?? []
      const write = group?.write ?? []
      const total = recognize.length + write.length
      let mastered = 0
      for (const ch of recognize) {
        if (getWordMasteryLevel(getMastery(charKeyForBook(ch), 'recognize').correct) >= 3)
          mastered += 1
      }
      for (const ch of write) {
        if (getWordMasteryLevel(getMastery(charKeyForBook(ch), 'write').correct) >= 3) mastered += 1
      }
      return {
        lessonKey: lesson.lessonKey,
        unit: lesson.unit,
        title: lesson.lessonTitle,
        label: display.label,
        recognizeCount: recognize.length,
        writeCount: write.length,
        total,
        mastered,
      }
    })
  }, [lessons, lessonGroups, bookSlug, getMastery, charKeyForBook])

  if (isCharDataLoading && !isCharDataReady) {
    return <p className="p-6 text-center text-sm text-text-secondary">加载中…</p>
  }

  return (
    <ChinesePageShell width="wide">
      <ChinesePageHeader
        title="课文阅读"
        description="读课文 · 会认字会写字高亮 · 读完做回想测试"
        action={
          <Button asChild variant="soft" color="orange" size="3">
            <Link href={chineseRoute(bookSlug, 'recordings')}>我的朗读</Link>
          </Button>
        }
      />

      {cards.length === 0 ? (
        <StickerCard size="lg" radius="md" className="text-center">
          <div className="mb-2 text-4xl">📭</div>
          <div className="font-bold text-text-primary">还没有课文</div>
          <div className="mt-1 text-[12px] text-text-secondary">课文正文录入后会在这里出现。</div>
        </StickerCard>
      ) : (
        <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,19rem),1fr))] gap-3 sm:gap-4">
          {cards.map((c) => {
            const pct = c.total > 0 ? Math.round((c.mastered / c.total) * 100) : 0
            return (
              <li key={c.lessonKey}>
                <StickerCard asChild interactive radius="md" elevation="sm">
                  <Link
                    href={chineseRoute(bookSlug, 'reading', localLessonKey(c.lessonKey))}
                    className="block h-full min-h-40 no-underline focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2"
                  >
                    <div className="mb-1.5 flex items-center gap-1.5">
                      <Badge variant="soft" radius="full" color="orange" className="gap-1 text-[11px] font-bold">
                        第{c.unit}单元
                      </Badge>
                    </div>
                  <h2 className="text-lg font-extrabold text-text-primary">{c.label}</h2>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                    <span className="flex items-center gap-1 font-bold text-sky-700">
                      <span className="inline-block h-2.5 w-2.5 rounded border border-sky-300 bg-sky-100" />
                      会认 {c.recognizeCount}
                    </span>
                    <span className="flex items-center gap-1 font-bold text-rose-700">
                      <span className="inline-block h-2.5 w-2.5 rounded border border-rose-400 bg-rose-100" />
                      会写 {c.writeCount}
                    </span>
                    {c.total > 0 && (
                      <span className="ml-auto text-text-muted">
                        已掌握 <span className="font-bold text-emerald-600">{c.mastered}</span>/
                        {c.total}
                      </span>
                    )}
                  </div>
                  {c.total > 0 && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-kid-paper">
                      <div
                        className="h-full rounded-full bg-emerald-400 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  )}
                  </Link>
                </StickerCard>
              </li>
            )
          })}
        </ul>
      )}
    </ChinesePageShell>
  )
}
