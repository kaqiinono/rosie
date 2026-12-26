'use client'

import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { ChevronRight } from 'lucide-react'
import AccountBar from './AccountBar'
import { StarHud } from '@rosie/rewards'
import { useAuth, useImmersive } from '@rosie/core'

function showsGlobalChrome(pathname: string): boolean {
  return pathname === '/'
}

export default function TopRightBar() {
  const pathname = usePathname()
  const { isImmersive } = useImmersive()
  const { user, loading } = useAuth()
  if (loading || isImmersive || !showsGlobalChrome(pathname)) return null

  return (
    <header
      aria-label="账号与奖励"
      className="border-kid-line sticky top-0 z-30 border-b-2 bg-white px-3.5 pt-[var(--page-safe-top,env(safe-area-inset-top))] max-[366px]:px-2.5 sm:px-5 print:hidden"
    >
      <div className="mx-auto flex min-h-14 max-w-[1040px] items-center justify-end gap-2 py-1.5 md:min-h-16 md:gap-3">
        <h1 className="mr-auto hidden shrink-0 items-center gap-2 text-xl font-black tracking-wide text-[#602319] md:flex">
          <Image src="/home-stickers/rosie-star.webp" alt="" width={46} height={38} unoptimized />
          炸弹乐园
        </h1>
        {user && <StarHud layout="home" endIcon={<ChevronRight size={16} aria-hidden className="shrink-0 text-amber-800" />} />}
        <AccountBar variant="home" />
      </div>
    </header>
  )
}
