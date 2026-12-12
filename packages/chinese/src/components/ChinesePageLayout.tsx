import Image from 'next/image'
import type { ReactNode } from 'react'
import { StickerCard } from '@rosie/ui'

type ChinesePageWidth = 'focused' | 'standard' | 'wide'

type ChinesePageShellProps = {
  children: ReactNode
  width?: ChinesePageWidth
  className?: string
}

type ChinesePageHeaderProps = {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  eyebrow?: ReactNode
  className?: string
}

export function ChinesePageShell({
  children,
  width = 'standard',
  className = '',
}: ChinesePageShellProps) {
  return (
    <main data-cn-width={width} className={`py-6 sm:py-8 ${className}`}>
      {children}
    </main>
  )
}

const SECTION_STICKERS = {
  daily: '/english-adventure/plan.webp',
  chars: '/math-adventure/notes.webp',
  reading: '/english-adventure/reading.webp',
  poems: '/home-stickers/calligraphy.webp',
  accumulation: '/english-adventure/library.webp',
}

export function ChineseSectionHero({
  section, bookLabel, title, description, action,
}: {
  section: keyof typeof SECTION_STICKERS
  bookLabel?: string
  title: string
  description?: ReactNode
  action?: ReactNode
}) {
  return (
    <ChineseHomeHero title={title} eyebrow={bookLabel} section={section}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {description && <div className="text-sm leading-relaxed font-medium text-pretty text-text-secondary sm:text-base">{description}</div>}
        {action}
      </div>
    </ChineseHomeHero>
  )
}

export function ChineseHomeHero({
  title,
  eyebrow,
  section,
  children,
}: {
  title: string
  eyebrow?: string
  section?: keyof typeof SECTION_STICKERS
  children: ReactNode
}) {
  return (
    <StickerCard
      as="header"
      tone="peach"
      size="none"
      elevation="lg"
      className={`relative isolate flex items-center overflow-hidden px-4 py-4 sm:px-8 md:px-10 ${
        section ? 'min-h-32 sm:min-h-40' : 'min-h-[158px] sm:min-h-[205px]'
      }`}
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-16 -bottom-27 -z-10 size-68 rounded-full bg-orange-100 sm:-right-11 sm:-bottom-38 sm:size-99"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-[16%] -bottom-24 -z-10 size-36 rounded-full bg-amber-100 sm:right-[19%] sm:-bottom-28 sm:size-53"
      />
      <div className={section ? 'relative w-[60%] sm:w-[68%]' : 'relative w-[56%] sm:w-[65%]'}>
        {eyebrow && (
          <p className="mb-1 text-sm font-bold text-orange-800 sm:mb-2 sm:text-base">{eyebrow}</p>
        )}
        <h1 className={`text-text-primary leading-[1.15] font-black tracking-tight ${
          section ? 'text-2xl sm:text-4xl' : 'text-[clamp(26px,6.5vw,45px)]'
        }`}>
          {title}
        </h1>
        <div className="mt-2 sm:mt-3">{children}</div>
      </div>
      <div aria-hidden className={`pointer-events-none absolute right-1 bottom-0.5 h-[94%] sm:right-5 md:right-8 ${
        section ? 'w-[39%] max-w-48 sm:w-[30%] sm:max-w-60' : 'w-[45%]'
      }`}>
        <Image
          src={section === 'reading' ? '/english-adventure/rosie-reading.webp' : '/chinese-adventure/rosie-writing.webp'}
          alt=""
          width={504}
          height={420}
          priority
          unoptimized
          className={`ml-auto h-full object-contain object-right-bottom ${section ? 'w-[82%]' : 'w-full'}`}
        />
        {section && <Image src={SECTION_STICKERS[section]} alt="" width={80} height={80} unoptimized
          className="absolute bottom-[7%] left-0 w-[35%] max-w-20 -rotate-6 object-contain" />}
      </div>
    </StickerCard>
  )
}

export function ChineseHomeSectionTitle({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2
      id={id}
      className="text-text-primary mb-2.5 flex items-center gap-2 text-base font-black sm:text-lg"
    >
      <span aria-hidden className="h-4 w-1 shrink-0 rounded-full bg-orange-500" />
      {children}
    </h2>
  )
}

export function ChinesePageHeader({
  title,
  description,
  action,
  eyebrow,
  className = '',
}: ChinesePageHeaderProps) {
  return (
    <header
      className={`mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-start sm:justify-between ${className}`}
    >
      <div className="min-w-0">
        {eyebrow && (
          <p className="mb-1 text-xs font-extrabold tracking-wide text-orange-700">{eyebrow}</p>
        )}
        <h1 className="text-text-primary text-2xl leading-tight font-black sm:text-3xl">{title}</h1>
        {description && (
          <p className="text-text-secondary mt-1.5 max-w-2xl text-sm leading-6 font-medium sm:text-[15px]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="flex shrink-0 items-center">{action}</div>}
    </header>
  )
}

export type { ChinesePageHeaderProps, ChinesePageShellProps, ChinesePageWidth }
