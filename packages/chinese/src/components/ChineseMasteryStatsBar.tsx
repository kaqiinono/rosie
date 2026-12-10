'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { useChineseContext } from '../context/ChineseContext'
import { computeChineseMasteryStats } from '../utils/chinese-mastery-stats'
import { StickerCard } from '@rosie/ui'

type StatCard = {
  href: string
  label: string
  value: string
  hint: string
  tone: 'sky' | 'peach'
  valueClass: string
}

export default function ChineseMasteryStatsBar() {
  const { masteryMap, lessonGroups, isCharDataLoading } = useChineseContext()

  const stats = useMemo(
    () => computeChineseMasteryStats(masteryMap, lessonGroups),
    [masteryMap, lessonGroups],
  )

  const cards: StatCard[] = [
    {
      href: '/chinese/chars',
      label: '会认',
      value: `${stats.recognizePracticed}/${stats.recognizeTotal}`,
      hint:
        stats.recognizeGraduated > 0
          ? `已练 · 毕业 ${stats.recognizeGraduated}`
          : '已练 / 会认总数',
      tone: 'sky',
      valueClass: 'text-sky-800',
    },
    {
      href: '/chinese/chars/writing',
      label: '会写',
      value: `${stats.writePracticed}/${stats.writeTotal}`,
      hint: stats.writeGraduated > 0 ? `已练 · 毕业 ${stats.writeGraduated}` : '已练 / 会写总数',
      tone: 'peach',
      valueClass: 'text-orange-800',
    },
  ]

  return (
    <section>
      <h2 className="text-text-secondary mb-3 text-sm font-bold tracking-wide">学习进度</h2>
      <div className="grid grid-cols-2 gap-3">
        {cards.map((card) => (
          <StickerCard key={card.href} asChild interactive tone={card.tone} radius="md">
            <Link href={card.href} className="block no-underline">
              <div className="text-text-secondary text-xs font-extrabold tracking-wide">
                {card.label}
              </div>
              <div
                className={`font-fredoka mt-1 text-[clamp(24px,5vw,32px)] leading-none font-black tabular-nums ${card.valueClass}`}
              >
                {isCharDataLoading ? '—' : card.value}
              </div>
              <div className="text-text-secondary mt-1.5 text-[11px] leading-snug font-semibold">
                {isCharDataLoading ? '加载中' : card.hint}
              </div>
            </Link>
          </StickerCard>
        ))}
      </div>
    </section>
  )
}
