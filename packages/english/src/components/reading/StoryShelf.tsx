'use client'

import { useHydrated, useLocalStorage } from '@rosie/core'
import { ArrowIcon, LearningIcon, PageAccountRow, Search, StickerCard } from '@rosie/ui'
import { Badge, Button, TextField } from '@rosie/ui/themes'
import Link from 'next/link'
import { useState } from 'react'
import type { StoryBookSearchEntry, StoryShelfEntry } from '../../utils/story-catalog'

const seriesIcons: Partial<Record<string, string>> = {
  'magic-tree-house': '🏡',
  'roald-dahl': '🍫',
}

type ShelfLanguage = 'all' | StoryShelfEntry['language']

export default function StoryShelf({ entries, books, collectionTitle }: {
  entries: StoryShelfEntry[]
  books?: StoryBookSearchEntry[]
  collectionTitle?: string
}) {
  const hydrated = useHydrated()
  const [savedLanguage, setLanguage] = useLocalStorage<ShelfLanguage>('story_shelf_language', 'all')
  const [query, setQuery] = useState('')
  const language = hydrated && (savedLanguage === 'zh' || savedLanguage === 'en') ? savedLanguage : 'all'
  const search = query.trim().normalize('NFKC').toLowerCase()
  const searchWords = search ? search.split(/\s+/) : []

  function matches(entry: Pick<StoryShelfEntry, 'title' | 'author' | 'language'>) {
    if (!collectionTitle && language !== 'all' && entry.language !== language) return false
    if (!search) return true
    const text = `${entry.title} ${entry.author}`.normalize('NFKC').toLowerCase()
    return searchWords.every((word) => text.includes(word))
  }

  const cards = [
    ...entries.filter(matches).map((series) => ({
      href: `/stories/${series.slug}`,
      seriesSlug: series.slug,
      title: series.title,
      author: series.seasonNumber ? `Season ${series.seasonNumber} · ${series.author}` : series.author,
      description: series.description,
      language: series.language,
      label: `${series.count} ${series.unit}`,
    })),
    ...(search && books ? books.filter(matches).map((book) => ({ ...book, label: book.seriesTitle })) : []),
  ]
  return (
    <main className="font-nunito relative z-[1] mx-auto w-full max-w-[1280px] px-3 pt-6 pb-24 md:px-4">
      <div className="mb-5">
        <PageAccountRow>
          <div>
            {collectionTitle && (
              <Link href="/stories" className="text-sm font-bold text-amber-700">
                ← 返回故事屋
              </Link>
            )}
            <h1 className="font-fredoka text-2xl font-black text-slate-900">{collectionTitle ?? '📚 故事屋'}</h1>
          </div>
        </PageAccountRow>
        {!collectionTitle && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div role="group" aria-label="故事语言" className="flex gap-2">
              {([['all', '全部'], ['zh', '中文'], ['en', 'English']] as const).map(([value, label]) => (
                <Button key={value} variant={language === value ? 'soft' : 'outline'}
                  aria-pressed={language === value} onClick={() => setLanguage(value)}>{label}</Button>
              ))}
            </div>
            <TextField.Root type="search" radius="full" aria-label="搜索书名或作者" placeholder="搜索书名或作者"
              value={query} onChange={(event) => setQuery(event.target.value)} className="w-full sm:w-56">
              <TextField.Slot><Search size={16} aria-hidden /></TextField.Slot>
            </TextField.Root>
          </div>
        )}
      </div>
      {cards.length === 0 && <p role="status" className="text-sm text-text-secondary">
        {search ? '未找到匹配的书籍。' : '暂无该语言的故事集。'}
      </p>}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((card) => (
          <li key={card.href}>
            <StickerCard asChild interactive tone="accent" size="lg" elevation="sm" className="flex h-full flex-col">
              <Link href={card.href}>
                <div lang={card.language}>
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center text-3xl leading-none">
                      {seriesIcons[card.seriesSlug] ?? <LearningIcon name="focus" size={32} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <h2 className="font-fredoka text-lg leading-tight font-black text-text-primary">{card.title}</h2>
                      <p className="mt-1 text-sm font-bold text-amber-700">{card.author}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-text-secondary">{card.description}</p>
                </div>
                <div className="mt-auto pt-3">
                  <Badge variant="soft" radius="full" color="amber">
                    {card.label}
                    <span aria-hidden="true"><ArrowIcon size={12} /></span>
                  </Badge>
                </div>
              </Link>
            </StickerCard>
          </li>
        ))}
      </ul>
    </main>
  )
}
