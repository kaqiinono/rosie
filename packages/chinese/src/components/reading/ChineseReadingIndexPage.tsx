'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { getWordMasteryLevel } from '@rosie/core'
import { useChineseContext } from '../../context/ChineseContext'
import { getChineseBook } from '../../utils/chinese-books'
import { localLessonKey } from '../../utils/chinese-helpers'
import { getLessonPassage } from '../../utils/chinese-lesson-passage-helpers'
import { getLessonDisplayInfo, sortLessonsPedagogically } from '../../utils/chinese-lesson-display'
import { chineseRoute } from '../../utils/chinese-routes'
import { ChineseHomeSectionTitle, ChinesePageShell, ChineseSectionHero } from '../ChinesePageLayout'
import { ArrowIcon, LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'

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

  const book = getChineseBook(bookSlug)
  const sections = useMemo(() => {
    const withPassage = lessons.filter((l) => {
      const passage = getLessonPassage(l.lessonKey, bookSlug)
      return passage !== undefined && passage.paragraphs.length > 0
    })
    const ordered = sortLessonsPedagogically(withPassage)
    const cards = ordered.map((lesson) => {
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
        number: display.unitLessonNo,
        recognizeCount: recognize.length,
        writeCount: write.length,
        total,
        mastered,
      }
    })
    const byUnit = new Map<number, typeof cards>()
    for (const card of cards) {
      const group = byUnit.get(card.unit)
      if (group) group.push(card)
      else byUnit.set(card.unit, [card])
    }
    return [...byUnit.entries()]
  }, [lessons, lessonGroups, bookSlug, getMastery, charKeyForBook])

  if (isCharDataLoading && !isCharDataReady) {
    return <p className="p-6 text-center text-sm text-text-secondary">加载中…</p>
  }

  return (
    <ChinesePageShell width="wide" className="space-y-5 sm:space-y-6">
      <ChineseSectionHero
        section="reading"
        bookLabel={book?.label}
        title="课文阅读"
        description="留意标色的生字，读完做回想测试。"
        action={
          <Button asChild variant="surface" color="orange" size="3" className="min-h-11">
            <Link href={chineseRoute(bookSlug, 'recordings')}><LearningIcon name="record" /> 我的朗读</Link>
          </Button>
        }
      />

      {sections.length === 0 ? (
        <StickerCard size="lg" className="flex flex-col items-center gap-2 text-center">
          <LearningIcon name="focus" size={40} />
          <p className="font-bold text-text-primary">还没有课文</p>
          <p className="text-sm text-text-secondary">课文正文录入后会在这里出现。</p>
        </StickerCard>
      ) : sections.map(([unit, cards]) => (
        <section key={unit} aria-labelledby={`reading-unit-${unit}`}>
          <ChineseHomeSectionTitle id={`reading-unit-${unit}`}>
            {book?.units.find(entry => entry.unit === unit)?.title.split(/[·・]/)[0] ?? `第 ${unit} 单元`}
            <Badge color="orange" radius="full">{cards.length} 篇</Badge>
          </ChineseHomeSectionTitle>
          <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3 sm:gap-4">
            {cards.map(card => (
              <li key={card.lessonKey}>
                <StickerCard asChild interactive elevation="sm">
                  <Link
                    href={chineseRoute(bookSlug, 'reading', localLessonKey(card.lessonKey))}
                    className="flex h-full flex-col gap-3 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
                  >
                    <h3 className="flex items-center gap-2 text-lg leading-snug font-black text-text-primary">
                      {card.number != null && <Badge color="orange" size="2" radius="full" className="shrink-0">课 {card.number}</Badge>}
                      {card.title}
                      <ArrowIcon size={18} className="ml-auto shrink-0 text-orange-700" />
                    </h3>
                    <div className="mt-auto flex flex-wrap items-center gap-2">
                      <Badge color="sky" radius="full" highContrast>会认 {card.recognizeCount}</Badge>
                      <Badge color="ruby" radius="full" highContrast>会写 {card.writeCount}</Badge>
                      {card.total > 0 && <span className="ml-auto text-sm font-bold tabular-nums text-emerald-800">
                        已掌握 {card.mastered}/{card.total}
                      </span>}
                    </div>
                    {card.total > 0 && <Progress color="green" size="2" radius="full" variant="soft"
                      aria-label={`${card.title}生字掌握进度`} value={card.mastered} max={card.total} />}
                  </Link>
                </StickerCard>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </ChinesePageShell>
  )
}
