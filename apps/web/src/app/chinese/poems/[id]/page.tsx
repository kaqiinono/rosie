'use client'

import { use, useMemo } from 'react'
import Link from 'next/link'
import { PoemRecite, getBookPoems, useChineseContext } from '@rosie/chinese'
import { Button } from '@rosie/ui/themes'

export default function ChinesePoemDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = use(params)
  const { bookSlug, reviewHolds, isCharDataLoading, charDataError } = useChineseContext()
  const poem = useMemo(
    () => getBookPoems(bookSlug, reviewHolds).find((p) => p.id === id),
    [bookSlug, id, reviewHolds],
  )
  if (isCharDataLoading || charDataError) {
    return <p>{charDataError ? '暂时无法读取审核状态，请稍后重试。' : '正在读取古诗…'}</p>
  }

  if (!poem) {
    return (
      <div className="p-6 text-center">
        <p className="text-sm text-text-secondary">未找到该古诗</p>
        <Button asChild variant="ghost" color="violet" size="2" className="mt-2">
          <Link href={`/chinese/${bookSlug}/poems`}>返回列表</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="px-4 py-6">
      <Button asChild variant="soft" color="violet" size="1">
        <Link href={`/chinese/${bookSlug}/poems`}>← 古诗列表</Link>
      </Button>
      <div className="mt-4">
        <PoemRecite book={bookSlug} poem={poem} />
      </div>
    </div>
  )
}
