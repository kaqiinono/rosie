'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { StickerCard } from '@rosie/ui'
import { Badge, Progress } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { computeChineseMasteryStats } from '../utils/chinese-mastery-stats'
import { ChineseHomeSectionTitle } from './ChinesePageLayout'

export default function ChineseMasteryStatsBar() {
  const { masteryMap, lessonGroups, isCharDataLoading, isCharDataReady } = useChineseContext()
  const status = isCharDataLoading ? '加载中…' : !isCharDataReady ? '进度暂不可用' : null

  const stats = useMemo(
    () => computeChineseMasteryStats(masteryMap, lessonGroups),
    [masteryMap, lessonGroups],
  )

  const cards = [
    {
      href: '/chinese/chars',
      label: '会认',
      practiced: stats.recognizePracticed,
      total: stats.recognizeTotal,
      graduated: stats.recognizeGraduated,
      color: 'sky',
      valueClass: 'text-sky-800',
    },
    {
      href: '/chinese/chars/writing',
      label: '会写',
      practiced: stats.writePracticed,
      total: stats.writeTotal,
      graduated: stats.writeGraduated,
      color: 'ruby',
      valueClass: 'text-rose-800',
    },
  ] as const

  return (
    <section aria-labelledby="chinese-progress-title">
      <ChineseHomeSectionTitle id="chinese-progress-title">学习进度</ChineseHomeSectionTitle>
      <div className="grid grid-cols-2 gap-3">
        {cards.map((card) => (
          <StickerCard key={card.href} asChild interactive size="sm" elevation="sm">
            <Link
              href={card.href}
              className="flex min-h-25 min-w-0 flex-col gap-2 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
            >
              <div className="flex flex-wrap items-center justify-between gap-1">
                <h3 className={`text-base font-black ${card.valueClass}`}>{card.label}</h3>
                {!status && card.graduated > 0 && (
                  <Badge color={card.color} radius="full" variant="soft">
                    毕业 {card.graduated} 字
                  </Badge>
                )}
              </div>
              {status ? (
                <span className="text-text-secondary text-sm">{status}</span>
              ) : (
                <>
                  <div className="text-text-secondary mt-auto flex flex-wrap items-baseline gap-x-1 text-xs font-semibold tabular-nums sm:text-sm">
                    已练
                    <strong
                      className={`font-fredoka text-xl leading-none font-black sm:text-2xl ${card.valueClass}`}
                    >
                      {card.practiced}
                    </strong>
                    <span>/ {card.total} 字</span>
                  </div>
                  <Progress
                    aria-label={`${card.label}已练 ${card.practiced} / ${card.total} 字`}
                    value={card.total ? Math.min(100, (card.practiced / card.total) * 100) : 0}
                    color={card.color}
                    size="2"
                    radius="full"
                  />
                </>
              )}
            </Link>
          </StickerCard>
        ))}
      </div>
    </section>
  )
}
