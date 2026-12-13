'use client'

import Link from 'next/link'
import { ArrowIcon, BookOpen, StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import { BACKMATTER_ICONS } from '../grammar-toc'
import { GRAMMAR_BOOKS, type GrammarBookId, type GrammarMasteryMap } from '../types'
import { MAX_RESULTS, splitSnippetParts, type GrammarSearchHit } from '../grammar-search'
import type { GrammarOverviewEntry } from '../hooks/useGrammarOverview'

const BOOK_ACCENTS = {
  essential: { color: 'blue', text: 'text-sky-800' },
  intermediate: { color: 'violet', text: 'text-violet-800' },
  advanced: { color: 'orange', text: 'text-orange-800' },
} as const

export function masteryBadge(entry: GrammarOverviewEntry, mastery: GrammarMasteryMap) {
  if (entry.locked) return null
  const record = mastery[`${entry.book}:${entry.unitNumber}`]
  if (record?.mastered)
    return {
      label: '⭐ 已掌握',
      color: 'green',
      className: 'bg-app-green-light text-app-green-dark',
    } as const
  if (record)
    return { label: '练习中', color: 'amber', className: 'bg-amber-100 text-amber-700' } as const
  return {
    label: '新',
    color: 'gray',
    className: 'bg-surface-dim text-text-muted ring-1 ring-border-light',
  } as const
}

/** 摘要高亮：按 ranges 切分片段文本（重叠区间由 splitSnippetParts 截断），命中区间套 emerald 高亮 */
export function SnippetHighlight({ text, ranges }: { text: string; ranges: [number, number][] }) {
  const parts = splitSnippetParts(text, ranges)
  return (
    <p className="text-text-secondary mt-1.5 text-sm leading-relaxed">
      {parts.map((p, i) =>
        p.hit ? (
          <mark key={i} className="rounded bg-emerald-100 px-0.5 font-bold text-emerald-900">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  )
}

function ResultCard({ hit, mastery }: { hit: GrammarSearchHit; mastery: GrammarMasteryMap }) {
  const { entry } = hit
  const accent = BOOK_ACCENTS[entry.book]
  const badge = masteryBadge(entry, mastery)
  const backmatter = BACKMATTER_ICONS[entry.category]
  const inner = (
    <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 sm:flex-nowrap sm:px-1">
      <Badge
        color={entry.locked ? 'gray' : accent.color}
        variant="soft"
        radius="full"
        size="2"
        className="shrink-0"
      >
        {entry.locked ? (
          '未解锁'
        ) : backmatter ? (
          <>
            <span aria-hidden>{backmatter}</span>
            {entry.categoryZh}
          </>
        ) : (
          <span className="tabular-nums">Unit {entry.unitNumber}</span>
        )}
      </Badge>
      <div className="order-last min-w-0 basis-full [overflow-wrap:anywhere] sm:order-none sm:flex-1">
        <p className="text-text-primary text-base leading-snug font-bold">
          {entry.title}
        </p>
        {entry.titleZh && (
          <p className="text-text-secondary mt-0.5 text-sm">{entry.titleZh}</p>
        )}
        {hit.snippet && <SnippetHighlight text={hit.snippet.text} ranges={hit.snippet.ranges} />}
      </div>
      {badge && (
        <Badge color={badge.color} variant="soft" radius="full" className="shrink-0">
          {badge.label}
        </Badge>
      )}
      {!entry.locked && (
        <span className={`ml-auto shrink-0 ${accent.text}`} aria-hidden>
          <ArrowIcon size={18} />
        </span>
      )}
    </div>
  )

  if (entry.locked) {
    return (
      <StickerCard variant="soft" tone="paper" size="sm" radius="md" aria-disabled>
        {inner}
      </StickerCard>
    )
  }
  return (
    <StickerCard asChild interactive size="sm" elevation="sm" radius="md">
      <Link
        href={`/english/grammar/${entry.book}/${entry.unitNumber}`}
        className="no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        {inner}
      </Link>
    </StickerCard>
  )
}

/** 检索结果列表：按书划分区域（只展示有命中的书，顺序按 GRAMMAR_BOOKS 定义序） */
export default function GrammarSearchResults({
  hits,
  truncated,
  mastery,
}: {
  hits: GrammarSearchHit[]
  /** 命中数达到展示上限（提示缩小关键字） */
  truncated: boolean
  mastery: GrammarMasteryMap
}) {
  const byBook = new Map<GrammarBookId, GrammarSearchHit[]>()
  for (const hit of hits) {
    const list = byBook.get(hit.entry.book) ?? []
    list.push(hit)
    byBook.set(hit.entry.book, list)
  }
  return (
    <div className="flex flex-col gap-6">
      {Object.values(GRAMMAR_BOOKS).map((b) => {
        const results = byBook.get(b.id)
        if (!results) return null
        const accent = BOOK_ACCENTS[b.id]
        return (
          <section key={b.id} aria-labelledby={`grammar-results-${b.id}`}>
            <h2
              id={`grammar-results-${b.id}`}
              className={`mb-3 flex flex-wrap items-center gap-2 text-lg font-black ${accent.text}`}
            >
              <BookOpen aria-hidden size={22} />
              {b.labelZh}
              <Badge color={accent.color} variant="soft" radius="full">
                {results.length} 条
              </Badge>
            </h2>
            <div className="flex flex-col gap-3">
              {results.map((hit) => (
                <ResultCard
                  key={`${hit.entry.book}:${hit.entry.unitNumber}`}
                  hit={hit}
                  mastery={mastery}
                />
              ))}
            </div>
          </section>
        )
      })}
      {truncated && (
        <p className="text-text-secondary py-1 text-center text-sm font-bold">
          只显示前 {MAX_RESULTS} 条结果，试试更精确的关键词。
        </p>
      )}
    </div>
  )
}
