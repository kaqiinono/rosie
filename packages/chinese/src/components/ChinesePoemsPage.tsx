'use client'

import { useMemo } from 'react'
import { useChineseContext } from '../context/ChineseContext'
import { getBookPoems } from '../utils/chinese-book-content'
import { chineseRoute } from '../utils/chinese-routes'
import PoemList from './poems/PoemList'
import { ChinesePageHeader, ChinesePageShell } from './ChinesePageLayout'

export default function ChinesePoemsPage() {
  const { bookSlug, reviewHolds, isCharDataLoading, charDataError } = useChineseContext()
  const poems = useMemo(() => getBookPoems(bookSlug, reviewHolds), [bookSlug, reviewHolds])

  return (
    <ChinesePageShell width="wide">
      <ChinesePageHeader title="古诗背诵" description="课文古诗 · 园地古诗" />
      <div>
        {isCharDataLoading || charDataError
          ? <p>{charDataError ? '暂时无法读取审核状态，请稍后重试。' : '正在读取古诗…'}</p>
          : poems.length ? <PoemList poems={poems} basePath={chineseRoute(bookSlug, 'poems')} />
            : <p>本册暂时没有可练习的古诗。</p>}
      </div>
    </ChinesePageShell>
  )
}
