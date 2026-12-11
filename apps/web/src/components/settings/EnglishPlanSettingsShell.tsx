import Link from 'next/link'
import type { ReactNode } from 'react'
import { ArrowIcon, DarkScope } from '@rosie/ui'
import { IconButton } from '@rosie/ui/themes'
import { SettingsArtwork } from './SettingsArtwork'

export default function EnglishPlanSettingsShell({
  title,
  backHref,
  backLabel,
  wide = false,
  children,
}: {
  title: string
  backHref: string
  backLabel: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <DarkScope>
      <div className="font-nunito min-h-screen bg-[var(--wm-bg)] text-[15px] text-[var(--wm-text)]">
        {/* visual-ok: 英语计划复用已有深色页头布局 */}
        <header className="sticky top-0 z-30 border-b border-violet-300/25 bg-[#17172e]">
          <div
            className={`mx-auto flex min-h-14 items-center gap-2.5 px-4 py-2 ${wide ? 'max-w-[1200px]' : 'max-w-[800px]'}`}
          >
            <IconButton asChild variant="soft" color="violet" size="3">
              <Link href={backHref} aria-label={backLabel}>
                <span aria-hidden>
                  <ArrowIcon size={17} className="rotate-180" />
                </span>
              </Link>
            </IconButton>
            <SettingsArtwork name="english" size={30} className="shrink-0" />
            <h1 className="min-w-0 text-base leading-tight font-black text-violet-50">{title}</h1>
          </div>
        </header>
        {children}
      </div>
    </DarkScope>
  )
}
