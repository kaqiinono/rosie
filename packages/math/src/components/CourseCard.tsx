'use client'

import Link from 'next/link'
import type { CourseCardData } from '@rosie/core'
import { lessonIdFromHref } from '@rosie/math-kit/utils/lesson-grade'
import { ArrowIcon, Check, NavigationLink, StickerCard } from '@rosie/ui'
import { Badge, Progress } from '@rosie/ui/themes'
import type { GradeProblemStats } from '../utils/grade-stats'
import LessonSticker from './LessonSticker'

const themes = {
  puzzle: { tone: 'violet', color: 'violet', ink: 'text-violet-950' },
  geometry: { tone: 'sky', color: 'blue', ink: 'text-sky-950' },
  counting: { tone: 'mint', color: 'teal', ink: 'text-teal-950' },
  story: { tone: 'peach', color: 'orange', ink: 'text-orange-950' },
  arithmetic: { tone: 'warning', color: 'amber', ink: 'text-amber-950' },
} as const

const topics: Record<string, keyof typeof themes> = {
  '1-12': 'arithmetic', '1-13': 'counting', '1-15': 'story', '1-18': 'story',
  '1-23': 'puzzle', '1-29': 'arithmetic', '1-30': 'story', '1-34': 'arithmetic',
  '1-35': 'story', '1-36': 'counting', '1-37': 'story', '1-38': 'geometry',
  '1-39': 'story', '1-40': 'geometry', '1-41': 'counting', '1-42': 'puzzle',
  '1-43': 'arithmetic', '1-44': 'story', '1-45': 'geometry', '1-46': 'counting',
  '1-47': 'puzzle',
  '2-1': 'arithmetic', '2-2': 'story', '2-3': 'story', '2-4': 'story',
  '2-5': 'puzzle', '2-6': 'counting', '2-7': 'puzzle', '2-9': 'arithmetic',
  '2-10': 'story', '2-11': 'geometry', '2-12': 'story', '2-13': 'counting',
  '2-14': 'counting', '2-15': 'geometry', '2-16': 'puzzle',
}

function courseTheme(course: CourseCardData) {
  return themes[topics[lessonIdFromHref(course.href) ?? '']] ?? themes.puzzle
}

const focus = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-700'

export default function CourseCard({ data }: { data: CourseCardData }) {
  const theme = courseTheme(data)

  return (
    <StickerCard
      asChild
      interactive
      tone={theme.tone}
      size="none"
      className="group flex h-full min-w-0 flex-col overflow-hidden"
    >
      <NavigationLink href={data.href} className={focus}>
        <div className={`flex items-center gap-2.5 px-3.5 py-3 sm:gap-3 sm:px-4 ${theme.ink}`}>
          <span
            aria-hidden
            className="grid size-13 shrink-0 place-items-center rounded-full bg-white motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-spring motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-105 sm:size-14"
          >
            <LessonSticker course={data} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1 text-xs font-bold">
              {data.lectureNum}
              <span aria-hidden className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1">
                <ArrowIcon size={18} />
              </span>
            </div>
            <h2 className="mt-1 text-[17px] leading-snug font-black text-balance sm:text-lg">
              {data.title}
            </h2>
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-3 bg-white px-3.5 py-3 sm:px-4">
          <p className="text-text-secondary line-clamp-2 text-sm leading-relaxed">
            {data.description}
          </p>
          <div className="mt-auto flex flex-wrap gap-1.5">
            {data.tags.map((tag) => (
              <Badge key={tag} radius="full" variant="soft" color={theme.color} className="max-w-full">
                <span className="min-w-0 whitespace-normal wrap-anywhere">{tag}</span>
              </Badge>
            ))}
          </div>
        </div>
      </NavigationLink>
    </StickerCard>
  )
}

export function LessonProgressCard({
  course,
  stats: { practiced, total },
}: {
  course: CourseCardData
  stats: GradeProblemStats
}) {
  const theme = courseTheme(course)
  const done = total > 0 && practiced === total

  return (
    <StickerCard asChild interactive size="sm" radius="md" elevation="sm">
      <Link href={course.href} className={`flex min-w-0 flex-col gap-2 no-underline ${focus}`}>
        <div className={`flex items-center gap-1.5 text-xs font-bold ${theme.ink}`}>
          <LessonSticker course={course} size={28} />
          {course.lectureNum}
          {done && <Check aria-hidden size={16} strokeWidth={3} className="ml-auto text-green-700" />}
        </div>
        <div className="text-text-primary text-sm leading-snug font-bold">{course.title}</div>
        {total > 0 ? (
          <div className="mt-auto">
            <div className="text-text-secondary mb-1.5 text-xs font-semibold tabular-nums">
              已练 <strong className={`text-base ${theme.ink}`}>{practiced}</strong> / {total} 题
            </div>
            <Progress
              aria-label={`${course.title}练习进度`}
              aria-valuetext={`共 ${total} 题，已练 ${practiced} 题`}
              color={done ? 'green' : theme.color}
              size="2"
              variant="soft"
              max={total}
              value={practiced}
            />
          </div>
        ) : (
          <span className="text-text-secondary mt-auto text-xs">暂无练习题</span>
        )}
      </Link>
    </StickerCard>
  )
}
