'use client'

import Image from 'next/image'
import Link from 'next/link'
import { todayStr, useAuth } from '@rosie/core'
import { StickerCard } from '@rosie/ui'
import { Badge, Progress, Spinner } from '@rosie/ui/themes'
import { useMathWeeklyPlan } from '@rosie/math-kit/hooks/useMathWeeklyPlan'
import {
  MATH_PLAN_LESSONS,
  mathPlanDisplayName,
} from './math-weekly-plan-shared'
import { mathLandingArt } from './mathLandingArt'
import { isPlanProblemDone } from '@rosie/math-kit/utils/math-helpers'

export default function MathDailyCard({
  illustrated = false,
}: {
  illustrated?: boolean
}) {
  const { user } = useAuth()
  const { weeklyPlan, activePlans, isLoading, allPlans } =
    useMathWeeklyPlan(user)

  const today = todayStr()
  const todayAssignments = activePlans.flatMap((plan) => {
    const day = plan.days.find((candidate) => candidate.date === today)
    return (day?.problems ?? []).map((problem) => ({ problem, plan }))
  })
  const total = todayAssignments.length
  const done = todayAssignments.filter(({ problem, plan }) =>
    isPlanProblemDone(problem, today, plan.progress[today]?.doneKeys ?? []),
  ).length
  const overdueCount = allPlans.reduce(
    (count, plan) =>
      count +
      plan.days.reduce((dayCount, day) => {
        if (day.date >= today) return dayCount
        const deferred = new Set(
          (plan.deferredBatches ?? []).flatMap(
            (batch) => batch.sourceAssignmentIds,
          ),
        )
        return (
          dayCount +
          day.problems.filter(
            (problem) =>
              !deferred.has(
                problem.assignmentId ?? `${day.date}::${problem.key}`,
              ) &&
              !isPlanProblemDone(
                problem,
                day.date,
                plan.progress[day.date]?.doneKeys ?? [],
              ),
          ).length
        )
      }, 0),
    0,
  )
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  const allDone = total > 0 && done >= total
  const lessonInfo = weeklyPlan
    ? (MATH_PLAN_LESSONS.find((l) => l.id === weeklyPlan.lessonId) ??
      MATH_PLAN_LESSONS[0])
    : null
  const displayName = weeklyPlan ? mathPlanDisplayName(weeklyPlan) : null

  let status = total > 0 ? '去做题' : '查看计划'
  if (!weeklyPlan)
    status = overdueCount > 0 ? `欠 ${overdueCount} 题` : '暂无计划'
  else if (allDone) status = '已完成'
  else if (activePlans.length > 1) status = `${activePlans.length} 个计划`

  return (
    <StickerCard
      asChild
      interactive
      tone="warning"
      radius={illustrated ? 'lg' : 'md'}
      size="none"
      elevation="sm"
      className="relative isolate block min-w-0 overflow-hidden px-3.5 py-3 sm:px-4"
    >
      <Link
        href="/math/ny/plan"
        aria-busy={isLoading}
        className="no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
      >
        {illustrated && (
          <span
            aria-hidden
            className="pointer-events-none absolute -top-12 -right-8 -z-10 size-40 rounded-full bg-amber-100"
          />
        )}
        <div className="flex min-w-0 items-center gap-2">
          {illustrated ? (
            <Image
              src={mathLandingArt.plan}
              alt=""
              width={42}
              height={42}
              unoptimized
              className="shrink-0"
            />
          ) : (
            <span aria-hidden className="shrink-0 text-xl">
              ⭐
            </span>
          )}
          <span className="min-w-0 grow">
            <span
              className={`block font-black text-amber-950 ${illustrated ? 'text-[17px]' : 'text-sm'}`}
            >
              周计划
            </span>
            {displayName && (
              <span className="block text-[11px] leading-snug font-semibold wrap-anywhere text-amber-900">
                {!illustrated && lessonInfo?.emoji
                  ? `${lessonInfo.emoji} `
                  : ''}
                {displayName}
              </span>
            )}
          </span>
          {!isLoading && (
            <Badge
              color={allDone ? 'green' : 'amber'}
              variant="soft"
              radius="full"
            >
              {status} <span aria-hidden>›</span>
            </Badge>
          )}
        </div>

        {isLoading ? (
          <span
            role="status"
            className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-amber-900"
          >
            <Spinner size="1" />
            正在读取周计划…
          </span>
        ) : weeklyPlan && total > 0 ? (
          <div className="mt-2">
            <div className="mb-2 flex items-center gap-2">
              <Progress
                size="1"
                color={allDone ? 'green' : 'amber'}
                value={pct}
                aria-label="今日数学计划完成进度"
                className="min-w-0 flex-1"
              />
              <span className="shrink-0 text-xs font-bold text-amber-950 tabular-nums">
                {done}/{total} 题
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {todayAssignments.slice(0, 4).map(({ problem, plan }, index) => {
                const isDone = isPlanProblemDone(
                  problem,
                  today,
                  plan.progress[today]?.doneKeys ?? [],
                )
                return (
                  <Badge
                    key={`${plan.id ?? plan.weekStart}::${problem.assignmentId ?? problem.key}`}
                    radius="full"
                    variant="soft"
                    color={isDone ? 'green' : 'amber'}
                    className="max-w-full"
                  >
                    <span className="truncate">
                      {isDone ? '已完成' : `${index + 1}.`}{' '}
                      {problem.isDeferred ? '延期 · ' : ''}
                      {problem.title.split('·')[0].trim()}
                    </span>
                  </Badge>
                )
              })}
              {total > 4 && (
                <Badge color="amber" radius="full" variant="soft">
                  +{total - 4} 题
                </Badge>
              )}
            </div>
          </div>
        ) : (
          <p className="mt-1 text-[12px] leading-snug font-medium text-amber-900">
            {weeklyPlan
              ? '今天没有安排练习'
              : overdueCount > 0
                ? '打开周计划查看未完成练习'
                : '请家长在计划中心创建数学计划'}
          </p>
        )}
      </Link>
    </StickerCard>
  )
}
