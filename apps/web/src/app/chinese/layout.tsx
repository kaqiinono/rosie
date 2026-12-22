'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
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
import { WritingOptionsProvider } from '@rosie/chinese/writing-options'
import { AccountBar, ArrowIcon } from '@rosie/ui'
import { Select } from '@rosie/ui/themes'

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
  const currentTab = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    const tab = currentTab.current
    const strip = tab?.parentElement
    if (!tab || !strip) return

    // 只移动栏目栏，保留阅读和背诵页的纵向位置。
    const revealTab = () => {
      const left = tab.offsetLeft
      if (left < strip.scrollLeft || left + tab.offsetWidth > strip.scrollLeft + strip.clientWidth) {
        strip.scrollLeft = left - (strip.clientWidth - tab.offsetWidth) / 2
      }
    }
    revealTab()
    const observer = new ResizeObserver(revealTab)
    observer.observe(strip)
    return () => observer.disconnect()
  }, [pathname, bookSlug])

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
    ...(bookSlug === 'g2a' ? [{
      href: chineseRoute(bookSlug, 'final-review'),
      label: '期末总复习',
      match: (p: string) => p === chineseRoute(bookSlug, 'final-review'),
    }] : []),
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
    <nav aria-label="语文导航" className="cn-nav border-kid-line sticky top-0 z-20 border-b-2 bg-white">
      <div className="cn-nav-row @container flex items-center gap-2 py-1.5 md:gap-3">
        <Link
          href="/chinese?choose=1"
          aria-label="返回语文选册"
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-xl text-base font-black text-orange-800 no-underline hover:text-orange-900 focus-visible:outline-2 focus-visible:outline-orange-700"
        >
          <ArrowIcon size={18} className="rotate-180" />
          <Image src="/home-stickers/calligraphy.webp" width={32} height={32} alt="" unoptimized />
          <span className="hidden @min-[528px]:inline">语文</span>
        </Link>

        <div className="relative flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {tabs.map((tab) => {
            const active = tab.match(pathname)
            return (
              <Link
                key={tab.href}
                href={tab.href}
                ref={active ? currentTab : undefined}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex min-h-11 shrink-0 items-center justify-center rounded-2xl px-2.5 text-sm font-bold whitespace-nowrap no-underline transition-colors first:ml-auto last:mr-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-orange-700 @min-[720px]:px-3 @min-[720px]:text-base @min-[960px]:px-5 ${
                  active
                    ? 'bg-orange-100 text-orange-900'
                    : 'text-text-secondary hover:bg-orange-50 hover:text-orange-800'
                }`}
              >
                {tab.label}
                {active && <span aria-hidden className="absolute bottom-1 h-1 w-4 rounded-full bg-orange-600" />}
              </Link>
            )
          })}
        </div>

        <Select.Root size="3" value={bookSlug} onValueChange={(value) => switchBook(value as ChineseBookSlug)}>
          <Select.Trigger aria-label="切换语文教材" radius="full" className="min-h-11">
            <span className="font-bold @min-[720px]:hidden">{BOOK_SHORT_LABEL[bookSlug]}</span>
            <span className="hidden font-bold @min-[720px]:inline">{openBooks.find(book => book.slug === bookSlug)?.label}</span>
          </Select.Trigger>
          <Select.Content position="popper" align="end" color="orange">
            {openBooks.map(book => (
              <Select.Item key={book.slug} value={book.slug} className="min-h-11">{book.label}</Select.Item>
            ))}
          </Select.Content>
        </Select.Root>

        <AccountBar variant="menu" />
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
      <WritingOptionsProvider>
        <div className="font-nunito bg-kid-paper min-h-screen">
          {!hideNav && <ChineseNav />}
          {children}
        </div>
      </WritingOptionsProvider>
    </ChineseProvider>
  )
}
