'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import {
  ArrowIcon, BookOpen, LearningIcon, PageBreadcrumb, Search, Star, StickerCard, X,
} from '@rosie/ui'
import {
  Badge, Button, IconButton, Progress, SegmentedControl, Skeleton, Spinner, TextField,
} from '@rosie/ui/themes'
import { useGrammarAllUnits, type GrammarOverviewEntry } from '../hooks/useGrammarOverview'
import { useGrammarMastery } from '../hooks/useGrammarMastery'
import { useGrammarSearchIndex } from '../hooks/useGrammarSearchIndex'
import { MAX_RESULTS, searchGrammarEntries, type GrammarSearchMode } from '../grammar-search'
import { HOUHAI_GRAMMAR_PATH, houhaiLessons, searchHouhaiGrammar } from '../houhai-grammar'
import { GRAMMAR_BOOKS, type GrammarBookId, type GrammarBookMeta } from '../types'
import GrammarSearchResults from './GrammarSearchResults'
import { HouhaiGrammarCards } from './HouhaiGrammarCards'

const BOOK_ART = {
  essential: {
    image: 'grammar', tone: 'sky', color: 'blue', ink: 'text-sky-950', circle: 'bg-sky-100',
  },
  intermediate: {
    image: 'reading', tone: 'violet', color: 'violet', ink: 'text-violet-950', circle: 'bg-violet-100',
  },
  advanced: {
    image: 'notebook', tone: 'peach', color: 'orange', ink: 'text-orange-950', circle: 'bg-orange-100',
  },
} as const satisfies Record<GrammarBookId, Record<string, string>>

function GrammarBookCard({ book, total, mastered, loading }: {
  book: GrammarBookMeta
  total: number
  mastered: number
  loading: boolean
}) {
  const art = BOOK_ART[book.id]
  return (
    <StickerCard
      asChild
      interactive
      tone={art.tone}
      className="group relative isolate flex min-w-0 items-center gap-3 overflow-hidden md:flex-col md:items-start md:gap-5"
    >
      <Link
        href={`/english/grammar/${book.id}`}
        className={`${art.ink} no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700`}
      >
        <span
          aria-hidden
          className={`pointer-events-none absolute -left-10 -z-10 size-30 rounded-full md:-top-13 md:size-43 ${art.circle}`}
        />
        <Image
          src={`/english-adventure/${art.image}.webp`}
          alt=""
          width={88}
          height={88}
          unoptimized
          className="size-14 shrink-0 object-contain transition-transform duration-200 ease-spring motion-safe:group-hover:rotate-6 motion-reduce:transition-none sm:size-18 md:size-20"
        />
        <div className="flex min-w-0 flex-1 flex-col gap-3 md:w-full md:gap-5">
          <div>
            <h3 className="text-lg leading-tight font-black sm:text-xl">{book.labelZh}</h3>
            <p lang="en" className="text-text-secondary mt-1 text-sm leading-snug font-semibold">
              {book.label}
            </p>
          </div>
          <div className="mt-auto md:min-h-9">
            {loading ? (
              <Skeleton width="75%" height="18px" aria-hidden />
            ) : total === 0 ? (
              <Badge color={art.color} size="2" radius="full" variant="soft">
                内容准备中
              </Badge>
            ) : (
              <>
                <p className="mb-1.5 text-sm font-bold tabular-nums">
                  已掌握 {mastered} / {total} 个单元
                </p>
                <Progress
                  aria-label={`${book.labelZh}已解锁单元掌握进度`}
                  aria-valuetext={`已掌握 ${mastered} 个单元，共 ${total} 个单元`}
                  value={(mastered * 100) / total}
                  color={art.color}
                  radius="full"
                  size="2"
                />
              </>
            )}
          </div>
        </div>
        <span aria-hidden className="shrink-0 md:absolute md:top-6 md:right-5">
          <ArrowIcon size={21} />
        </span>
      </Link>
    </StickerCard>
  )
}

/**
 * 语法首页 = 书籍列表 + 全局检索。
 * 检索跨所有书执行（普通检索查元数据，高级检索查 search_text），
 * 结果由 GrammarSearchResults 按书划分区域。
 */
export default function GrammarBooksPage() {
  const { user } = useAuth()
  const { entries: allEntries, isLoading } = useGrammarAllUnits(user)
  const { masteryMap, isLoading: masteryLoading } = useGrammarMastery(user)
  const booksLoading = isLoading && allEntries.length === 0
  const books = useMemo(
    () => Object.values(GRAMMAR_BOOKS).map((book) => {
      const entries = allEntries.filter((entry) => entry.book === book.id)
      const mastered = entries.filter(
        (entry) => masteryMap[`${book.id}:${entry.unitNumber}`]?.mastered,
      ).length
      return { book, total: entries.length, mastered }
    }),
    [allEntries, masteryMap],
  )
  const masteredTotal = books.reduce((sum, entry) => sum + entry.mastered, 0)

  // searchGrammarEntries 需要带 locked 字段的条目；跨书摘要全部视为已解锁
  const searchable = useMemo<GrammarOverviewEntry[]>(
    () => allEntries.map((e) => ({ ...e, locked: false })),
    [allEntries],
  )

  const searchInput = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [mode, setMode] = useState<GrammarSearchMode>('normal')
  const [index, setIndex] = useState<Map<string, string>>(new Map())
  // load 是 useCallback 产物引用稳定，可安全放入 effect 依赖；
  // 不可依赖 hook 返回的对象字面量（每次渲染新建，会导致 effect 无限重跑）
  const { isLoading: indexLoading, started, error, isEmpty, load } = useGrammarSearchIndex()

  const trimmed = query.trim()
  const searching = trimmed.length > 0

  // 高级模式且查询非空时懒加载索引（模块级缓存兜底重复挂载，只真正拉取一次）
  useEffect(() => {
    if (!searching || mode !== 'advanced') return
    let cancelled = false
    void load().then((map) => {
      if (!cancelled) setIndex(new Map(map))
    })
    return () => {
      cancelled = true
    }
  }, [searching, mode, load])

  const hits = useMemo(
    () => (searching ? searchGrammarEntries(searchable, trimmed, index, mode) : []),
    [searching, searchable, trimmed, index, mode],
  )
  const houhaiHits = useMemo(
    () => (searching ? searchHouhaiGrammar(trimmed, mode) : []),
    [searching, trimmed, mode],
  )

  const advanced = mode === 'advanced'
  const searchLoading = booksLoading || (advanced && (indexLoading || !started))

  return (
    <main className="bg-kid-paper min-h-screen px-3.5 pt-4 pb-12 sm:px-6 sm:pt-6">
      <div className="mx-auto flex max-w-[900px] flex-col gap-4 sm:gap-6">
        <PageBreadcrumb variant="inline" showAccount />
        <StickerCard
          as="header"
          tone="mint"
          size="none"
          elevation="lg"
          className="relative isolate flex min-h-36 items-center overflow-hidden px-5 py-5 sm:min-h-48 sm:px-9"
        >
          <div aria-hidden className="absolute -right-12 -bottom-24 -z-10 size-60 rounded-full bg-[#cbeed5] sm:-bottom-44 sm:size-100" />
          <div aria-hidden className="absolute right-[14%] -bottom-20 -z-10 size-28 rounded-full bg-[#aee3cb] sm:-bottom-32 sm:size-52" />
          <div className="w-[60%] sm:w-[65%]">
            <h1 className="text-[clamp(28px,6vw,42px)] leading-tight font-black text-emerald-950">
              语法闯关
            </h1>
            <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm font-bold text-emerald-900 tabular-nums sm:text-base">
              {booksLoading || masteryLoading ? (
                <span role="status" className="flex items-center gap-2">
                  <Spinner /> 读取进度中…
                </span>
              ) : (
                <>
                  <span className="flex items-center gap-1.5">
                    <BookOpen size={18} aria-hidden />
                    剑桥已解锁 {allEntries.length} 个单元
                  </span>
                  <span className="flex items-center gap-1.5">
                    <Star size={18} aria-hidden className="fill-amber-300 text-amber-800" />
                    已掌握 {masteredTotal} 个单元
                  </span>
                </>
              )}
            </div>
          </div>
          <Image
            src="/english-adventure/rosie-reading.webp"
            alt=""
            width={360}
            height={360}
            priority
            unoptimized
            className="pointer-events-none absolute right-1 bottom-1 h-[94%] w-[40%] object-contain object-right-bottom sm:right-8"
          />
        </StickerCard>

        <StickerCard
          role="search"
          aria-label="搜索全部语法书"
          size="sm"
          elevation="sm"
          className="flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <TextField.Root
            ref={searchInput}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={advanced ? '搜讲解和例句，如 have been' : '搜标题或分类，如「进行时」'}
            aria-label="语法全局检索关键字"
            size="3"
            radius="full"
            color="jade"
            className="w-full min-w-0 sm:flex-1"
          >
            <TextField.Slot>
              <Search size={19} aria-hidden />
            </TextField.Slot>
            {query && (
              <TextField.Slot side="right">
                <IconButton
                  onClick={() => {
                    setQuery('')
                    searchInput.current?.focus()
                  }}
                  aria-label="清空搜索"
                  variant="ghost"
                  color="gray"
                  size="3"
                >
                  <X size={18} aria-hidden />
                </IconButton>
              </TextField.Slot>
            )}
          </TextField.Root>
          <SegmentedControl.Root
            aria-label="搜索范围"
            size="3"
            radius="full"
            value={mode}
            onValueChange={(value) => {
              if (value === 'normal' || value === 'advanced') setMode(value)
            }}
            className="shrink-0"
          >
            <SegmentedControl.Item value="normal">搜目录</SegmentedControl.Item>
            <SegmentedControl.Item value="advanced">搜全文</SegmentedControl.Item>
          </SegmentedControl.Root>
        </StickerCard>

        {!searching && (
          <StickerCard asChild interactive tone="mint" className="flex items-center gap-3 sm:gap-5">
            <Link
              href={HOUHAI_GRAMMAR_PATH}
              className="text-emerald-950 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
            >
              <Image src="/english-adventure/library.webp" width={76} height={76} alt="" unoptimized
                className="size-14 shrink-0 object-contain sm:size-19" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-black sm:text-2xl">厚海语法</h2>
                  <Badge color="jade" radius="full">{houhaiLessons.length} 课</Badge>
                </div>
                <p className="mt-1 text-sm font-semibold">按课次或知识点复习，再去剑桥学一学。</p>
              </div>
              <span aria-hidden><ArrowIcon size={22} /></span>
            </Link>
          </StickerCard>
        )}

        {houhaiHits.length > 0 && (
          <section aria-labelledby="houhai-results-heading">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="houhai-results-heading" className="flex items-center gap-2 text-lg font-black text-emerald-950">
                <LearningIcon name="focus" size={22} />
                厚海语法
                <Badge color="jade" radius="full">{houhaiHits.length} 课</Badge>
              </h2>
              {houhaiHits.length > 3 && (
                <Button asChild variant="soft" color="jade">
                  <Link href={`${HOUHAI_GRAMMAR_PATH}?q=${encodeURIComponent(trimmed)}&mode=${mode}`}>
                    查看全部
                  </Link>
                </Button>
              )}
            </div>
            <HouhaiGrammarCards lessons={houhaiHits.slice(0, 3)} />
          </section>
        )}

        {!searching ? (
          <section aria-labelledby="grammar-books-heading">
            <h2 id="grammar-books-heading" className="text-text-primary mb-3 flex items-center gap-2 text-xl font-black sm:mb-4 sm:text-2xl">
              <LearningIcon name="focus" size={26} />
              剑桥语法书架
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {books.map((entry) => (
                <GrammarBookCard
                  key={entry.book.id}
                  {...entry}
                  loading={booksLoading || masteryLoading}
                />
              ))}
            </div>
          </section>
        ) : searchLoading ? (
          <StickerCard role="status" className="text-text-secondary flex items-center justify-center gap-2 text-sm">
            <Spinner /> 正在查找剑桥单元…
          </StickerCard>
        ) : advanced && (error || isEmpty) ? (
          <StickerCard role="status" tone="warning" className="flex flex-wrap items-center justify-center gap-3 text-sm">
            {error ? '剑桥全文加载失败，清空搜索后重新输入即可重试。' : '剑桥全文搜索暂时不可用，可以先搜标题和分类。'}
            <Button color="jade" variant="soft" size="3" onClick={() => setMode('normal')}>
              改搜目录
            </Button>
          </StickerCard>
        ) : hits.length === 0 && houhaiHits.length === 0 ? (
          <StickerCard role="status" className="text-text-secondary flex flex-wrap items-center justify-center gap-3 text-sm">
            没有找到相关单元，换个关键词试试。
            <Button asChild color="jade" variant="soft" size="3">
              <Link href="/ai">问 AI 助手</Link>
            </Button>
          </StickerCard>
        ) : hits.length > 0 ? (
          <GrammarSearchResults hits={hits} truncated={hits.length >= MAX_RESULTS} mastery={masteryMap} />
        ) : null}
      </div>
    </main>
  )
}
