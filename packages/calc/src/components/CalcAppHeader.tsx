'use client'

import Image from 'next/image'
import Link from 'next/link'

interface Props {
  title?: string
  backHref?: string
  backLabel?: string
  /** When set, renders a button instead of Link (e.g. flush cloud then navigate). */
  onBack?: () => void
  rightExtra?: React.ReactNode
  appearance?: 'default' | 'settings'
}

export default function CalcAppHeader({
  title = '闪电速算王',
  backHref = '/',
  backLabel = '首页',
  onBack,
  rightExtra,
  appearance = 'default',
}: Props) {
  const settings = appearance === 'settings'
  const backClassName =
    'flex h-9 items-center gap-1.5 rounded-full px-3 text-violet-300 transition-all hover:text-white'
  const backStyle = {
    background: 'rgba(139,92,246,0.15)',
    border: '1px solid rgba(139,92,246,0.25)',
  }

  return (
    <header
      className="sticky top-0 z-30"
      style={{
        background: settings ? '#17152d' : 'rgb(10,9,30)',
        borderBottom: '1px solid rgba(139,92,246,0.18)',
        boxShadow: '0 3px 0 rgba(139,92,246,.3)',
      }}
    >
      <div
        className={`mx-auto flex h-14 items-center px-4 ${settings ? 'max-w-[720px] gap-2' : 'max-w-[640px] gap-3'}`}
      >
        {onBack ? (
          <button type="button" onClick={onBack} className={backClassName} style={backStyle}>
            <span className="text-[14px] leading-none font-bold">←</span>
            <span className="hidden text-[12px] font-bold sm:inline">{backLabel}</span>
          </button>
        ) : (
          <Link
            href={backHref}
            aria-label={settings ? `返回${backLabel}` : undefined}
            className={`${backClassName} no-underline`}
            style={backStyle}
          >
            <span className="text-[14px] leading-none font-bold">←</span>
            <span className="hidden text-[12px] font-bold sm:inline">{backLabel}</span>
          </Link>
        )}

        <div className="flex min-w-0 flex-1 items-center gap-2">
          {settings ? (
            <Image
              src="/home-stickers/calculator.webp"
              alt=""
              width={28}
              height={28}
              unoptimized
              className="hidden shrink-0 min-[365px]:block"
            />
          ) : (
            <span className="inline-block text-xl">🧮</span>
          )}
          {settings ? (
            <h1 className="min-w-0 text-sm leading-tight font-black text-violet-50 sm:text-base">
              {title}
            </h1>
          ) : (
            <div
              className="font-fredoka truncate text-[17px] leading-tight font-extrabold tracking-tight"
              style={{
                background: '#c4b5fd',
                WebkitBackgroundClip: 'text',
                WebkitTextFillColor: 'transparent',
              }}
            >
              {title}
            </div>
          )}
        </div>
        {rightExtra}
      </div>
    </header>
  )
}
