import Image from 'next/image'
import Link from 'next/link'
import { StickerCard, type StickerCardTone } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import type { ComponentProps } from 'react'

const style = {
  sky: {
    tone: 'sky',
    ink: 'text-sky-950',
    bubble: 'bg-sky-100',
    badge: 'blue',
  },
  rose: {
    tone: 'danger',
    ink: 'text-rose-950',
    bubble: 'bg-rose-100',
    badge: 'ruby',
  },
  violet: {
    tone: 'violet',
    ink: 'text-violet-950',
    bubble: 'bg-violet-100',
    badge: 'violet',
  },
  amber: {
    tone: 'warning',
    ink: 'text-amber-950',
    bubble: 'bg-amber-100',
    badge: 'amber',
  },
  mint: {
    tone: 'mint',
    ink: 'text-emerald-950',
    bubble: 'bg-green-100',
    badge: 'green',
  },
  peach: {
    tone: 'peach',
    ink: 'text-orange-950',
    bubble: 'bg-orange-100',
    badge: 'orange',
  },
} as const satisfies Record<
  string,
  {
    tone: StickerCardTone
    ink: string
    bubble: string
    badge: ComponentProps<typeof Badge>['color']
  }
>

type MathToolCardProps = {
  href: string
  label: string
  description: string
  illustration: string
  color: keyof typeof style
  badge?: string
}

export default function MathToolCard({
  href,
  label,
  description,
  illustration,
  color,
  badge,
}: MathToolCardProps) {
  const theme = style[color]

  return (
    <StickerCard
      asChild
      interactive
      tone={theme.tone}
      radius="md"
      elevation="sm"
      size="none"
      className="group relative isolate flex min-h-[112px] min-w-0 flex-col justify-end overflow-hidden px-3 pb-2.5 sm:min-h-29 sm:px-4 sm:pb-3"
    >
      <Link
        href={href}
        className="no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
      >
        <span
          aria-hidden
          className={`pointer-events-none absolute -top-9 -right-6 -z-10 size-28 rounded-full ${theme.bubble}`}
        />
        <Image
          src={illustration}
          alt=""
          width={64}
          height={64}
          unoptimized
          className="motion-safe:ease-spring pointer-events-none absolute top-1 right-1.5 size-14 object-contain motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:rotate-6 sm:right-3 sm:size-16"
        />
        <span
          className={`relative block text-[16px] leading-tight font-black sm:text-lg ${theme.ink}`}
        >
          {label}
        </span>
        <span className="text-text-secondary relative mt-0.5 block text-[11px] leading-snug font-semibold sm:text-xs">
          {description}
        </span>
        {badge && (
          <span className="absolute top-2.5 left-3 sm:left-4">
            <Badge radius="full" variant="soft" color={theme.badge}>
              {badge}
            </Badge>
          </span>
        )}
      </Link>
    </StickerCard>
  )
}
