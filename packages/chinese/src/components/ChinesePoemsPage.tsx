'use client'

import { useMemo } from 'react'
import { LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import { useChineseContext } from '../context/ChineseContext'
import { getBookPoems } from '../utils/chinese-book-content'
import { getChineseBook } from '../utils/chinese-books'
import { chineseRoute } from '../utils/chinese-routes'
import PoemList, { StudyHelpHint, type StudyHelpProps } from './poems/PoemList'
import { ChinesePageShell } from './ChinesePageLayout'

export default function ChinesePoemsPage({ onExplain }: StudyHelpProps) {
  const { bookSlug, reviewHolds, isCharDataLoading, charDataError } = useChineseContext()
  const poems = useMemo(() => getBookPoems(bookSlug, reviewHolds), [bookSlug, reviewHolds])
  const lessonCount = poems.filter(poem => poem.source === 'lesson').length
  const reciteCount = poems.filter(poem => poem.requiresRecite).length

  return (
    <ChinesePageShell width="wide" className="space-y-4 sm:space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="flex items-center gap-2.5 text-2xl font-black text-text-primary sm:text-3xl">
          古诗背诵
          <Badge color="orange" radius="full" size="2">{getChineseBook(bookSlug)?.label}</Badge>
        </h1>
        {!isCharDataLoading && !charDataError && poems.length > 0 && (
          <p className="flex items-center gap-3 text-sm font-bold text-text-secondary">
            课文 {lessonCount} 首 · 园地 {poems.length - lessonCount} 首
            {reciteCount > 0 && <Badge color="violet" radius="full" size="2">必背 {reciteCount} 首</Badge>}
          </p>
        )}
      </header>
      {charDataError ? (
        <StickerCard role="alert" tone="warning">暂时无法读取审核状态，请稍后重试。</StickerCard>
      ) : isCharDataLoading ? (
        <div className="relative min-h-64"><LoadingOverlay visible placement="content" /></div>
      ) : poems.length ? (
        <section className="space-y-3">
          <h2 className="sr-only">古诗目录</h2>
          {onExplain && <StudyHelpHint subject="诗句" />}
          <PoemList poems={poems} bookSlug={bookSlug} basePath={chineseRoute(bookSlug, 'poems')} onExplain={onExplain} />
        </section>
      ) : (
        <StickerCard role="status">本册暂时没有可练习的古诗。</StickerCard>
      )}
    </ChinesePageShell>
  )
}
