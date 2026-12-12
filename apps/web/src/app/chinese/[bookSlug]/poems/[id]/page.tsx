'use client'
import { use } from 'react'
import Link from 'next/link'
import { getBookPoems, PoemRecite, useChineseContext } from '@rosie/chinese'
import { Button, Flex, Text } from '@rosie/ui/themes'

export default function PoemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { bookSlug, reviewHolds, isCharDataLoading, charDataError } = useChineseContext()
  const poem = getBookPoems(bookSlug, reviewHolds).find((item) => item.id === id)
  if (isCharDataLoading || charDataError) {
    return <Text>{charDataError ? '暂时无法读取审核状态，请稍后重试。' : '正在读取古诗…'}</Text>
  }
  return <Flex direction="column" gap="4" p="4">
    <Button asChild variant="soft"><Link href={`/chinese/${bookSlug}/poems`}>返回古诗列表</Link></Button>
    {poem ? <PoemRecite poem={poem} /> : <Text>这首古诗暂时无法练习。</Text>}
  </Flex>
}
