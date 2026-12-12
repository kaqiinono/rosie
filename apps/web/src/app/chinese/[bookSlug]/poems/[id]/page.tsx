'use client'
import { use } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { ChinesePageShell, chineseRoute, getBookPoems, PoemList, PoemRecite, useChineseContext } from '@rosie/chinese'
import { ArrowIcon, LearningIcon, LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { useChineseStudyHelp } from '@/components/ChineseStudyHelp'

export default function PoemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  // Homework and direct recitation links use the bare path. Only study mode may show the poem.
  const studying = useSearchParams().get('view') === 'study'
  const { onExplain, dialog } = useChineseStudyHelp()
  const { bookSlug, reviewHolds, isCharDataLoading, charDataError } = useChineseContext()
  const poem = getBookPoems(bookSlug, reviewHolds).find((item) => item.id === id)
  return (
    <ChinesePageShell width={studying ? 'standard' : 'wide'} className={studying ? 'max-md:py-3' : 'max-md:py-3 md:py-4'}>
      <div className="space-y-3">
        <div className={studying ? 'flex flex-wrap items-center justify-between gap-2' :
          'mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-2 sm:grid sm:grid-cols-[1fr_auto_1fr]'}>
          <Button asChild variant={studying ? 'surface' : 'soft'} color="orange" className="min-h-11 justify-self-start">
            <Link href={`/chinese/${bookSlug}/poems`} aria-label="返回古诗列表">
              <ArrowIcon size={16} className="rotate-180" /> 古诗列表
            </Link>
          </Button>
          {!studying && (
            <h1 className="flex items-center gap-2 text-2xl font-black text-violet-950 max-sm:sr-only">
              <LearningIcon name="learn" size={28} />
              {poem && <span className="sr-only">《{poem.title}》</span>}古诗默写
            </h1>
          )}
          {!isCharDataLoading && !charDataError && poem && (
            <Badge color="violet" radius="full" size={studying ? '2' : '3'} className="justify-self-end">
              第 {poem.unit} 单元 · {poem.source === 'garden' ? '语文园地' : '课文'}
            </Badge>
          )}
        </div>
        {charDataError ? (
          <StickerCard role="alert" tone="warning">暂时无法读取审核状态，请稍后重试。</StickerCard>
        ) : isCharDataLoading ? (
          <div className="relative min-h-64"><LoadingOverlay visible placement="content" /></div>
        ) : poem && studying ? (
          <>
            <PoemList detail poems={[poem]} bookSlug={bookSlug} basePath={chineseRoute(bookSlug, 'poems')} onExplain={onExplain} />
            {dialog}
          </>
        ) : poem ? (
          <PoemRecite book={bookSlug} poem={poem} />
        ) : (
          <StickerCard role="status">这首古诗暂时无法练习。</StickerCard>
        )}
      </div>
    </ChinesePageShell>
  )
}
