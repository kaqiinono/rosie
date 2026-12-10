'use client'

import { useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { getBookPoems, getBookAccumulation } from '../utils/chinese-book-content'
import {
  ACCUMULATION_KIND_LABEL,
  buildAccumulationQuizItems,
} from '../utils/chinese-accumulation-helpers'
import AccumulationQuizRunner from './accumulation/AccumulationQuizRunner'
import PoemList from './poems/PoemList'
import { getGardenLessonGroups } from '../utils/chinese-garden-helpers'
import { chineseRoute } from '../utils/chinese-routes'
import { useChineseContext } from '../context/ChineseContext'
import { ChinesePageHeader, ChinesePageShell } from './ChinesePageLayout'
import { Button } from '@rosie/ui/themes'
import { StickerCard } from '@rosie/ui'

export default function ChineseAccumulationPage() {
  const searchParams = useSearchParams()
  const unitParam = searchParams.get('unit')
  const unitFilter = unitParam ? Number(unitParam) : undefined
  const { addWrong, markWrongResolved, lessonGroups, bookSlug } = useChineseContext()
  const accumulation = useMemo(() => getBookAccumulation(bookSlug), [bookSlug])
  const gardenPoems = useMemo(
    () => getBookPoems(bookSlug).filter((p) => p.source === 'garden'),
    [bookSlug],
  )
  const gardenGroups = useMemo(() => getGardenLessonGroups(lessonGroups), [lessonGroups])

  const [activeUnit, setActiveUnit] = useState<number | 'all'>(unitFilter ?? 'all')
  const [quizzing, setQuizzing] = useState(unitFilter !== undefined)

  const items = useMemo(
    () => buildAccumulationQuizItems(accumulation, activeUnit === 'all' ? undefined : activeUnit),
    [activeUnit, accumulation],
  )

  const handleComplete = (results: { id: string; correct: boolean }[]) => {
    for (const r of results) {
      if (r.correct) void markWrongResolved(r.id, 'accumulation')
      else void addWrong(r.id, 'accumulation', 'accumulation')
    }
    setQuizzing(false)
  }

  if (quizzing && items.length > 0) {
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
        <AccumulationQuizRunner items={items} onComplete={handleComplete} />
      </div>
    )
  }

  return (
    <ChinesePageShell width="wide">
      <ChinesePageHeader title="日积月累" description="园地积累 · 词语 · 谚语 · 名言" />

      <section className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,20rem),1fr))] gap-3 sm:gap-4">
        {accumulation.map((block) => (
          <StickerCard key={`${block.unit}-${block.kind}`} tone="mint" radius="md" elevation="sm">
            <div className="flex h-full flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-teal-700">
                  第 {block.unit} 单元 · {ACCUMULATION_KIND_LABEL[block.kind]}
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
                <Link href={`/chinese/garden?lesson=${g.lessonKey}`}>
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
          setQuizzing(true)
        }}
        variant="outline"
        color="teal"
        size="3"
        className="mt-6 w-full"
      >
        全部练习（{buildAccumulationQuizItems(accumulation).length} 题）
      </Button>
    </ChinesePageShell>
  )
}
