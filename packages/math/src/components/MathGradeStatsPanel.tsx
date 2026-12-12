'use client'

import Image from 'next/image'
import { useId, useState } from 'react'
import { useAuth, type CourseCardData } from '@rosie/core'
import { mathPracticeStatsStore } from '@rosie/math-kit/hooks/useMathPracticeStats'
import { lessonIdFromHref } from '@rosie/math-kit/utils/lesson-grade'
import { ChevronDown, StickerCard } from '@rosie/ui'
import { Badge, Spinner } from '@rosie/ui/themes'
import { gradeProblemStats, lessonProblemStats } from '../utils/grade-stats'
import { LessonProgressCard } from './CourseCard'
import { gradeCardTheme } from './GradeCard'

type Props = { grade: number; courses: CourseCardData[] }

export default function MathGradeStatsPanel({ grade, courses }: Props) {
  const { user } = useAuth()
  const panelId = useId()
  const [expanded, setExpanded] = useState(false)
  const { data, isLoading, error } = mathPracticeStatsStore.useSessionData(expanded ? user : null)

  if (!user) return null

  const theme = gradeCardTheme(grade)
  const summary = expanded && !isLoading && !error
    ? gradeProblemStats(grade, data.practiceCount)
    : null

  return (
    <section className="w-full max-w-[680px] min-[501px]:max-w-4xl xl:max-w-6xl">
      <StickerCard asChild interactive size="none" tone={theme.tone}>
        <button // native-ok: 整块可点击容器（内含多行内容），Radix Button 是 inline-flex 居中，不适用
          type="button"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={expanded ? panelId : undefined}
          className="group flex w-full items-center gap-3 px-3.5 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700 sm:gap-4 sm:px-5"
        >
          <Image
            src={theme.illustration}
            alt=""
            width={64}
            height={64}
            unoptimized
            className="size-12 shrink-0 object-contain motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-spring motion-safe:group-hover:-translate-y-1 motion-safe:group-hover:rotate-6 sm:size-16"
          />
          <span className={`flex min-w-0 flex-1 flex-col gap-1 ${theme.ink}`}>
            <span className="text-lg leading-tight font-black sm:text-xl">学习概览</span>
            <span className="text-xs font-semibold tabular-nums sm:text-sm">
              {summary ? `已练 ${summary.practiced} / ${summary.total} 题` : '查看每一讲的练习进度'}
            </span>
          </span>
          <Badge radius="full" variant="soft" color={theme.color} size="3">
            {expanded ? '收起' : '展开'}
            <ChevronDown
              aria-hidden
              size={16}
              strokeWidth={3}
              className={`motion-safe:transition-transform ${expanded ? 'rotate-180' : ''}`}
            />
          </Badge>
        </button>
      </StickerCard>

      {expanded && (
        <div
          id={panelId}
          className={`mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 ${grade === 1 ? 'xl:grid-cols-7' : 'xl:grid-cols-5'}`}
        >
          {isLoading ? (
            <div
              role="status"
              className={`col-span-full flex items-center justify-center gap-2 py-4 text-sm font-semibold ${theme.ink}`}
            >
              <Spinner size="2" />
              正在加载练习进度…
            </div>
          ) : error ? (
            <p role="status" className="col-span-full text-center text-sm text-orange-900">
              进度暂时无法读取，请收起后重新展开。
            </p>
          ) : (
            courses.map((course) => {
              const lessonId = lessonIdFromHref(course.href)
              const stats = lessonId
                ? lessonProblemStats(lessonId, data.practiceCount)
                : { practiced: 0, total: 0 }

              return <LessonProgressCard key={course.href} course={course} stats={stats} />
            })
          )}
        </div>
      )}
    </section>
  )
}
