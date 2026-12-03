'use client'

import Link from 'next/link'
import type { ProblemSet } from '@rosie/core'
import LessonHomeTitle from '@rosie/math-kit/components/shared/LessonHomeTitle'
import LessonSummary from '@rosie/math-kit/components/shared/LessonSummary'
import { LessonSummaryVideos } from '@rosie/math-kit/components/shared/ProblemVideoReplay'
import { flattenProblemSet } from '@rosie/math-kit/utils/problem-set-helpers'
import { StickerCard } from '@rosie/ui'
import { LESSON_SUMMARY, LESSON_TIP, PROBLEM_TYPES, TAG_STYLE } from '../../../../utils/g2/lesson11-data'

const BASE = '/math/ny/2/11'
const MODULES = [
  { key: 'pretest', label: '📝 课前测' },
  { key: 'lesson', label: '📖 课堂讲解' },
  { key: 'workbook', label: '📚 练习册' },
  { key: 'supplement', label: '📒 附加题' },
] as const

export default function HomePage({
  problems,
  practiceCount,
  correctCount,
}: {
  problems: ProblemSet
  practiceCount: Record<string, number>
  correctCount: Record<string, number>
}) {
  const allProblems = flattenProblemSet(problems)
  const attempted = allProblems.filter((problem) => (practiceCount[problem.id] ?? 0) > 0).length
  const mastered = allProblems.filter((problem) => (correctCount[problem.id] ?? 0) >= 3).length

  return (
    <div>
      <div className="mb-5 rounded-2xl bg-teal-50 p-6">
        <LessonHomeTitle
          summaryInContent
          lessonKey="2-11"
          className="text-2xl font-extrabold text-teal-900"
          description={<p className="text-sm leading-relaxed text-teal-800">{LESSON_TIP}</p>}
        >
          一笔画与火柴棍问题 ✍️
        </LessonHomeTitle>
      </div>
      <StickerCard as="section" elevation="sm" radius="md" className="mb-4">
        <h2 className="mb-3 text-base font-bold text-teal-900">课堂总结</h2>
        <ul className="text-text-secondary list-disc space-y-2 pl-5 text-sm leading-relaxed">
          {LESSON_SUMMARY.map((point) => <li key={point}>{point}</li>)}
        </ul>
        <LessonSummaryVideos lessonKey="2-11" />
      </StickerCard>
      <LessonSummary lessonId="2-11" />
      <StickerCard as="section" elevation="sm" radius="md" className="mb-4">
        <h2 className="mb-3 text-base font-bold">按题型练习</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PROBLEM_TYPES.map((type) => (
            <Link
              key={type.tag}
              href={`${BASE}/alltest?type=${type.tag}`}
              className={`rounded-lg p-3 no-underline hover:shadow-sticker ${TAG_STYLE[type.tag]}`}
            >
              <div className="mb-1 text-sm font-bold">
                {type.icon} {type.label} · {allProblems.filter((problem) => problem.tag === type.tag).length}题
              </div>
              <p className="text-xs leading-relaxed">{type.desc}</p>
            </Link>
          ))}
        </div>
      </StickerCard>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {MODULES.map(({ key, label }) => (
          <StickerCard key={key} asChild interactive elevation="sm" radius="md">
            <Link href={`${BASE}/${key}`} className="no-underline">
              <div className="mb-1 text-sm font-bold">{label}</div>
              <p className="text-text-muted text-xs">共 {problems[key]?.length ?? 0} 题</p>
            </Link>
          </StickerCard>
        ))}
        <StickerCard asChild interactive elevation="sm" radius="md">
          <Link href={`${BASE}/alltest`} className="no-underline">
            <div className="mb-1 text-sm font-bold">🎯 综合题库</div>
            <p className="text-text-muted text-xs">
              已练 {attempted}/{allProblems.length} · 掌握 {mastered}/{allProblems.length}
            </p>
          </Link>
        </StickerCard>
      </div>
    </div>
  )
}
