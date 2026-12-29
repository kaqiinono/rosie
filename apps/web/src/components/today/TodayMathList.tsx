'use client'

import Link from 'next/link'
import { ChevronRight, StickerCard } from '@rosie/ui'
import { Badge } from '@rosie/ui/themes'
import { GRADE_LABEL, lessonDisplayLabel } from '@rosie/math-kit/utils/lesson-grade'
import { lessonByKey, routeForLesson } from '@rosie/math-kit/utils/lesson-registry'
import type { mathAssignmentsForDate } from '@rosie/math-kit/utils/math-helpers'
import { sectionSourceLabel } from '@rosie/math-kit/utils/problem-location'

type Props = { problems: ReturnType<typeof mathAssignmentsForDate> }

export default function TodayMathList({ problems }: Props) {
  if (!problems.length) return null

  return (
    <ol aria-label="今日数学题目" className="grid min-w-0 gap-2">
      {problems.map((problem, index) => {
        const { planId, assignmentId, lessonId, section, done } = problem
        const lesson = lessonByKey(lessonId)
        const base = lesson ? routeForLesson(lesson) : `/math/ny/${lessonId}`
        const href = done
          ? `${base}/${section}/${problem.index}`
          : `/math/ny/plan/practice?plan=${encodeURIComponent(planId)}&assignment=${encodeURIComponent(assignmentId)}`

        return (
          <li key={`${planId}::${assignmentId}`} className="min-w-0">
            <StickerCard asChild interactive variant="soft" tone={done ? 'mint' : 'peach'} size="sm" radius="md">
              <Link href={href} prefetch={false}
                className="flex items-center gap-2 no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700 sm:gap-3">
                <span className="text-text-secondary text-sm font-black tabular-nums">{index + 1}</span>
                <span className="min-w-0 flex-1 wrap-anywhere">
                  <span className="text-text-primary block text-sm leading-snug font-bold sm:text-base">
                    {problem.title}
                  </span>
                  <span className="text-text-secondary mt-1 block text-xs leading-snug">
                    {lesson && GRADE_LABEL[lesson.grade]}{lessonDisplayLabel(lessonId, true)}
                    {' · '}{sectionSourceLabel(lessonId, section)}
                  </span>
                </span>
                <Badge color={done ? 'green' : 'orange'} variant="soft" radius="full">
                  {done ? '已完成' : '待练'}
                </Badge>
                <span className="sr-only">{done ? '回看题目' : '练习此题'}</span>
                <ChevronRight size={16} aria-hidden className="text-text-secondary shrink-0" />
              </Link>
            </StickerCard>
          </li>
        )
      })}
    </ol>
  )
}
