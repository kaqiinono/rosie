'use client'

import Image from 'next/image'
import Link from 'next/link'
import { StickerCard, type StickerCardTone } from '@rosie/ui'
import { useAuth } from '@rosie/core'
import { useHomeStats, type HomeStats } from '@/hooks/useHomeStats'
import { homeIllustrations as art } from './home/homeIllustrations'

type StatItem = {
  href: string
  illustration: string
  label: string
  value: string
  hint: string
  accent: string
  tone: StickerCardTone
}

function buildItems(stats: HomeStats): StatItem[] {
  return [
    {
      href: '/calc',
      illustration: art.calc,
      label: '口算',
      value: String(stats.calcTotal),
      hint:
        stats.calcPracticeDays > 0
          ? `累计题 · ${stats.calcPracticeDays} 天`
          : '累计题',
      accent: 'text-violet-700',
      tone: 'violet',
    },
    {
      href: '/english',
      illustration: art.english,
      label: '英语',
      value: String(stats.englishPracticed),
      hint: '已练单词',
      accent: 'text-emerald-700',
      tone: 'mint',
    },
    {
      href: '/math',
      illustration: art.math,
      label: '数学',
      value: `${stats.mathPracticed}/${stats.mathTotal}`,
      hint: '已练 / 总题',
      accent: 'text-indigo-700',
      tone: 'sky',
    },
    {
      href: '/chinese',
      illustration: art.chinese,
      label: '语文',
      value:
        stats.chineseRecognizeTotal > 0
          ? `${stats.chineseRecognized}/${stats.chineseRecognizeTotal}`
          : String(stats.chineseRecognized),
      hint: stats.chineseRecognizeTotal > 0 ? '已练认读 / 总字数' : '已练认读',
      accent: 'text-orange-700',
      tone: 'peach',
    },
    {
      href: '/mistakes',
      illustration: art.mistakes,
      label: '错题',
      value: String(stats.mistakesUnresolved),
      hint: stats.mistakesUnresolved > 0 ? '待改正' : '暂无待改',
      accent: 'text-amber-700',
      tone: 'warning',
    },
  ]
}

export default function HomeStatsGrid() {
  const { user } = useAuth()
  const { stats, isLoading, mistakesLoading } = useHomeStats(user)
  const items = buildItems(stats)

  return (
    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <StickerCard
          key={item.href}
          asChild
          interactive
          tone={item.tone}
          size="sm"
          radius="md"
          elevation="sm"
        >
          <Link
            href={item.href}
            className="no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
          >
            <div className="mb-2 flex items-center gap-1.5">
              <Image
                src={item.illustration}
                alt=""
                width={26}
                height={26}
                unoptimized
              />
              <span className={`text-xs font-extrabold ${item.accent}`}>
                {item.label}
              </span>
            </div>
            <div
              className={`font-fredoka text-[clamp(22px,4vw,28px)] leading-none font-black tabular-nums ${item.accent}`}
            >
              {(item.href === '/mistakes' ? mistakesLoading : isLoading) ? '—' : item.value}
            </div>
            <div className="text-text-secondary mt-1.5 text-[11px] leading-snug font-semibold">
              {(item.href === '/mistakes' ? mistakesLoading : isLoading) ? '加载中' : item.hint}
            </div>
          </Link>
        </StickerCard>
      ))}
    </div>
  )
}
