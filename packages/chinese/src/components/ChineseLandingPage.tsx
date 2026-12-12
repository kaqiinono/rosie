'use client'

import { Suspense, useEffect } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth, useHydrated } from '@rosie/core'
import { LoadingOverlay, PageAccountRow, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { readPreferredChineseBook, savePreferredChineseBook } from '../utils/chinese-book-preference'
import { CHINESE_BOOKS, type ChineseBookSlug } from '../utils/chinese-books'
import { chineseRoute } from '../utils/chinese-routes'
import ChineseDailyCard from './ChineseDailyCard'
import { ChinesePageShell } from './ChinesePageLayout'

const ART = '/chinese-adventure'
const bookCovers: Record<ChineseBookSlug, string> = {
  g1b: `${ART}/g1b.webp`,
  g2a: `${ART}/g2a.webp`,
  g2b: `${ART}/g2b.webp`,
}

export default function ChineseLandingPage() {
  return (
    <Suspense fallback={<ChineseEntryLoading />}>
      <ChineseBookPicker />
    </Suspense>
  )
}

function ChineseEntryLoading() {
  return (
    <ChinesePageShell className="flex min-h-dvh flex-col">
      <LoadingOverlay visible placement="content" />
    </ChinesePageShell>
  )
}

function ChineseBookPicker() {
  const { user, loading } = useAuth()
  const hydrated = useHydrated()
  const router = useRouter()
  const chooseBook = useSearchParams().get('choose') === '1'
  const preferredBook = hydrated && user && !chooseBook ? readPreferredChineseBook(user.id) : null

  useEffect(() => {
    if (preferredBook) router.replace(chineseRoute(preferredBook))
  }, [preferredBook, router])

  if (!hydrated || loading || preferredBook) return <ChineseEntryLoading />

  return (
    <ChinesePageShell className="space-y-4 sm:space-y-5">
      <PageAccountRow
        accountMenuIcon={
          <Image src="/icons/favicon-48.png" alt="" width={25} height={25} unoptimized />
        }
      >
        <Button asChild color="orange" variant="soft" radius="full" size="3">
          <Link href="/">返回首页</Link>
        </Button>
      </PageAccountRow>

      <StickerCard
        as="header"
        tone="peach"
        size="none"
        elevation="lg"
        className="relative isolate flex min-h-[158px] items-center overflow-hidden px-4 py-4 sm:min-h-[205px] sm:px-8 md:px-10"
      >
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -bottom-27 -z-10 size-68 rounded-full bg-orange-100 sm:-right-11 sm:-bottom-38 sm:size-99"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute right-[16%] -bottom-24 -z-10 size-36 rounded-full bg-amber-100 sm:right-[19%] sm:-bottom-28 sm:size-53"
        />
        <div className="relative w-[56%] sm:w-[65%]">
          <h1 className="text-text-primary text-[clamp(26px,6.5vw,45px)] leading-[1.15] font-black tracking-tight">
            语文学习
          </h1>
          <p className="text-text-secondary mt-2 max-w-[22em] text-[13px] leading-relaxed font-semibold sm:mt-3 sm:text-base">
            跟着 Rosie 认生字、练书写、读课文、背古诗。
          </p>
        </div>
        <Image
          src={`${ART}/rosie-writing.webp`}
          alt=""
          width={504}
          height={420}
          priority
          unoptimized
          className="pointer-events-none absolute right-1 bottom-0.5 h-[94%] w-[45%] object-contain object-right-bottom sm:right-5 md:right-8"
        />
      </StickerCard>

      <ChineseDailyCard illustration={`${ART}/today.webp`} />

      <section aria-labelledby="chinese-books-title">
        <h2
          id="chinese-books-title"
          className="text-text-primary mb-2.5 flex items-center gap-2 text-base font-black sm:text-lg"
        >
          <span aria-hidden className="h-4 w-1 shrink-0 rounded-full bg-orange-500" />
          选择教材
        </h2>
        <div className="grid gap-3 md:grid-cols-3">
          {CHINESE_BOOKS.map((book) => (
            <StickerCard key={book.slug} asChild interactive size="sm" elevation="sm">
              <Link
                href={chineseRoute(book.slug)}
                replace
                onClick={() => {
                  if (user && book.isOpen) savePreferredChineseBook(user.id, book.slug)
                }}
                className="group relative isolate flex min-w-0 flex-col gap-3 overflow-hidden no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
              >
                <span
                  aria-hidden
                  className="pointer-events-none absolute -top-10 -right-6 -z-10 size-30 rounded-full bg-orange-50"
                />
                <div className="relative min-h-13 pr-16">
                  <h3 className="text-text-primary text-lg leading-tight font-black sm:text-xl">
                    {book.label}
                  </h3>
                  <p className="text-text-secondary mt-1 text-xs font-semibold">
                    {book.units.length} 个单元
                    {!book.isOpen && ' · 筹备中'}
                  </p>
                </div>
                <Image
                  src={bookCovers[book.slug]}
                  alt=""
                  width={72}
                  height={72}
                  unoptimized
                  className="motion-safe:ease-spring pointer-events-none absolute top-1.5 right-2 size-16 object-contain motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:rotate-6 sm:right-3"
                />
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge color="sky" radius="full" variant="soft">
                      认读 {book.recognizeTotal} 字
                    </Badge>
                    <Badge color="ruby" radius="full" variant="soft">
                      会写 {book.writeTotal} 字
                    </Badge>
                  </div>
                  {book.isOpen && (
                    <span className="ml-auto text-xs font-bold whitespace-nowrap text-orange-800">
                      进入 <span aria-hidden>›</span>
                    </span>
                  )}
                </div>
              </Link>
            </StickerCard>
          ))}
        </div>
      </section>
    </ChinesePageShell>
  )
}
