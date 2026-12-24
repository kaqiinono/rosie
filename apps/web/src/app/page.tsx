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
  const profileName: unknown = user?.user_metadata?.username
  const emailName = user?.email?.split('@')[0]
  const username =
    (typeof profileName === 'string' && profileName.trim()) ||
    (emailName && emailName.charAt(0).toUpperCase() + emailName.slice(1)) ||
    'Rosie'

  return (
    <>
      <main className="bg-kid-paper relative z-1 min-h-screen px-3.5 pt-14 pb-16 sm:px-5 sm:pt-16 sm:pb-20">
        <div className="mx-auto flex max-w-[1040px] flex-col gap-4 sm:gap-5">
          <StickerCard
            as="header"
            tone="warning"
            size="none"
            elevation="lg"
            className="relative isolate flex min-h-[154px] items-center overflow-hidden px-4 py-4 sm:min-h-51 sm:px-8 lg:px-10"
          >
            <span
              aria-hidden
              className="pointer-events-none absolute -right-16 -bottom-32 -z-10 size-80 rounded-full bg-[#ffe8ad] sm:-right-10 sm:-bottom-59 sm:size-130"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute right-[10%] -bottom-23 -z-10 size-36 rounded-full bg-[#fed596] sm:right-[15%] sm:-bottom-35 sm:size-58"
            />
            <span
              aria-hidden
              className="pointer-events-none absolute right-[42%] bottom-4 -z-10 size-2 rounded-full bg-orange-200 sm:bottom-7 sm:size-3"
            />
            <div className="relative z-1 w-[58%] min-w-0 sm:w-[61%]">
              <h1 className="font-black tracking-tight text-[#602319]">
                <span className="block text-[13px] leading-snug font-bold wrap-anywhere text-[#824725] sm:text-base">
                  {username} 的
                </span>
                <span className="mt-0.5 block text-[clamp(28px,7.2vw,48px)] leading-[1.12]">
                  炸弹乐园
                </span>
              </h1>
              <p className="mt-2 text-xs leading-relaxed font-semibold text-[#72431f] sm:mt-3 sm:text-base">
                {greeting}
              </p>
            </div>
            <Image
              src={homeIllustrations.mascot}
              alt=""
              width={504}
              height={420}
              priority
              unoptimized
              className="pointer-events-none absolute right-1 bottom-0 h-[94%] w-[44%] object-contain object-right-bottom sm:right-[5%]"
            />
          </StickerCard>

          {user && (
            <StickerCard
              as="section"
              aria-label="今日计划"
              size="sm"
              elevation="sm"
            >
              <TodayPlanSummary />
            </StickerCard>
          )}

          {user && <SpiritEntry />}
          <HomeModuleMenu />
          <HomeStatsPanel />
        </div>
      </main>
      <AiFloatingAssistant panel={AiOverlayChatPanel} />
    </>
  )
}
