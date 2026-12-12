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

const WIDTH_CLASS: Record<ChinesePageWidth, string> = {
  focused: 'max-w-2xl',
  standard: 'max-w-5xl',
  wide: 'max-w-[1280px]',
}

export function ChinesePageShell({
  children,
  width = 'standard',
  className = '',
}: ChinesePageShellProps) {
  return (
    <main
      className={`mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8 ${WIDTH_CLASS[width]} ${className}`}
    >
      {children}
    </main>
  )
}

export function ChineseHomeHero({
  title,
  eyebrow,
  children,
}: {
  title: string
  eyebrow?: string
  children: ReactNode
}) {
  return (
    <StickerCard
      as="header"
      tone="peach"
      size="none"
      elevation="lg"
      className="relative isolate flex min-h-[158px] items-center overflow-hidden px-4 py-4 sm:min-h-[205px] sm:px-8 md:px-10"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute -right-16 -bottom-27 -z-10 size-68 rounded-full bg-orange-100 sm:-right-11 sm:-bottom-38 sm:size-99"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute right-[16%] -bottom-24 -z-10 size-36 rounded-full bg-amber-100 sm:right-[19%] sm:-bottom-28 sm:size-53"
      />
      <div className="relative w-[56%] sm:w-[65%]">
        {eyebrow && (
          <p className="mb-1 text-sm font-bold text-orange-800 sm:mb-2 sm:text-base">{eyebrow}</p>
        )}
        <h1 className="text-text-primary text-[clamp(26px,6.5vw,45px)] leading-[1.15] font-black tracking-tight">
          {title}
        </h1>
        <div className="mt-2 sm:mt-3">{children}</div>
      </div>
      <Image
        src="/chinese-adventure/rosie-writing.webp"
        alt=""
        width={504}
        height={420}
        priority
        unoptimized
        className="pointer-events-none absolute right-1 bottom-0.5 h-[94%] w-[45%] object-contain object-right-bottom sm:right-5 md:right-8"
      />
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
