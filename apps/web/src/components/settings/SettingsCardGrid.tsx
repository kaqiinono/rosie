import Link from 'next/link'
import { StickerCard, type StickerCardTone } from '@rosie/ui'
import { SettingsArtwork, type SettingsArtworkName } from './SettingsArtwork'

export type SettingsLink = {
  href: string
  title: string
  description: string
  artwork: SettingsArtworkName
  tone: StickerCardTone
}

export default function SettingsCardGrid({
  links,
  variant = 'tiles',
}: {
  links: readonly SettingsLink[]
  variant?: 'tiles' | 'rows'
}) {
  const rows = variant === 'rows'
  return (
    <div className={rows ? 'grid gap-3 sm:grid-cols-3' : 'grid grid-cols-2 gap-2.5 sm:gap-4'}>
      {links.map(({ href, title, description, artwork, tone }) => (
        <StickerCard
          key={href}
          asChild
          interactive
          tone={tone}
          size="none"
          radius={rows ? 'lg' : 'md'}
          elevation="sm"
          className={
            rows
              ? 'group flex min-w-0 items-center gap-3 p-3.5 sm:flex-col sm:items-start sm:p-4'
              : 'group flex min-w-0 flex-col gap-1.5 p-3 sm:p-4'
          }
        >
          <Link
            href={href}
            className="no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
          >
            <span
              className={
                rows
                  ? 'grid size-14 shrink-0 place-items-center rounded-2xl bg-white'
                  : 'flex items-center justify-between gap-1'
              }
            >
              <SettingsArtwork
                name={artwork}
                size={rows ? 48 : 40}
                className="shrink-0 object-contain motion-safe:transition-transform motion-safe:group-hover:-rotate-6"
              />
              {!rows && (
                <span aria-hidden className="text-text-secondary text-lg leading-none">
                  ›
                </span>
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="text-text-primary block text-[15px] leading-tight font-black sm:text-base">
                {title}
              </span>
              <span className="text-text-secondary mt-1 block text-xs leading-relaxed">
                {description}
              </span>
            </span>
            {rows && (
              <span aria-hidden className="text-text-secondary shrink-0 text-lg sm:hidden">
                ›
              </span>
            )}
          </Link>
        </StickerCard>
      ))}
    </div>
  )
}
