'use client'

import Image from 'next/image'
import Link from 'next/link'
import { StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { getChineseBook, type ChineseBookSlug } from '../utils/chinese-books'
import { textbookLessonKey } from '../utils/chinese-lesson-display'
import { chineseRoute } from '../utils/chinese-routes'
import type { ChineseUnitEntry } from '../utils/g1b/types'
import ChineseDailyCard from './ChineseDailyCard'
import ChineseMasteryStatsBar from './ChineseMasteryStatsBar'
import { ChineseHomeHero, ChineseHomeSectionTitle, ChinesePageShell } from './ChinesePageLayout'

const QUICK_LINKS = [
  {
    path: 'special',
    label: '专项练习',
    description: '选单元，练字词诗文',
    illustration: '/english-adventure/practice.webp',
    tone: 'peach',
    circle: 'bg-orange-100',
  },
  {
    path: 'chars',
    label: '生字',
    description: '翻字卡，练笔顺',
    illustration: '/math-adventure/notes.webp',
    tone: 'sky',
    circle: 'bg-sky-100',
  },
  {
    path: 'reading',
    label: '阅读',
    description: '读课文，回想内容',
    illustration: '/english-adventure/reading.webp',
    tone: 'white',
    circle: 'bg-orange-100',
  },
  {
    path: 'poems',
    label: '古诗',
    description: '听古诗，练背诵',
    illustration: '/home-stickers/calligraphy.webp',
    tone: 'violet',
    circle: 'bg-violet-100',
  },
  {
    path: 'daily',
    label: '今日',
    description: '学新字，做测验',
    illustration: '/english-adventure/plan.webp',
    tone: 'peach',
    circle: 'bg-orange-100',
  },
  {
    path: 'accumulation',
    label: '积累',
    description: '读谚语，记名言',
    illustration: '/english-adventure/library.webp',
    tone: 'mint',
    circle: 'bg-teal-100',
  },
] as const

function UnitCard({ bookSlug, unit }: { bookSlug: ChineseBookSlug; unit: ChineseUnitEntry }) {
  const href = chineseRoute(bookSlug, 'units', String(unit.unit))
  const literacy = unit.unitType === 'literacy'
  const title = unit.title.split('·')[0]

  return (
    <StickerCard as="article" elevation="sm" className="flex min-w-0 flex-col gap-3">
      <Link
        href={href}
        className="group flex-1 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
      >
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-text-primary text-lg font-black">{title}</h3>
          <Badge color={literacy ? 'sky' : 'orange'} radius="full" variant="soft">
            {literacy ? '识字' : '阅读'}
          </Badge>
          <span className="ml-auto text-sm font-bold text-orange-800 group-hover:underline">
            看课文 <span aria-hidden>›</span>
          </span>
        </div>
        <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
          {unit.lessons.map((lesson) => (
            <li
              key={textbookLessonKey(unit.unit, lesson)}
              className="text-text-secondary flex items-center gap-1.5 text-sm leading-6 font-medium"
            >
              <span aria-hidden className="size-1.5 shrink-0 rounded-full bg-orange-300" />
              {lesson.title}
            </li>
          ))}
        </ul>
      </Link>
      <Button asChild color="orange" variant="soft" radius="full" size="3">
        <Link href={`${href}?view=summary`} aria-label={`${title}总结`}>
          单元总结
        </Link>
      </Button>
    </StickerCard>
  )
}

type ChineseHomePageProps = {
  bookSlug?: ChineseBookSlug
}

export default function ChineseHomePage({ bookSlug: bookSlugProp }: ChineseHomePageProps) {
  const { unresolvedWrong, bookSlug: contextBookSlug } = useChineseContext()
  const bookSlug = bookSlugProp ?? contextBookSlug
  const book = getChineseBook(bookSlug)
  const units = book?.units ?? []

  return (
    <ChinesePageShell className="space-y-5 sm:space-y-6">
      <ChineseHomeHero title={book?.label ?? bookSlug} eyebrow="部编版语文">
        <Button asChild color="orange" variant="soft" radius="full">
          <a href="#chinese-units">
            单元目录 <span aria-hidden>↓</span>
          </a>
        </Button>
      </ChineseHomeHero>

      <ChineseDailyCard illustration="/chinese-adventure/today.webp" />

      {bookSlug === 'g2a' && (
        <StickerCard asChild interactive tone="mint" elevation="sm">
          <Link href={chineseRoute(bookSlug, 'final-review')} className="flex items-center gap-3 no-underline">
            <Image src="/english-adventure/library.webp" alt="" width={68} height={68} unoptimized />
            <div className="min-w-0 flex-1">
              <h2 className="text-xl font-black text-text-primary">期末总复习</h2>
              <p className="mt-1 text-sm font-medium text-text-secondary">12 个专项 · 看考点、辨易错、练薄弱项</p>
            </div>
            <span aria-hidden className="text-2xl font-black text-teal-800">›</span>
          </Link>
        </StickerCard>
      )}

      <ChineseMasteryStatsBar />

      <nav aria-labelledby="chinese-links-title">
        <ChineseHomeSectionTitle id="chinese-links-title">快捷入口</ChineseHomeSectionTitle>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {QUICK_LINKS.map((link) => (
            <StickerCard key={link.path} asChild interactive tone={link.tone} size="sm" elevation="sm">
              <Link
                href={chineseRoute(bookSlug, link.path)}
                className="group relative isolate flex min-w-0 flex-col overflow-hidden no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
              >
                <span
                  aria-hidden
                  className={`pointer-events-none absolute -top-11 -right-6 -z-10 size-30 rounded-full ${link.circle}`}
                />
                <Image
                  src={link.illustration}
                  alt=""
                  width={72}
                  height={72}
                  unoptimized
                  className="motion-safe:ease-spring -mt-1 size-15 self-end object-contain motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:rotate-6 sm:size-17"
                />
                <span className="text-text-primary text-lg leading-tight font-black">{link.label}</span>
                <span className="text-text-secondary mt-1 text-xs leading-snug font-semibold">
                  {link.description}
                </span>
              </Link>
            </StickerCard>
          ))}
          {unresolvedWrong.length > 0 && (
            <StickerCard asChild interactive size="sm" tone="danger" elevation="sm">
              <Link
                href="/chinese/wrong"
                className="col-span-full flex items-center gap-3 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
              >
                <Image src="/english-adventure/notebook.webp" alt="" width={44} height={44} unoptimized />
                <span className="text-base font-black text-rose-900">错题本</span>
                <Badge color="ruby" radius="full" variant="soft" className="ml-auto">
                  {unresolvedWrong.length} 道待复习
                </Badge>
                <span aria-hidden className="text-lg font-bold text-rose-800">›</span>
              </Link>
            </StickerCard>
          )}
        </div>
      </nav>

      <section id="chinese-units" aria-labelledby="chinese-units-title" className="scroll-mt-20">
        <ChineseHomeSectionTitle id="chinese-units-title">
          单元目录
          <Badge color="orange" radius="full" variant="soft">
            {units.length} 个单元
          </Badge>
        </ChineseHomeSectionTitle>
        <div className="grid gap-3 sm:gap-4 md:grid-cols-2">
          {units.map((unit) => (
            <UnitCard key={unit.unit} bookSlug={bookSlug} unit={unit} />
          ))}
        </div>
      </section>
    </ChinesePageShell>
  )
}
