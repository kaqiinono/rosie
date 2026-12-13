'use client'

import { Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { useAuth } from '@rosie/core'
import { LoadingOverlay, PageShell, StickerCard } from '@rosie/ui'
import { readingPassages } from '@rosie/english/utils/reading-data'
import { grades, readingTask } from '@rosie/english/writing/tasks'
import WritingRoom from '@rosie/english/writing/WritingRoom'

function WritingRoute() {
  const { user } = useAuth()
  const router = useRouter()
  const params = useSearchParams()
  const lesson = params.get('lesson')
  const sectionId = params.get('section')
  const library = params.get('panel') === 'library'
  const grade = grades.find(value => String(value) === params.get('grade'))
  const passage = sectionId && readingPassages.find(item =>
    (!lesson || item.key === lesson) &&
    item.learningSections?.some(section => section.type === 'writing' && section.id === sectionId),
  )
  const section = passage && passage.learningSections?.find(item => item.id === sectionId)
  const entry = passage && section && section.type === 'writing'
    ? readingTask(passage.key, section)
    : undefined

  if (!user) return <LoadingOverlay visible placement="content" />
  if ((sectionId || lesson) && !entry) {
    return (
      <PageShell title="作文" backHref="/english/writing">
        <StickerCard tone="warning">找不到这道题，请回到课文重新打开写作任务。</StickerCard>
      </PageShell>
    )
  }
  return (
    <WritingRoom
      key={user.id + '/' + (entry?.id ?? (library ? 'library' : 'today')) + '/' + (grade ?? '')}
      owner={user.id}
      entry={entry}
      initialGrade={grade}
      initialLibrary={library}
      onLeaveEntry={toLibrary => router.replace(
        toLibrary || !entry?.readingKey
          ? '/english/writing?panel=library'
          : '/english/words/reading/' + encodeURIComponent(entry.readingKey) + '?tab=writing',
      )}
    />
  )
}

export default function WritingPage() {
  return (
    <Suspense fallback={<LoadingOverlay visible placement="content" />}>
      <WritingRoute />
    </Suspense>
  )
}
