'use client'

import Link from 'next/link'
import type { MouseEvent, ReactNode } from 'react'
import { ChevronRight, StickerCard } from '@rosie/ui'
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
  touchable?: boolean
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
  touchable = false,
  daily,
  overlays,
}: SpiritEntryViewProps) {
  const home = !!daily
  const info = (
    <>
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        <strong className={home ? 'text-text-primary text-lg font-black tracking-tight wrap-anywhere'
          : 'text-text-primary truncate text-lg font-black tracking-tight'}>{nick} · {petName}</strong>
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
    </>
  )
  const size = home ? '3' : '4'
  const primary = primaryHref ? (
    <Button asChild size={size} className={home ? undefined : 'flex-1 sm:flex-none'}>
      <Link href={primaryHref}>{primaryLabel}</Link>
    </Button>
  ) : (
    <Button size={size} aria-haspopup={primaryHasDialog ? 'dialog' : undefined}
      className={home ? undefined : 'flex-1 sm:flex-none'} onClick={onPrimaryClick}>
      {primaryLabel}
    </Button>
  )

  if (home) return (
    <div className="grid min-w-0 gap-3 md:grid-cols-[1.35fr_1fr] md:gap-4">
      <StickerCard as="section" aria-label="灵宠伙伴" size="sm" tone="mint" elevation="sm"
        className="grid min-w-0 grid-cols-[min(31%,7rem)_minmax(0,1fr)] items-center gap-2 sm:gap-4">
        <Button type="button" variant="ghost" color="teal" size="1" m="0"
          aria-label={touchable ? `摸摸${nick}` : `看看${nick}`}
          aria-haspopup={spriteHasDialog ? 'dialog' : undefined}
          className="h-auto w-full" onClick={onSpriteClick}>
          <span className="grid w-full min-w-0 grid-cols-1 justify-items-center gap-1">
            {sprite}
            {touchable && <span className="text-xs">摸摸它</span>}
          </span>
        </Button>
        <div className="grid min-w-0 gap-1.5">
          {info}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:gap-x-4">
            {primary}
            <Link href={secondaryHref} prefetch={false}
              className="inline-flex min-h-11 items-center text-sm font-bold text-teal-800">
              我的灵宠<ChevronRight aria-hidden size={14} />
            </Link>
          </div>
        </div>
      </StickerCard>
      {daily}
      {overlays}
    </div>
  )

  return (
    <StickerCard as="section" aria-label="灵宠伙伴" size="md" tone="mint" className="flex min-w-0 flex-col gap-3">
      <div className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-4">
        <Button type="button" variant="ghost" aria-label={`看看${nick}`}
          aria-haspopup={spriteHasDialog ? 'dialog' : undefined}
          style={{ width: 76, height: 76, padding: 0, margin: 0 }} onClick={onSpriteClick}>
          {sprite}
        </Button>
        <div className="grid min-w-0 flex-1 basis-40 gap-2">{info}</div>
        <div className="flex w-full shrink-0 items-center gap-2 sm:ml-auto sm:w-auto">
          {primary}
          <Button size="4" asChild color="teal" variant="soft" className="flex-1 sm:flex-none">
            <Link href={secondaryHref} prefetch={false}>我的灵宠</Link>
          </Button>
        </div>
      </div>
      {overlays}
    </StickerCard>
  )
}

export function HomeChallenge({ href, nick, sprite, summary, action }: {
  href: string
  nick: string
  sprite: ReactNode
  summary: string
  action: string
}) {
  return (
    <StickerCard asChild interactive tone="warning" size="none" elevation="sm"
      className="@container flex min-w-0 items-center gap-2 px-3 py-2">
      <Link href={href} className="text-amber-950">
        <span className="flex w-12 shrink-0 @min-[18rem]:w-16 @min-[23rem]:w-20">{sprite}</span>
        <span className="grid min-w-0 flex-1 gap-1">
          <strong className="font-black wrap-anywhere">{nick}的每日挑战</strong>
          <span className="text-xs leading-relaxed text-amber-900 sm:text-sm">{summary}</span>
        </span>
        <span className="inline-flex shrink-0 items-center text-sm font-bold text-amber-900">
          {action}<ChevronRight aria-hidden size={15} />
        </span>
      </Link>
    </StickerCard>
  )
}
