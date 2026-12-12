'use client'

import Image from 'next/image'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Check, Ellipsis, Pause, Play, StickerCard } from '@rosie/ui'
import { Badge, Button, DropdownMenu, IconButton, Progress, Spinner } from '@rosie/ui/themes'
import { getChineseBook, type ChineseBookSlug } from '../../utils/chinese-books'

type Props = {
  title: string
  book: ChineseBookSlug
  status: 'active' | 'paused' | 'completed'
  children: ReactNode
  progress: { completed: number; total: number; unit: '题' | '关' } | null
  progressLoading: boolean
  practiceHref: string | null
  editHref?: string
  busy: boolean
  changing: boolean
  onToggle: () => void
  onArchive: () => void
}

export default function ChinesePlanCard({
  title, book, status, children, progress, progressLoading, practiceHref, editHref,
  busy, changing, onToggle, onArchive,
}: Props) {
  const active = status === 'active'
  const statusLabel = active ? '已启用' : status === 'completed' ? '已完成' : '已暂停'
  const progressLabel = progress?.unit === '关' ? '已通关' : '本轮已练'

  return (
    <StickerCard as="article" tone={active ? 'peach' : 'white'} elevation={active ? 'md' : 'sm'} className="flex min-w-0 flex-col gap-4">
      <div className="flex items-start gap-3">
        <StickerCard variant="soft" tone={active ? 'white' : 'peach'} size="none" radius="md" className="grid size-14 shrink-0 place-items-center sm:size-16">
          <Image src={`/chinese-adventure/${book}.webp`} alt="" width={52} height={52} unoptimized className="size-12 object-contain sm:size-14" />
        </StickerCard>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge radius="full" variant="soft" color="orange">{getChineseBook(book)?.label ?? book}</Badge>
            <Badge radius="full" variant={active ? 'solid' : 'soft'} color={active ? 'jade' : status === 'completed' ? 'sky' : 'gray'}>
              {active && <Check size={12} aria-hidden="true" />}{statusLabel}
            </Badge>
          </div>
          <h3 className="mt-1.5 break-words text-lg leading-snug font-black text-text-primary">{title}</h3>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            <IconButton aria-label={`${title}的更多操作`} color="gray" size="2" variant="soft" disabled={busy}>
              <Ellipsis size={18} aria-hidden="true" />
            </IconButton>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            {editHref && <DropdownMenu.Item asChild><Link href={editHref}>编辑计划</Link></DropdownMenu.Item>}
            <DropdownMenu.Item color="red" onSelect={onArchive}>归档计划</DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>

      <div className="grow space-y-1.5 text-sm leading-relaxed text-text-secondary">{children}</div>

      <StickerCard variant="soft" tone={active ? 'white' : 'peach'} size="sm" radius="md" className="min-h-16">
        {progress ? (
          <div className="grid gap-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 text-sm">
              <span className="font-semibold text-text-secondary">{progressLabel}</span>
              <span className="font-black tabular-nums text-orange-900">
                {progress.completed} / {progress.total} {progress.unit}
              </span>
            </div>
            <Progress value={progress.total ? progress.completed / progress.total * 100 : 0}
              aria-label={`${title} ${progressLabel} ${progress.completed} / ${progress.total} ${progress.unit}`}
              color={progress.total > 0 && progress.completed >= progress.total ? 'jade' : 'orange'} size="2" radius="full" />
          </div>
        ) : (
          <p className="flex items-center gap-2 text-sm text-text-secondary" role={progressLoading ? 'status' : undefined}>
            {progressLoading && <Spinner size="1" />}
            {progressLoading ? '正在读取进度…' : '暂时无法读取进度'}
          </p>
        )}
      </StickerCard>

      <div className="flex flex-wrap items-center gap-2">
        {practiceHref ? (
          <Button asChild size="3" color="orange" variant="solid">
            <Link href={practiceHref}><Play size={16} aria-hidden="true" />练习</Link>
          </Button>
        ) : (
          <Button size="3" color="orange" variant="solid" disabled>
            <Play size={16} aria-hidden="true" />练习
          </Button>
        )}
        {status !== 'completed' && (
          <Button size="3" color={active ? 'gray' : 'orange'} variant="soft" loading={changing} disabled={busy} onClick={onToggle}>
            {active ? <Pause size={16} aria-hidden="true" /> : <Check size={16} aria-hidden="true" />}
            {active ? '暂停' : '启用'}
          </Button>
        )}
      </div>
    </StickerCard>
  )
}
