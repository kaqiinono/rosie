'use client'

import Image from 'next/image'
import { NavigationLink, StickerCard, type StickerCardTone } from '@rosie/ui'
import { Badge, Progress, Spinner } from '@rosie/ui/themes'
import type { ComponentProps } from 'react'
import { mathLandingArt } from './mathLandingArt'

type GradeCardProps = {
  grade: number
  label: string
  lessonCount: number
  summary: string
  totalProblems: number
  practicedProblems: number
  isLoading?: boolean
}

type GradeTheme = {
  illustration: string
  tone: StickerCardTone
  color: ComponentProps<typeof Progress>['color']
  bubble: string
  ink: string
}

const starterTheme: GradeTheme = {
  illustration: mathLandingArt.blocks,
  tone: 'sky',
  color: 'blue',
  bubble: 'bg-sky-100',
  ink: 'text-sky-950',
}

const gradeThemes: Record<number, GradeTheme> = {
  1: starterTheme,
  2: {
    illustration: mathLandingArt.rocket,
    tone: 'violet',
    color: 'violet',
    bubble: 'bg-violet-100',
    ink: 'text-violet-950',
  },
  3: {
    illustration: mathLandingArt.trophy,
    tone: 'warning',
    color: 'amber',
    bubble: 'bg-amber-100',
    ink: 'text-amber-950',
  },
}

export function gradeCardTheme(grade: number) {
  return gradeThemes[grade] ?? starterTheme
}

export default function GradeCard({
  grade,
  label,
  lessonCount,
  summary,
  totalProblems,
  practicedProblems,
  isLoading = false,
}: GradeCardProps) {
  const theme = gradeCardTheme(grade)
  const progress =
    totalProblems > 0
      ? Math.round((practicedProblems / totalProblems) * 100)
      : 0

  return (
    <StickerCard
      asChild
      interactive
      tone={theme.tone}
      size="none"
      elevation="sm"
      className="group relative isolate flex h-full min-w-0 flex-col gap-3 overflow-hidden px-3.5 py-3 sm:p-4"
    >
      <NavigationLink
        href={`/math/ny/${grade}`}
        className="no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
      >
        <span
          aria-hidden
          className={`pointer-events-none absolute -top-7 -right-7 -z-10 size-32 rounded-full ${theme.bubble}`}
        />
        <div className="relative min-h-16 pr-[4.35rem]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`text-[19px] leading-tight font-black sm:text-xl ${theme.ink}`}
            >
              {label}
            </span>
            <Badge size="1" radius="full" variant="soft" color={theme.color}>
              {lessonCount} 讲
            </Badge>
          </div>
          <p className="text-text-secondary mt-1.5 line-clamp-2 text-[12px] leading-relaxed font-semibold">
            {summary}
          </p>
        </div>
        <Image
          src={theme.illustration}
          alt=""
          width={72}
          height={72}
          unoptimized
          className="pointer-events-none absolute top-1.5 right-2.5 size-16 object-contain motion-safe:transition-transform motion-safe:duration-200 motion-safe:group-hover:rotate-6 sm:size-17"
        />

        <div className="mt-auto">
          <div className="mb-1.5 flex min-h-4 items-center justify-between gap-2 text-[11px] leading-tight font-bold">
            {isLoading ? (
              <span
                role="status"
                className="text-text-secondary flex items-center gap-1"
              >
                <Spinner size="1" />
                正在读取进度…
              </span>
            ) : (
              <span className={`tabular-nums ${theme.ink}`}>
                已练 {practicedProblems} / {totalProblems} 题
              </span>
            )}
            <span className={`shrink-0 ${theme.ink}`}>
              进入课程 <span aria-hidden>›</span>
            </span>
          </div>
          <Progress
            size="1"
            color={theme.color}
            value={isLoading ? undefined : progress}
            aria-label={`${label}练习进度`}
          />
        </div>
      </NavigationLink>
    </StickerCard>
  )
}
