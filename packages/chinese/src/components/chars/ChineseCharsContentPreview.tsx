'use client'

import type { LessonContentBlock } from '../../utils/chinese-chars-session-helpers'
import { StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'

interface ChineseCharsContentPreviewProps {
  blocks: LessonContentBlock[]
}

type ContentRowProps = {
  label: string
  color: 'sky' | 'ruby' | 'teal' | 'violet'
  children: React.ReactNode
}

function ContentRow({ label, color, children }: ContentRowProps) {
  return (
    <div className="flex min-w-0 items-baseline gap-2">
      <Badge color={color} highContrast radius="full" className="shrink-0">{label}</Badge>
      <div className="flex min-w-0 flex-1 flex-wrap gap-x-2 gap-y-1">{children}</div>
    </div>
  )
}

function CharItem({ ch, className }: { ch: string; className: string }) {
  return (
    <span className={`text-lg leading-snug font-bold ${className}`}>{ch}</span>
  )
}

function TextItem({ text, className }: { text: string; className: string }) {
  return (
    <span className={`text-sm leading-relaxed font-semibold ${className}`}>{text}</span>
  )
}

function LessonBlock({ block }: { block: LessonContentBlock }) {
  const hasContent =
    block.recognize.length > 0 ||
    block.write.length > 0 ||
    block.phrases.length > 0 ||
    block.pinyinWriteWords.length > 0 ||
    block.poems.length > 0 ||
    block.accumulationLabels.length > 0

  return (
    <StickerCard as="section" elevation="sm">
      <header className="mb-3 space-y-2 border-b border-kid-line pb-3">
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-text-secondary">
          <Badge color="orange" radius="full">
            第 {block.unit} 单元{block.unitLessonNo != null && ` · 第 ${block.unitLessonNo} 课`}
          </Badge>
          {block.bookLessonNo !== null && <span>全册第 {block.bookLessonNo} 课</span>}
          {block.hasPassage && <Badge color="gray" radius="full" className="ml-auto" title="含课文原文">课文</Badge>}
        </div>
        <h3 className="text-lg leading-snug font-black text-text-primary">{block.lessonTitle}</h3>
      </header>

      {hasContent ? (
        <div className="space-y-2.5">
          {block.recognize.length > 0 && (
            <ContentRow label="会认" color="sky">
              {block.recognize.map((ch) => (
                <CharItem key={`r-${ch}`} ch={ch} className="text-sky-800" />
              ))}
            </ContentRow>
          )}

          {block.write.length > 0 && (
            <ContentRow label="会写" color="ruby">
              {block.write.map((ch) => (
                <CharItem key={`w-${ch}`} ch={ch} className="text-rose-800" />
              ))}
            </ContentRow>
          )}

          {block.phrases.length > 0 && (
            <ContentRow label="词语" color="teal">
              {block.phrases.map((p) => (
                <TextItem key={p} text={p} className="text-teal-800" />
              ))}
            </ContentRow>
          )}

          {block.pinyinWriteWords.length > 0 && (
            <ContentRow label="写词" color="teal">
              {block.pinyinWriteWords.map((w) => (
                <TextItem key={w} text={w} className="text-teal-800" />
              ))}
            </ContentRow>
          )}

          {block.poems.length > 0 && (
            <ContentRow label="古诗" color="violet">
              {block.poems.map((poem) => (
                <TextItem key={poem.id} text={poem.title} className="text-violet-800" />
              ))}
            </ContentRow>
          )}

          {block.accumulationLabels.length > 0 && (
            <ContentRow label="积累" color="teal">
              {block.accumulationLabels.map((label) => (
                <TextItem key={label} text={label} className="text-teal-800" />
              ))}
            </ContentRow>
          )}
        </div>
      ) : (
        <p className="text-sm font-medium text-text-secondary">暂无生字与拓展内容</p>
      )}
    </StickerCard>
  )
}

export default function ChineseCharsContentPreview({ blocks }: ChineseCharsContentPreviewProps) {
  if (blocks.length === 0) {
    return (
      <p className="text-text-muted py-6 text-center text-sm">
        请选择单元或课文，下方将显示对应的学习内容
      </p>
    )
  }

  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-3 sm:gap-4">
      {blocks.map((block) => (
        <LessonBlock key={block.lessonKey} block={block} />
      ))}
    </div>
  )
}
