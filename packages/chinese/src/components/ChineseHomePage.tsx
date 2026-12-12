'use client'

import Link from 'next/link'
import type { ChineseLessonMeta, ChineseUnitEntry } from '../utils/g1b/types'
import { getChineseBook, type ChineseBookSlug } from '../utils/chinese-books'
import { chineseRoute } from '../utils/chinese-routes'
import { useChineseContext } from '../context/ChineseContext'
import ChineseDailyCard from './ChineseDailyCard'
import ChineseMasteryStatsBar from './ChineseMasteryStatsBar'
import { ChinesePageHeader, ChinesePageShell } from './ChinesePageLayout'
import { LearningIcon, StickerCard, type LearningIconName } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'

function bookQuickLinks(bookSlug: ChineseBookSlug) {
  return [
    {
      href: chineseRoute(bookSlug, 'special'),
      label: '专项练习',
      description: '选单元 · 写字词 · 诗文填空',
      icon: 'learn' as LearningIconName,
    },
    {
      href: chineseRoute(bookSlug, 'chars'),
      label: '生字',
      description: '认读 · 会写 · 字卡',
      icon: 'wordCards' as LearningIconName,
    },
    {
      href: chineseRoute(bookSlug, 'reading'),
      label: '阅读',
      description: '课文 · 高亮 · 回想',
      icon: 'focus' as LearningIconName,
    },
    {
      href: chineseRoute(bookSlug, 'poems'),
      label: '古诗',
      description: '听读 · 填空 · 背诵',
      icon: 'bookmark' as LearningIconName,
    },
    {
      href: chineseRoute(bookSlug, 'daily'),
      label: '今日',
      description: '每日新字 · 测验',
      icon: 'plan' as LearningIconName,
    },
    {
      href: chineseRoute(bookSlug, 'accumulation'),
      label: '积累',
      description: '园地 · 谚语名言',
      icon: 'gift' as LearningIconName,
    },
  ] as const
}

type ChineseHomePageProps = {
  bookSlug?: ChineseBookSlug
}

export default function ChineseHomePage({ bookSlug: bookSlugProp }: ChineseHomePageProps) {
  const { unresolvedWrong, bookSlug: contextBookSlug } = useChineseContext()
  const bookSlug = bookSlugProp ?? contextBookSlug
  const book = getChineseBook(bookSlug)
  const units = book?.units ?? []
  const quickLinks = bookQuickLinks(bookSlug)

  return (
    <ChinesePageShell width="wide">
      <ChinesePageHeader
        eyebrow="语文学习"
        title={book?.label ?? bookSlug}
        description="部编版 · 生字、阅读、古诗与日积月累"
      />

      <div className="space-y-8">
        <ChineseDailyCard />

        <ChineseMasteryStatsBar />

        <section>
          <h2 className="text-text-secondary mb-3 text-sm font-bold tracking-wide">快捷入口</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-3 sm:gap-4">
            {quickLinks.map((link) => (
              <StickerCard key={link.href} asChild interactive size="sm" radius="md">
                <Link
                  href={link.href}
                  className="flex min-h-28 flex-col items-center justify-center gap-1.5 text-center no-underline focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2"
                >
                  <span className={link.label === '古诗' ? 'text-orange-600' : undefined}>
                    <LearningIcon name={link.icon} size={34} />
                  </span>
                  <span className="text-text-primary text-sm font-extrabold">{link.label}</span>
                  <span className="text-text-muted text-[11px] leading-snug">
                    {link.description}
                  </span>
                </Link>
              </StickerCard>
            ))}
            {unresolvedWrong.length > 0 && (
              <StickerCard asChild interactive size="sm" radius="md" tone="danger">
                <Link
                  href="/chinese/wrong"
                  className="flex min-h-28 flex-col items-center justify-center gap-1.5 text-center no-underline focus-visible:ring-2 focus-visible:ring-rose-400 focus-visible:ring-offset-2"
                >
                  <span className="text-[30px] leading-none" aria-hidden>
                    📒
                  </span>
                  <span className="text-sm font-extrabold text-rose-900">错题本</span>
                  <span className="text-[11px] leading-snug font-semibold text-rose-700">
                    {unresolvedWrong.length} 道待复习
                  </span>
                </Link>
              </StickerCard>
            )}
          </div>
        </section>

        <section>
          <h2 className="text-text-secondary mb-3 text-sm font-bold tracking-wide">
            {units.length} 个单元
          </h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3 sm:gap-4">
            {units.map((unit: ChineseUnitEntry) => (
              <StickerCard key={unit.unit} radius="md" elevation="sm">
                <Link
                  href={chineseRoute(bookSlug, 'units', String(unit.unit))}
                  className="block min-h-32 no-underline focus-visible:ring-2 focus-visible:ring-orange-400 focus-visible:ring-offset-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-text-primary font-extrabold">{unit.title}</h3>
                    <Badge variant="soft" radius="full" color="orange" className="shrink-0">
                      {unit.unitType === 'literacy' ? '识字' : '阅读'}
                    </Badge>
                  </div>
                  <ul className="mt-2 space-y-0.5">
                    {unit.lessons.slice(0, 4).map((lesson: ChineseLessonMeta) => (
                      <li
                        key={`${unit.unit}-${lesson.lesson}-${lesson.title}`}
                        className="text-text-secondary text-xs"
                      >
                        {lesson.title}
                      </li>
                    ))}
                    {unit.lessons.length > 4 && (
                      <li className="text-text-muted text-xs">…共 {unit.lessons.length} 课</li>
                    )}
                  </ul>
                </Link>
                <Button asChild color="orange" variant="soft" className="mt-2 w-full">
                  <Link href={chineseRoute(bookSlug, 'units', String(unit.unit)) + '?view=summary'}>
                    单元总结
                  </Link>
                </Button>
              </StickerCard>
            ))}
          </div>
        </section>
      </div>
    </ChinesePageShell>
  )
}
