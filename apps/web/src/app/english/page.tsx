import Image from 'next/image'
import Link from 'next/link'
import { PageAccountRow, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { EnglishQuickLinkGrid } from '@rosie/english'
import EnglishStatsPanel from '@/components/EnglishStatsPanel'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'

export default function EnglishPage() {
  return (
    <main className="min-h-screen bg-[#fffaf1] px-3.5 pt-4 pb-8 sm:px-6 sm:pt-6 sm:pb-12">
      <div className="mx-auto flex max-w-[840px] flex-col gap-4 sm:gap-5">
        <PageAccountRow
          accountMenuIcon={
            <Image src="/icons/favicon-48.png" alt="" width={25} height={25} unoptimized />
          }
        >
          <Button asChild color="amber" variant="soft" radius="full" size="3">
            <Link href="/">返回首页</Link>
          </Button>
        </PageAccountRow>

        <StickerCard
          as="header"
          tone="mint"
          size="none"
          elevation="lg"
          className="relative isolate flex min-h-[155px] items-center overflow-hidden px-4 py-4 sm:min-h-[200px] sm:px-8 md:px-10"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-10 -bottom-25 -z-10 size-64 rounded-full bg-[#cbeed5] sm:-right-5 sm:-bottom-38 sm:size-96"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute right-[13%] -bottom-21 -z-10 size-31 rounded-full bg-[#aee3cb] sm:right-[15%] sm:-bottom-26 sm:size-48"
          />
          <div className="relative w-[58%] sm:w-[65%]">
            <h1 className="text-[clamp(24px,6.25vw,43px)] leading-[1.15] font-black tracking-tight text-emerald-950">
              英语探险乐园
            </h1>
            <p className="mt-2 max-w-[22em] text-[13px] leading-relaxed font-semibold text-emerald-900 sm:mt-3 sm:text-base">
              背单词、做练习、读课文，开启今天的英语冒险吧！
            </p>
          </div>
          <Image
            src="/english-adventure/rosie-reading.webp"
            alt=""
            width={360}
            height={360}
            priority
            unoptimized
            className="pointer-events-none absolute right-1 bottom-1 h-[94%] w-[43%] object-contain object-right-bottom sm:right-5 sm:bottom-1 md:right-8"
          />
        </StickerCard>

        <EnglishStatsPanel />
        <SpiritEntry subject="english" />
        <EnglishQuickLinkGrid />
      </div>
    </main>
  )
}
