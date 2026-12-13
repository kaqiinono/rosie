'use client'

import Link from 'next/link'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import type { ReadingWritingSection } from '../../utils/reading-data'

export default function GuidedWriting({
  section, lessonKey,
}: { section: ReadingWritingSection; lessonKey?: string }) {
  const params = new URLSearchParams({ section: section.id })
  if (lessonKey) params.set('lesson', lessonKey)
  return (
    <StickerCard tone="peach" variant="soft" className="space-y-3">
      <p lang="en" className="text-base leading-relaxed font-semibold text-orange-950">
        {section.prompt}
      </p>
      <p className="text-text-secondary text-sm">在作文本里看构思问题、词句和范文。写过的草稿可以接着写。</p>
      <Button asChild size="3" color="green">
        <Link href={`/english/writing?${params}`}>
          <LearningIcon name="learn" />打开作文本
        </Link>
      </Button>
    </StickerCard>
  )
}
