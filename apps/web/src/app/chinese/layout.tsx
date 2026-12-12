'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  CHINESE_BOOKS,
  ChineseProvider,
  chineseRoute,
  savePreferredChineseBook,
  setActiveChineseBook,
  type ChineseBookSlug,
  useChineseContext,
} from '@rosie/chinese'
import { useImmersive } from '@rosie/core'
import { SelectControl } from '@rosie/ui'

const BOOK_SHORT_LABEL: Record<ChineseBookSlug, string> = {
  g1b: '一下',
  g2a: '二上',
  g2b: '二下',
}

function ChineseNavInner() {
  const pathname = usePathname()
  const router = useRouter()
  const { bookSlug, user } = useChineseContext()
  const openBooks = CHINESE_BOOKS.filter((book) => book.isOpen)
  const tabs = [
    {
      href: chineseRoute(bookSlug),
      label: '首页',
      match: (p: string) =>
        p === chineseRoute(bookSlug) || p.startsWith(chineseRoute(bookSlug, 'units')),
    },
    {
      href: chineseRoute(bookSlug, 'daily'),
      label: '今日',
      match: (p: string) => p.startsWith(chineseRoute(bookSlug, 'daily')),
    },
    {
      href: chineseRoute(bookSlug, 'chars'),
      label: '生字',
      match: (p: string) => p.startsWith(chineseRoute(bookSlug, 'chars')),
    },
    {
      href: chineseRoute(bookSlug, 'reading'),
      label: '阅读',
      match: (p: string) =>
        p.startsWith(chineseRoute(bookSlug, 'reading')) ||
        p.startsWith(chineseRoute(bookSlug, 'recordings')),
    },
    {
      href: chineseRoute(bookSlug, 'poems'),
      label: '古诗',
      match: (p: string) => p.startsWith(chineseRoute(bookSlug, 'poems')),
    },
    {
      href: chineseRoute(bookSlug, 'accumulation'),
      label: '积累',
      match: (p: string) => p.startsWith(chineseRoute(bookSlug, 'accumulation')),
    },
    {
      href: chineseRoute(bookSlug, 'special'),
      label: '专项',
      match: (p: string) => p.startsWith(chineseRoute(bookSlug, 'special')),
    },
  ]

  const switchBook = (nextBookSlug: ChineseBookSlug) => {
    const currentBookRoot = chineseRoute(bookSlug)
    const section = pathname.startsWith(currentBookRoot)
      ? pathname.slice(currentBookRoot.length).split('/').filter(Boolean)[0]
      : undefined
    const portableSections = new Set([
      'daily',
      'chars',
      'reading',
      'poems',
      'accumulation',
      'recordings',
      'special',
    ])
    const nextPath =
      section && portableSections.has(section)
        ? chineseRoute(nextBookSlug, section)
        : chineseRoute(nextBookSlug)
    if (user) savePreferredChineseBook(user.id, nextBookSlug)
    setActiveChineseBook(nextBookSlug)
    router.push(nextPath)
  }

  return (
    <nav className="border-kid-line sticky top-0 z-20 border-b-2 bg-white">
      <div className="mx-auto flex max-w-[1280px] items-center gap-1.5 px-2 py-2 sm:gap-3 sm:px-6 lg:px-8">
        <Link
          href="/chinese?choose=1"
          aria-label="返回语文选册"
          className="shadow-sticker-sm border-kid-line inline-flex min-h-11 shrink-0 items-center gap-1 rounded-full border-2 bg-white px-3 text-xs font-extrabold text-orange-700 no-underline"
        >
          <span aria-hidden>←</span>
          <span>语文</span>
        </Link>

        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] sm:justify-center [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => {
            const active = tab.match(pathname)
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`relative inline-flex min-h-11 shrink-0 items-center rounded-full px-3 py-1 text-[11px] font-bold no-underline transition sm:px-4 sm:py-2 sm:text-xs ${
                  active
                    ? 'shadow-sticker-sm bg-orange-600 text-white'
                    : 'text-text-secondary hover:bg-orange-50 hover:text-orange-800'
                }`}
              >
                {tab.label}
              </Link>
            )
          })}
        </div>

        <div className="w-[4.75rem] shrink-0 sm:hidden">
          <SelectControl
            value={bookSlug}
            options={openBooks.map((book) => ({
              value: book.slug,
              label: BOOK_SHORT_LABEL[book.slug],
            }))}
            onValueChange={(value) => switchBook(value as ChineseBookSlug)}
            ariaLabel="切换语文教材"
            className="w-full"
            selectClassName="px-2 pr-7"
          />
        </div>

        <div className="hidden shrink-0 sm:block">
          <SelectControl
            value={bookSlug}
            options={openBooks.map((book) => ({ value: book.slug, label: book.label }))}
            onValueChange={(value) => switchBook(value as ChineseBookSlug)}
            ariaLabel="切换语文教材"
            selectClassName="min-w-28"
          />
        </div>
      </div>
    </nav>
  )
}

function ChineseNav() {
  return <ChineseNavInner />
}

function isChineseHomePath(pathname: string): boolean {
  return pathname === '/chinese'
}

export default function ChineseLayout({ children }: { children: React.ReactNode }) {
  const { isImmersive } = useImmersive()
  const pathname = usePathname()
  const hideNav =
    isImmersive ||
    pathname.includes('/chars/practice') ||
    pathname.includes('/chars/print') ||
    isChineseHomePath(pathname)

  return (
    <ChineseProvider>
      <div className="font-nunito bg-kid-paper min-h-screen">
        {!hideNav && <ChineseNav />}
        {children}
      </div>
    </ChineseProvider>
  )
}
