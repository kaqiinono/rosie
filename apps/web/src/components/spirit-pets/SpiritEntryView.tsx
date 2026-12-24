'use client'

import Link from 'next/link'
import type { MouseEvent, ReactNode } from 'react'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'

type SpiritEntryViewProps = {
  nick: string
  petName: string
  status: string
  description: string
  sprite: ReactNode
  progress?: { value: number; label: string; text: string }
  tomatoes?: number
  primaryLabel: string
  primaryHref?: string
  primaryHasDialog?: boolean
  onPrimaryClick?: (event: MouseEvent<HTMLButtonElement>) => void
  onSpriteClick: (event: MouseEvent<HTMLButtonElement>) => void
  spriteHasDialog?: boolean
  secondaryHref: string
  shop?: ReactNode
  daily?: ReactNode
  overlays?: ReactNode
}

export function SpiritEntryView({
  nick,
  petName,
  status,
  description,
  sprite,
  progress,
  tomatoes,
  primaryLabel,
  primaryHref,
  primaryHasDialog = false,
  onPrimaryClick,
  onSpriteClick,
  spriteHasDialog = false,
  secondaryHref,
  shop,
  daily,
  overlays,
}: SpiritEntryViewProps) {
  return (
    <StickerCard as="section" aria-label="灵宠伙伴" size="md" tone="mint" className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
        <Button type="button" variant="ghost" aria-label={`看看${nick}`}
          aria-haspopup={spriteHasDialog ? 'dialog' : undefined}
          style={{ width: 76, height: 76, padding: 0, margin: 0 }} onClick={onSpriteClick}>
          {sprite}
        </Button>
        <div className="grid min-w-0 flex-1 basis-40 gap-2">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <strong className="text-text-primary truncate text-lg font-black tracking-tight">{nick} · {petName}</strong>
            {tomatoes !== undefined && <Badge color="tomato">🍅 可用 {tomatoes}</Badge>}
            <Badge color="teal" size="2">{status}</Badge>
          </div>
          {progress ? (
            <>
              <Progress value={progress.value} aria-label={progress.label} />
              <span className="text-text-secondary text-xs leading-relaxed">{progress.text}</span>
            </>
          ) : (
            <p className="text-text-secondary text-sm leading-relaxed">{description}</p>
          )}
        </div>
        <div className="flex w-full shrink-0 items-center gap-2 sm:ml-auto sm:w-auto">
          {primaryHref ? (
            <Button asChild size="4" className="flex-1 sm:flex-none">
              <Link href={primaryHref}>{primaryLabel}</Link>
            </Button>
          ) : (
            <Button size="4" aria-haspopup={primaryHasDialog ? 'dialog' : undefined}
              className="flex-1 sm:flex-none" onClick={onPrimaryClick}>
              {primaryLabel}
            </Button>
          )}
          <Button size="4" asChild color="teal" variant="soft" className="flex-1 sm:flex-none">
            <Link href={secondaryHref} prefetch={false}>我的灵宠</Link>
          </Button>
        </div>
      </div>
      {shop}
      {daily && (
        <StickerCard variant="soft" tone="paper" size="sm" radius="md" className="w-full">
          {daily}
        </StickerCard>
      )}
      {overlays}
    </StickerCard>
  )
}
