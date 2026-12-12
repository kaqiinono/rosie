'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo } from 'react'
import { useAuth } from '@rosie/core'
import { chineseRoute } from '../utils/chinese-routes'
import { getLessonDisplayInfo } from '../utils/chinese-lesson-display'
import { charKey, masteryKey } from '../utils/chinese-helpers'
import { useChineseRoadmapProgress } from '../hooks/useChineseRoadmapProgress'
import { useChineseRoadmapPlan } from '../hooks/useChineseRoadmapPlan'
import { useChineseSpecialPlans } from '../special/plans'
import { specialPracticeHref, specialScopeLabel } from '../special/selection'
import { setActiveChineseBook } from '../hooks/useActiveChineseBook'
import {
  buildChinesePlanPracticeHref,
  currentBatchLessonKeys,
  orderedPlanLessonKeys,
} from '../utils/chineseRoadmapPlanLogic'
import { formatPlanQuizTypes } from './plans/chinese-roadmap-plan-shared'
import { StickerCard } from '@rosie/ui'
import { Badge, Spinner } from '@rosie/ui/themes'

export default function ChineseDailyCard({ illustration }: { illustration?: string }) {
  const { user } = useAuth()
  const {
    lessons,
    masteryMap,
    isCharDataReady,
    isCharDataLoading,
    bookSlug,
    bookLabel,
    currentNode,
    allDone,
    done,
    total,
    lessonDone,
  } = useChineseRoadmapProgress()
  const { activePlan, completedPlan, isLoading: plansLoading } = useChineseRoadmapPlan(user)
  const { activeSpecialPlan, isLoading: specialLoading } = useChineseSpecialPlans(user)
  const planCompleted = !activeSpecialPlan && !activePlan && !!completedPlan
  const focusPlan = activePlan ?? completedPlan
  const focusBook = activeSpecialPlan?.book ?? focusPlan?.bookSlug

  useEffect(() => {
    if (focusBook) setActiveChineseBook(focusBook)
  }, [focusBook])

  const orderedKeys = useMemo(
    () => orderedPlanLessonKeys(lessons, activePlan?.bookSlug ?? bookSlug),
    [lessons, activePlan?.bookSlug, bookSlug],
  )

  const batchKeys = useMemo(() => {
    if (!activePlan) return []
    return currentBatchLessonKeys(
      orderedKeys,
      activePlan.currentLessonKey,
      activePlan.lessonsPerBatch,
      new Set(activePlan.completedLessonKeys),
    )
  }, [activePlan, orderedKeys])

  const planLesson = useMemo(() => {
    if (!activePlan) return null
    return lessons.find((l) => l.lessonKey === activePlan.currentLessonKey) ?? null
  }, [activePlan, lessons])

  const planDisplay = useMemo(() => {
    if (!planLesson) return null
    return getLessonDisplayInfo(
      planLesson,
      lessons.filter((l) => l.unit === planLesson.unit),
    )
  }, [planLesson, lessons])

  const display = useMemo(() => {
    if (!currentNode) return null
    const lessonRow = lessons.find((l) => l.lessonKey === currentNode.lessonKey)
    return lessonRow
      ? getLessonDisplayInfo(
          lessonRow,
          lessons.filter((l) => l.unit === lessonRow.unit),
        )
      : null
  }, [currentNode, lessons])

  const previewChars = useMemo(() => {
    const group = currentNode?.group
    if (!group) return []
    const items: { ch: string; isWrite: boolean; done: boolean }[] = []
    for (const ch of group.recognize) {
      const key = charKey(ch, bookSlug)
      items.push({
        ch,
        isWrite: false,
        done: (masteryMap[masteryKey(key, 'recognize')]?.correct ?? 0) > 0,
      })
    }
    for (const ch of group.write) {
      const key = charKey(ch, bookSlug)
      items.push({
        ch,
        isWrite: true,
        done: (masteryMap[masteryKey(key, 'write')]?.correct ?? 0) > 0,
      })
    }
    return items
  }, [currentNode, masteryMap, bookSlug])

  const planHref =
    activePlan && batchKeys.length > 0 ? buildChinesePlanPracticeHref(activePlan, batchKeys) : null
  const href = activeSpecialPlan ? specialPracticeHref(activeSpecialPlan, { start: true })
    : planCompleted ? '/chinese/weekly' : (planHref ?? chineseRoute(bookSlug, 'daily'))
  const isLoading = plansLoading || specialLoading || (!activeSpecialPlan && isCharDataLoading && !isCharDataReady)
  const pct = total > 0 ? Math.round((done / total) * 100) : 0
  const quizSummary = activePlan ? formatPlanQuizTypes(activePlan.quizTypes) : ''
  const planLabel = activeSpecialPlan?.title || focusPlan?.title || bookLabel
  const completed = planCompleted || (!activeSpecialPlan && !activePlan && allDone)

  let action = lessonDone ? '继续' : '去学习'
  if (isLoading) action = '…'
  else if (completed) action = illustration ? '去复习' : '通关'
  else if (illustration) action = activeSpecialPlan || activePlan || done > 0 ? '继续学习' : '开始学习'
  else if (activePlan || activeSpecialPlan) action = '去练习'

  return (
    <StickerCard
      asChild
      interactive
      tone={illustration ? 'white' : 'peach'}
      size="none"
      radius={illustration ? 'lg' : 'md'}
      elevation={illustration ? 'sm' : 'md'}
    >
      <Link
        href={href}
        onClick={event => {
          if (isLoading) {
            event.preventDefault()
            return
          }
          if (focusBook) setActiveChineseBook(focusBook)
        }}
        aria-disabled={isLoading}
        aria-busy={isLoading}
        className="group relative block w-full no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-700"
      >
        <div className="px-4 py-4">
          {illustration ? (
            <div className="mb-2 flex min-w-0 items-center gap-2 sm:gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-orange-50">
                <Image src={illustration} alt="" width={38} height={38} unoptimized />
              </span>
              <span className="min-w-0 grow">
                <span className="text-text-primary block text-base leading-tight font-black sm:text-lg">
                  今日任务
                </span>
                <span className="text-text-secondary mt-0.5 block text-sm leading-snug font-semibold wrap-anywhere">
                  {planLabel}
                </span>
              </span>
              {!isLoading && (
                <Badge
                  color={completed ? 'green' : 'orange'}
                  radius="full"
                  variant="solid"
                  size="3"
                  className="shrink-0"
                >
                  {action} <span aria-hidden>›</span>
                </Badge>
              )}
            </div>
          ) : (
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2">
                <span className="shrink-0 text-lg">📖</span>
                <span className="truncate text-sm font-extrabold text-orange-900">今日任务</span>
                <Badge variant="soft" color="orange" radius="full"><span className="max-w-28 truncate sm:max-w-52">{planLabel}</span></Badge>
              </div>
              <div className="flex shrink-0 items-center gap-1 text-xs font-bold text-orange-700 transition-transform group-hover:translate-x-0.5">
                {completed && !isLoading ? `✅ ${action}` : action}
                <span>→</span>
              </div>
            </div>
          )}

          {isLoading ? (
            illustration ? (
              <span
                role="status"
                className="text-text-secondary flex items-center gap-1.5 text-xs font-semibold"
              >
                <Spinner size="1" />
                正在读取今日任务…
              </span>
            ) : (
              <div className="h-2 w-full animate-pulse rounded-full bg-orange-100" />
            )
          ) : activeSpecialPlan ? (
            <p className="text-xs font-semibold text-orange-800">专项计划 · {specialScopeLabel(activeSpecialPlan)}</p>
          ) : planCompleted ? (
            <p className="text-xs font-medium text-orange-800">
              {!illustration && completedPlan?.title ? `「${completedPlan.title}」已通关` : '计划已通关'}
              ，可到路线图复习任意一课 ✨
            </p>
          ) : activePlan ? (
            <>
              <DailyLessonTitle
                illustrated={!!illustration}
                unit={planLesson?.unit}
                label={planDisplay?.label}
                title={planLesson?.lessonTitle ?? activePlan.currentLessonKey}
              />
              <p
                className={
                  illustration
                    ? 'mt-1 text-xs font-medium text-orange-800'
                    : 'mt-1 truncate text-[11px] font-medium text-orange-700'
                }
              >
                {quizSummary}
                {illustration && batchKeys.length > 1 && ` · 本批 ${batchKeys.length} 关`}
              </p>
              {!illustration && batchKeys.length > 1 && (
                <p className="mt-1 text-[10px] font-semibold text-orange-600">
                  本批 {batchKeys.length} 关
                </p>
              )}
            </>
          ) : allDone ? (
            <p className="text-xs font-medium text-orange-800">
              本册生字已全部通关，可复习任意一课 ✨
            </p>
          ) : currentNode ? (
            <>
              <DailyLessonTitle
                illustrated={!!illustration}
                unit={currentNode.unit}
                label={display?.label}
                title={currentNode.lessonTitle}
              />

              {total > 0 && (
                <div className="mt-3 flex items-center gap-2">
                  <div
                    className="relative h-2.5 flex-1 overflow-hidden rounded-full bg-orange-100"
                    role="progressbar"
                    aria-label="本课生字练习进度"
                    aria-valuenow={pct}
                  >
                    <div
                      className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
                      style={{
                        width: `${pct}%`,
                        background: lessonDone ? '#22c55e' : '#f97316',
                      }}
                    />
                  </div>
                  <span
                    className={`shrink-0 text-xs font-extrabold ${lessonDone ? 'text-green-600' : 'text-orange-700'}`}
                  >
                    {done}/{total}
                  </span>
                </div>
              )}

              {previewChars.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {previewChars.slice(0, 6).map((item) => (
                    <span
                      key={`${item.ch}-${item.isWrite ? 'w' : 'r'}`}
                      className={`rounded-lg border-2 px-2 py-0.5 text-xs font-bold ${
                        item.done
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 line-through opacity-80'
                          : 'text-text-primary border-orange-200 bg-white'
                      }`}
                    >
                      {item.ch}
                      {item.isWrite && <span className="ml-0.5 text-[9px] text-rose-500">写</span>}
                    </span>
                  ))}
                  {previewChars.length > 6 && (
                    <span className="rounded-lg border-2 border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700">
                      +{previewChars.length - 6}
                    </span>
                  )}
                </div>
              )}
            </>
          ) : (
            <p className="text-xs font-medium text-orange-800">
              {illustration ? '本册学习进度暂不可用。' : '字库加载中，请稍候…'}
            </p>
          )}
        </div>
      </Link>
    </StickerCard>
  )
}

function DailyLessonTitle({
  illustrated,
  unit,
  label,
  title,
}: {
  illustrated: boolean
  unit?: number
  label?: string
  title: string
}) {
  const heading = unit ? `第${unit}单元 · ${label ?? title}` : '当前计划'
  if (illustrated) {
    return <p className="text-sm font-bold text-orange-900">{heading}</p>
  }
  return (
    <>
      <p className="text-[11px] font-semibold text-orange-700">{heading}</p>
      <p className="text-text-primary mt-0.5 truncate text-sm font-extrabold">{title}</p>
    </>
  )
}
