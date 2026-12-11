import Image from 'next/image'
import Link from 'next/link'
import clsx from 'clsx'
import { StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import type { ComponentProps } from 'react'

const PALETTE = {
  peach: { tone: 'peach', badge: 'orange', circle: 'bg-orange-100', title: 'text-orange-950' },
  violet: { tone: 'violet', badge: 'violet', circle: 'bg-violet-100', title: 'text-violet-950' },
  sky: { tone: 'sky', badge: 'blue', circle: 'bg-sky-100', title: 'text-sky-950' },
  mint: { tone: 'mint', badge: 'green', circle: 'bg-green-100', title: 'text-green-950' },
  rose: { tone: 'danger', badge: 'ruby', circle: 'bg-red-100', title: 'text-red-950' },
  gold: { tone: 'warning', badge: 'amber', circle: 'bg-amber-100', title: 'text-amber-950' },
} as const satisfies Record<
  string,
  {
    tone: ComponentProps<typeof StickerCard>['tone']
    badge: ComponentProps<typeof Badge>['color']
    circle: string
    title: string
  }
>

export type EnglishQuickLinkCardProps = {
  href: string
  illustration: string
  label: string
  description: string
  color: keyof typeof PALETTE
  wide?: boolean
  badge?: string
  badgeLabel?: string
}

export default function EnglishQuickLinkCard({
  href,
  illustration,
  label,
  description,
  color,
  wide = false,
  badge,
  badgeLabel,
}: EnglishQuickLinkCardProps) {
  const palette = PALETTE[color]

  return (
    <StickerCard
      asChild
      interactive
      tone={palette.tone}
      size="none"
      elevation="sm"
      className={clsx(
        'group relative isolate flex min-w-0 flex-col justify-end overflow-hidden px-3.5 pb-3 sm:px-4 sm:pb-3.5',
        wide ? 'col-span-2 min-h-24 md:min-h-32' : 'min-h-[116px] sm:min-h-32',
      )}
    >
      <Link
        href={href}
        className="no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        <span
          aria-hidden
          className={clsx(
            'pointer-events-none absolute -z-10 rounded-full',
            palette.circle,
            wide
              ? '-top-13 -right-5 size-43 md:-top-10 md:right-0 md:size-48'
              : '-top-10 -right-6 size-31',
          )}
        />
        <Image
          src={illustration}
          alt=""
          width={wide ? 96 : 72}
          height={wide ? 96 : 72}
          unoptimized
          className={clsx(
            'pointer-events-none absolute object-contain transition-transform duration-200 ease-spring motion-safe:group-hover:rotate-6 motion-reduce:transition-none',
            wide
              ? 'top-1/2 right-[8%] size-[86px] -translate-y-1/2 md:size-25'
              : 'top-1.5 right-2.5 size-15 sm:right-3 sm:size-17',
          )}
        />
        {badge && (
          <div className="absolute top-3 left-3.5 sm:left-4">
            <Badge color={palette.badge} radius="full" variant="soft">
              <span className="tabular-nums">{badge}</span>
              {badgeLabel && <span className="sr-only">{badgeLabel}</span>}
            </Badge>
          </div>
        )}
        <span className={clsx('relative grid gap-0.5', wide && 'max-w-[65%]')}>
          <span className={clsx('text-lg leading-tight font-black sm:text-xl', palette.title)}>
            {label}
          </span>
          <span className="text-text-secondary text-[12px] leading-snug font-semibold">
            {description}
          </span>
        </span>
      </Link>
    </StickerCard>
  )
}
