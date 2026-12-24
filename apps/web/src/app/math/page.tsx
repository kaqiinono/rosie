'use client'

import Image from 'next/image'
import Link from 'next/link'
import { PageAccountRow, StickerCard } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import GradeCard from '@rosie/math/components/GradeCard'
import MathDailyCard from '@rosie/math/components/MathDailyCard'
import { SpiritEntry } from '@/components/spirit-pets/SpiritEntry'
import MathSeaCard from '@rosie/math/components/MathSeaCard'
import MathFavoritesCard from '@rosie/math/components/MathFavoritesCard'
import MathQuizCard from '@rosie/math/components/MathQuizCard'
import MathCatalogCard from '@rosie/math/components/MathCatalogCard'
import MathNotesCard from '@rosie/math/components/MathNotesCard'
import MathMistakesCard from '@rosie/math/components/MathMistakesCard'
import { mathLandingArt } from '@rosie/math/components/mathLandingArt'
import {
  gradesForLanding,
  GRADE_LABEL,
  lessonsForGrade,
} from '@rosie/math-kit/utils/lesson-grade'
import { gradeCourseSummary } from '@rosie/math-kit/utils/courses-data'
import { gradeProblemStats } from '@rosie/math/utils/grade-stats'
import { useMathPracticeStats } from '@rosie/math-kit/hooks/useMathPracticeStats'
import { useAuth } from '@rosie/core'

export default function MathPage() {
  const { user } = useAuth()
  const { practiceCount, isLoading } = useMathPracticeStats(user)

  return (
    <main className="min-h-screen bg-[#fffaf1] px-3.5 pt-4 pb-8 sm:px-6 sm:pt-6 sm:pb-12">
      <div className="mx-auto flex max-w-[840px] flex-col gap-4 sm:gap-5">
        <PageAccountRow
          accountMenuIcon={
            <Image
              src="/icons/favicon-48.png"
              alt=""
              width={25}
              height={25}
              unoptimized
            />
          }
        >
          <Button asChild color="amber" variant="soft" radius="full" size="3">
            <Link href="/">返回首页</Link>
          </Button>
        </PageAccountRow>

        <StickerCard
          as="header"
          tone="sky"
          size="none"
          elevation="lg"
          className="relative isolate flex min-h-[155px] items-center overflow-hidden px-4 py-4 sm:min-h-[200px] sm:px-8 md:px-10"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute -right-10 -bottom-25 -z-10 size-64 rounded-full bg-[#d3eafa] sm:-right-5 sm:-bottom-38 sm:size-96"
          />
          <span
            aria-hidden
            className="pointer-events-none absolute right-[13%] -bottom-22 -z-10 size-32 rounded-full bg-[#b9e2ee] sm:right-[15%] sm:-bottom-27 sm:size-49"
          />
          <div className="relative w-[58%] sm:w-[65%]">
            <h1 className="text-[clamp(24px,6.25vw,43px)] leading-[1.15] font-black tracking-tight text-[#173654]">
              数学探险乐园
            </h1>
            <p className="mt-2 max-w-[22em] text-[13px] leading-relaxed font-semibold text-sky-950 sm:mt-3 sm:text-base">
              跟着 Rosie 学新课、做练习，解开数学谜题
            </p>
          </div>
          <Image
            src={mathLandingArt.mascot}
            alt=""
            width={504}
            height={420}
            priority
            unoptimized
            className="pointer-events-none absolute right-1 bottom-0.5 h-[94%] w-[44%] object-contain object-right-bottom sm:right-5 md:right-8"
          />
        </StickerCard>

        <MathDailyCard illustrated />
        <SpiritEntry subject="math" />

        <section aria-labelledby="math-grades-title">
          <h2
            id="math-grades-title"
            className="text-text-primary mb-2.5 flex items-center gap-2 text-base font-black sm:text-lg"
          >
            <span
              aria-hidden
              className="h-4 w-1 shrink-0 rounded-full bg-sky-500"
            />
            按年级学习
          </h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,238px),1fr))] gap-2.5 sm:gap-3">
            {gradesForLanding().map((grade) => {
              const { total, practiced } = gradeProblemStats(
                grade,
                practiceCount,
              )
              return (
                <GradeCard
                  key={grade}
                  grade={grade}
                  label={GRADE_LABEL[grade] ?? `${grade} 年级`}
                  lessonCount={lessonsForGrade(grade).length}
                  summary={gradeCourseSummary(grade)}
                  totalProblems={total}
                  practicedProblems={practiced}
                  isLoading={isLoading}
                />
              )
            })}
          </div>
        </section>

        <nav aria-labelledby="math-tools-title">
          <h2
            id="math-tools-title"
            className="text-text-primary mb-2.5 flex items-center gap-2 text-base font-black sm:text-lg"
          >
            <span
              aria-hidden
              className="h-4 w-1 shrink-0 rounded-full bg-violet-500"
            />
            练习与工具
          </h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
            <MathSeaCard />
            <MathFavoritesCard />
            <MathQuizCard />
            <MathCatalogCard />
            <MathNotesCard />
            <MathMistakesCard />
          </div>
        </nav>
      </div>
    </main>
  )
}
