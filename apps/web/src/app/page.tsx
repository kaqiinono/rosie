'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import AiFloatingAssistant from '@rosie/ai/floating-assistant'
import { StickerCard } from '@rosie/ui'
import { Spinner } from '@rosie/ui/themes'
import { useAuth } from '@rosie/core'
import { useGreeting } from '@/hooks/useGreeting'
import HomeStatsPanel from '@/components/HomeStatsPanel'
import HomeModuleMenu from '@/components/home/HomeModuleMenu'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'
import { homeIllustrations } from '@/components/home/homeIllustrations'

const AiOverlayChatPanel = dynamic(
  () =>
    import('@/components/AiEmbeddedChatPanel').then(
      (module) => module.AiOverlayChatPanel,
    ),
  {
    loading: () => (
      <p role="status" className="text-text-muted p-4 text-sm">
        正在加载对话…
      </p>
    ),
  },
)

const TodayPlanSummary = dynamic(
  () => import('@/components/today/TodayPlanSummary'),
  {
    ssr: false,
    loading: () => (
      <div
        className="text-text-secondary flex min-h-48 items-center justify-center gap-2 text-sm sm:min-h-27"
        role="status"
      >
        <Spinner />
        正在加载今日计划…
      </div>
    ),
  },
)

export default function HomePage() {
  const greeting = useGreeting()
  const { user } = useAuth()
  return (
    <>
      <main className="bg-kid-paper relative z-1 min-h-screen px-3.5 pt-3 pb-16 max-[366px]:px-2.5 sm:px-5 sm:pb-20">
        <div className="mx-auto flex max-w-[1040px] flex-col gap-3.5 md:gap-5">
          <StickerCard
            as="header"
            tone="warning"
            size="none"
            elevation="sm"
            className="relative isolate flex min-h-[88px] items-center overflow-hidden px-4 py-3 md:hidden"
          >
            <span aria-hidden className="pointer-events-none absolute -right-14 -bottom-32 -z-10 size-52 rounded-full bg-[#ffe8ad]" />
            <span aria-hidden className="pointer-events-none absolute right-[12%] -bottom-24 -z-10 size-32 rounded-full bg-[#fed596]" />
            <div className="min-w-0 max-w-[66%]">
              <h1 className="text-[26px] leading-tight font-black tracking-wide text-[#602319]">炸弹乐园</h1>
              <p className="mt-1 text-[13px] leading-snug font-semibold text-[#72431f]">{greeting}</p>
            </div>
            <Image
              src={homeIllustrations.mascot}
              alt=""
              width={504}
              height={420}
              priority
              unoptimized
              className="pointer-events-none absolute right-[4%] bottom-0 h-[96%] w-[32%] object-contain object-right-bottom"
            />
          </StickerCard>

          {user && (
            <div className="grid min-w-0 grid-cols-1 gap-3.5 md:gap-5 lg:has-[[data-short-plan]>:last-child:nth-child(-n+2)]:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)]">
              <section aria-label="今日计划" className="min-w-0"><TodayPlanSummary /></section>
              <SpiritEntry />
            </div>
          )}
          <HomeModuleMenu />
          <HomeStatsPanel />
        </div>
      </main>
      <AiFloatingAssistant panel={AiOverlayChatPanel} />
    </>
  )
}
