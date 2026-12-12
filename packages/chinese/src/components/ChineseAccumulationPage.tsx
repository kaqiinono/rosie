'use client'

import { useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { getBookPoems, getBookAccumulation } from '../utils/chinese-book-content'
import {
  ACCUMULATION_KIND_LABEL,
  accumulationLessonKey,
  availableAccumulationItems,
  buildAccumulationQuizItems,
} from '../utils/chinese-accumulation-helpers'
import AccumulationQuizRunner from './accumulation/AccumulationQuizRunner'
import PoemList from './poems/PoemList'
import PoemRecite from './poems/PoemRecite'
import { getGardenLessonGroups } from '../utils/chinese-garden-helpers'
import { chineseRoute } from '../utils/chinese-routes'
import { useChineseContext } from '../context/ChineseContext'
import { ChinesePageHeader, ChinesePageShell } from './ChinesePageLayout'
import { Button } from '@rosie/ui/themes'
import { StickerCard } from '@rosie/ui'

export default function ChineseAccumulationPage() {
  const searchParams = useSearchParams()
  const { bookSlug } = useChineseContext()
  const unitParam = searchParams.get('unit')
  const unitFilter = unitParam ? Number(unitParam) : undefined
  const target = searchParams.get('target') ?? searchParams.get('lesson')
  return <AccumulationPractice key={`${bookSlug}-${unitParam}-${target}`} unitFilter={unitFilter} target={target} />
}

function AccumulationPractice({ unitFilter, target }: { unitFilter?: number; target: string | null }) {
  const { addWrong, markWrongResolved, lessonGroups, bookSlug, reviewHolds, isCharDataLoading, charDataError } = useChineseContext()
  const accumulation = useMemo(() => getBookAccumulation(bookSlug), [bookSlug])
  const visibleBlocks = useMemo(
    () => accumulation.map((block) => ({ ...block, items: availableAccumulationItems(block, reviewHolds) }))
      .filter((block) => block.items.length > 0),
    [accumulation, reviewHolds],
  )
  const gardenPoems = useMemo(
    () => getBookPoems(bookSlug, reviewHolds).filter((p) => p.source === 'garden'),
    [bookSlug, reviewHolds],
  )
  const gardenGroups = useMemo(() => getGardenLessonGroups(lessonGroups), [lessonGroups])

  const [activeUnit, setActiveUnit] = useState<number | 'all'>(unitFilter ?? 'all')
  const [activeLesson, setActiveLesson] = useState(target)
  const [quizzing, setQuizzing] = useState(unitFilter !== undefined)
  const poem = gardenPoems.find((entry) => entry.unit === activeUnit && entry.id === activeLesson)

  const items = useMemo(
    () => buildAccumulationQuizItems(accumulation, activeUnit === 'all' ? undefined : activeUnit, reviewHolds)
      .filter((item) => !activeLesson || activeLesson === accumulationLessonKey(item)),
    [activeUnit, activeLesson, accumulation, reviewHolds],
  )

  const handleComplete = (results: { id: string; correct: boolean }[]) => {
    for (const r of results) {
      if (r.correct) void markWrongResolved(r.id, 'accumulation')
      else void addWrong(r.id, 'accumulation', 'accumulation')
    }
    setQuizzing(false)
  }

  if (isCharDataLoading || charDataError) {
    return <p className="p-4 text-center">{charDataError ? '暂时无法读取审核状态，请稍后重试。' : '正在读取积累内容…'}</p>
  }

  if (quizzing && (poem || items.length > 0 || activeLesson)) {
    return (
      <div className="mx-auto max-w-lg px-4 py-6">
        <Button
          type="button"
          onClick={() => setQuizzing(false)}
          variant="ghost"
          color="teal"
          size="1"
          className="mb-4"
        >
          ← 返回列表
        </Button>
        {poem ? <PoemRecite poem={poem} /> : items.length > 0 ? (
          <AccumulationQuizRunner key={items.map((item) => item.id).join('/')} items={items} onComplete={handleComplete} />
        ) : <p>这组内容暂时无法练习。</p>}
      </div>
    )
  }

  return (
    <ChinesePageShell width="wide">
      <ChinesePageHeader title="日积月累" description="课后积累 · 语文园地 · 词语 · 谚语 · 名言" />

      <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-3 sm:gap-4">
        {visibleBlocks.map((block) => (
          <StickerCard key={`${accumulationLessonKey(block)}-${block.kind}`} tone="mint" radius="md" elevation="sm">
            <div className="flex h-full flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-teal-700">
                  第 {block.unit} 单元 · {block.lessonTitle ? `《${block.lessonTitle}》课后积累` : '语文园地'} · {ACCUMULATION_KIND_LABEL[block.kind]}
                </p>
                <ul className="mt-2 space-y-1">
                  {block.items.slice(0, 3).map((item) => (
                    <li key={item.text} className="text-sm text-text-primary">
                      {item.text}
                      {item.answer ? ` — ${item.answer}` : ''}
                    </li>
                  ))}
                  {block.items.length > 3 && (
                    <li className="text-xs text-text-muted">…共 {block.items.length} 条</li>
                  )}
                </ul>
              </div>
              <Button
                type="button"
                onClick={() => {
                  setActiveUnit(block.unit)
                  setActiveLesson(accumulationLessonKey(block))
                  setQuizzing(true)
                }}
                variant="solid"
                color="teal"
                size="3"
                className="shrink-0"
              >
                练习
              </Button>
            </div>
          </StickerCard>
        ))}
      </section>

      {gardenGroups.length > 0 && (
        <section className="mt-8">
          <h2 className="text-text-secondary mb-3 text-sm font-bold tracking-wide">
            识字加油站
          </h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3 sm:gap-4">
            {gardenGroups.map((g) => (
              <StickerCard
                asChild
                interactive
                key={g.lessonKey}
                tone="mint"
                radius="md"
                elevation="sm"
                className="min-h-12 text-sm font-bold text-emerald-900 no-underline"
              >
                <Link href={`${chineseRoute(bookSlug, 'garden')}?lesson=${g.lessonKey}`}>
                  <span className="flex items-center justify-between gap-3">
                    <span>
                      第{g.unit}单元 · {g.lessonTitle}
                    </span>
                    <span className="text-xs text-emerald-600">{g.recognize.length} 字 →</span>
                  </span>
                </Link>
              </StickerCard>
            ))}
          </div>
        </section>
      )}

      <section className="mt-8">
        <h2 className="text-text-secondary mb-3 text-sm font-bold tracking-wide">园地古诗</h2>
        <PoemList poems={gardenPoems} basePath={chineseRoute(bookSlug, 'poems')} />
      </section>

      <Button
        type="button"
        onClick={() => {
          setActiveUnit('all')
          setActiveLesson(null)
          setQuizzing(true)
        }}
        variant="outline"
        color="teal"
        size="3"
        className="mt-6 w-full"
      >
        全部练习（{buildAccumulationQuizItems(accumulation, undefined, reviewHolds).length} 题）
      </Button>
    </ChinesePageShell>
  )
}
