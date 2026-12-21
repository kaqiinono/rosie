'use client'

import { LessonSummaryVideos } from '@rosie/math-kit/components/shared/ProblemVideoReplay'
import LessonHomeTitle from '@rosie/math-kit/components/shared/LessonHomeTitle'
import Link from 'next/link'
import type { Problem, ProblemSet } from '@rosie/core'
import LessonSummary from '@rosie/math-kit/components/shared/LessonSummary'
import {
  LESSON_TIP,
  LESSON_SUMMARY,
  PROBLEM_TYPES,
  TAG_STYLE,
} from '../../../../utils/g2/lesson12-data'
import { StickerCard } from '@rosie/ui'

const BASE = '/math/ny/2/12'
type Props = {
  problems: ProblemSet
  practiceCount: Record<string, number>
  correctCount: Record<string, number>
}

export default function HomePage({ problems, practiceCount, correctCount }: Props) {
  const all = (Object.values(problems) as Problem[][]).flat()
  const attempted = all.filter((problem) => (practiceCount[problem.id] ?? 0) > 0).length
  const mastered = all.filter((problem) => (correctCount[problem.id] ?? 0) >= 3).length

  return (
    <div>
      <div className="mb-5 rounded-[14px] bg-amber-50 p-6">
        <LessonHomeTitle
          summaryInContent
          lessonKey="2-12"
          className="text-2xl font-extrabold text-amber-900"
        >
          盈亏问题初步 ⚖️
        </LessonHomeTitle>
        <p className="text-[13px] leading-relaxed text-amber-800">
          二年级目标班 · 第12讲
          <br />
          {LESSON_TIP}
        </p>
      </div>
      <StickerCard as="section" elevation="sm" radius="md" className="mb-4">
        <h2 className="mb-3 text-[15px] font-bold text-amber-900">
          本讲总结 · 两种方案，三个不变量
        </h2>
        <div className="text-text-secondary space-y-2 text-sm leading-relaxed">
          {LESSON_SUMMARY.slice(0, 2).map((line) => (
            <p key={line}>{line}</p>
          ))}
          <ol className="space-y-2 rounded-lg bg-amber-50 p-4 text-amber-900">
            {LESSON_SUMMARY.slice(2, 6).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <details className="rounded-lg border border-amber-100 p-3">
            <summary className="cursor-pointer font-semibold text-amber-800">
              基础示例：盈盈、恰好分完、盈亏、亏亏
            </summary>
            <div className="mt-2 space-y-2">
              {LESSON_SUMMARY.slice(6).map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </details>
        </div>
        <LessonSummaryVideos lessonKey="2-12" />
      </StickerCard>
      <LessonSummary lessonId="2-12" />
      <StickerCard as="section" elevation="sm" radius="md" className="mb-4">
        <h2 className="mb-3 text-[15px] font-bold">🧠 按题型练习</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PROBLEM_TYPES.map((type) => (
            <Link
              key={type.tag}
              href={`${BASE}/alltest?type=${type.tag}`}
              className={`hover:shadow-sticker rounded-lg p-3 no-underline transition ${TAG_STYLE[type.tag]}`}
            >
              <div className="mb-1 text-sm font-bold">
                {type.icon} {type.label} · {all.filter((p) => p.tag === type.tag).length}题
              </div>
              <p className="text-xs leading-relaxed">{type.desc}</p>
            </Link>
          ))}
        </div>
      </StickerCard>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <StickerCard asChild elevation="sm" radius="md">
          <Link href={`${BASE}/pretest`} className="no-underline">
            <div className="mb-1 text-sm font-bold">📝 课前测</div>
            <p className="text-text-muted text-xs">
              {problems.pretest.length} 道题 · 盈盈、盈亏、亏亏
            </p>
          </Link>
        </StickerCard>
        <StickerCard asChild elevation="sm" radius="md">
          <Link href={`${BASE}/lesson`} className="no-underline">
            <div className="mb-1 text-sm font-bold">📖 课堂讲解</div>
            <p className="text-text-muted text-xs">
              14道例题＋4道练一练 · {problems.lesson.length}个答题项
            </p>
          </Link>
        </StickerCard>
        <StickerCard asChild elevation="sm" radius="md">
          <Link href={`${BASE}/homework`} className="no-underline">
            <div className="mb-1 text-sm font-bold">✏️ 课后巩固</div>
            <p className="text-text-muted text-xs">
              15 道练习 · {problems.homework.length} 个答题项
            </p>
          </Link>
        </StickerCard>
        <StickerCard asChild elevation="sm" radius="md">
          <Link href={`${BASE}/supplement`} className="no-underline">
            <div className="mb-1 text-sm font-bold">📒 附加题</div>
            <p className="text-text-muted text-xs">
              {problems.supplement?.length} 道题 · 分段、范围与最值
            </p>
          </Link>
        </StickerCard>
        <Link
          href={`${BASE}/alltest`}
          className="rounded-[14px] border-2 border-amber-300 bg-white p-4 no-underline"
        >
          <div className="mb-1 text-sm font-bold text-amber-700">🎯 综合题库</div>
          <p className="text-text-muted text-xs">
            已练 {attempted}/{all.length} · 掌握 {mastered}/{all.length}
          </p>
        </Link>
      </div>
    </div>
  )
}
