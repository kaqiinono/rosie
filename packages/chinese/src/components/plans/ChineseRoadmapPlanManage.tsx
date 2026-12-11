'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { useAuth } from '@rosie/core'
import { useChineseRoadmapPlan } from '../../hooks/useChineseRoadmapPlan'
import { getChineseBook } from '../../utils/chinese-books'
import type { ChineseRoadmapPlan } from '../../utils/chineseRoadmapPlanTypes'
import {
  formatPlanQuizTypes,
  fmtPlanDateTime,
  planStatusLabel,
} from './chinese-roadmap-plan-shared'
import { Badge, Button } from '@rosie/ui/themes'
import { LoadingOverlay, StickerCard } from '@rosie/ui'

function statusBadgeProps(status: ChineseRoadmapPlan['status']): { color: 'jade' | 'gray' | 'sky' } {
  switch (status) {
    case 'active':
      return { color: 'jade' }
    case 'completed':
      return { color: 'sky' }
    default:
      return { color: 'gray' }
  }
}

export default function ChineseRoadmapPlanManage() {
  const { user } = useAuth()
  const { plans, isLoading, pausePlan, activatePlan, archivePlan } = useChineseRoadmapPlan(user)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [archivingId, setArchivingId] = useState<string | null>(null)

  const sortedPlans = [...plans].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  const handlePause = async (plan: ChineseRoadmapPlan) => {
    setTogglingId(plan.id)
    try {
      await pausePlan(plan.id)
    } catch (err) {
      console.error('[chinese_roadmap_plan] pause failed', err)
      window.alert('暂停失败，请检查网络后重试。')
    } finally {
      setTogglingId(null)
    }
  }

  const handleActivate = async (plan: ChineseRoadmapPlan) => {
    const hasOtherActive = plans.some((p) => p.status === 'active' && p.id !== plan.id)
    if (hasOtherActive && !window.confirm('恢复此计划将暂停当前进行中的计划，确定继续？')) {
      return
    }
    setTogglingId(plan.id)
    try {
      await activatePlan(plan.id)
    } catch (err) {
      console.error('[chinese_roadmap_plan] activate failed', err)
      window.alert('恢复失败，请检查网络后重试。')
    } finally {
      setTogglingId(null)
    }
  }

  const handleArchive = async (plan: ChineseRoadmapPlan) => {
    if (!window.confirm(`确定归档「${plan.title}」？归档后列表中不再显示。`)) return
    setArchivingId(plan.id)
    try {
      await archivePlan(plan.id)
    } catch (err) {
      console.error('[chinese_roadmap_plan] archive failed', err)
      window.alert('归档失败，请检查网络后重试。')
    } finally {
      setArchivingId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="relative flex min-h-[calc(100dvh-3.625rem)] items-center justify-center">
        <LoadingOverlay visible placement="content" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
      <StickerCard tone="peach" elevation="sm" size="sm" className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-text-primary text-base font-black">教材路线图</h2>
          <p className="mt-1 text-[12px] text-text-secondary">
            按教材路线图推进：控制关卡与题型，暂停 / 恢复
          </p>
        </div>
        <Button asChild size="2" color="orange" className="shrink-0">
          <Link href="/setting/plans/chinese/new">创建计划</Link>
        </Button>
      </StickerCard>

      {sortedPlans.length === 0 ? (
        <StickerCard variant="dashed" tone="peach" elevation="flat" size="none" className="px-5 py-10 text-center">
          <Image src="/home-stickers/calligraphy.webp" alt="" width={56} height={56} unoptimized className="mx-auto mb-2" />
          <div className="mb-4 text-[14px] font-bold text-text-secondary">还没有语文计划</div>
          <Button asChild size="2" color="orange">
            <Link href="/setting/plans/chinese/new">创建第一个计划</Link>
          </Button>
        </StickerCard>
      ) : (
        <div className="flex flex-col gap-3">
          {sortedPlans.map((plan) => {
            const book = getChineseBook(plan.bookSlug)
            const busy = togglingId === plan.id
            return (
              <StickerCard
                as="article"
                size="none"
                elevation="sm"
                radius="md"
                className="overflow-hidden"
                key={plan.id}
              >
                <div className="h-1 bg-orange-300" />
                <div className="px-5 py-4">
                  <h3 className="text-[1rem] leading-snug font-extrabold text-text-primary">
                    {plan.title}
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Badge variant="soft" {...statusBadgeProps(plan.status)}>
                      {planStatusLabel(plan.status)}
                    </Badge>
                    <Badge variant="soft" color="orange">
                      {book?.label ?? plan.bookSlug}
                    </Badge>
                    <Badge variant="soft" color="gray">
                      每批 {plan.lessonsPerBatch} 关
                    </Badge>
                    <Badge variant="soft" color="gray">
                      {formatPlanQuizTypes(plan.quizTypes)}
                    </Badge>
                    <Badge variant="soft" color="gray">
                      更新 {fmtPlanDateTime(plan.updatedAt)}
                    </Badge>
                  </div>
                  <p className="mt-2 text-[12px] font-semibold text-text-secondary">
                    当前关：{plan.currentLessonKey}
                    {plan.completedLessonKeys.length > 0
                      ? ` · 已通关 ${plan.completedLessonKeys.length} 课`
                      : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-orange-100 bg-orange-50 px-5 py-3">
                  <Button asChild size="2" variant="outline" color="orange">
                    <Link href={`/setting/plans/chinese/${plan.id}`}>编辑</Link>
                  </Button>
                  {plan.status === 'active' && (
                    <Button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        void handlePause(plan)
                      }}
                      variant="outline"
                      color="gray"
                      size="2"
                    >
                      {busy ? '处理中…' : '暂停'}
                    </Button>
                  )}
                  {(plan.status === 'paused' || plan.status === 'completed') && (
                    <Button
                      type="button"
                      disabled={busy || plan.status === 'completed'}
                      onClick={() => {
                        void handleActivate(plan)
                      }}
                      variant="soft"
                      color="jade"
                      size="2"
                    >
                      {busy ? '处理中…' : '恢复'}
                    </Button>
                  )}
                  <Button
                    type="button"
                    disabled={archivingId === plan.id}
                    onClick={() => {
                      void handleArchive(plan)
                    }}
                    variant="outline"
                    color="gray"
                    size="2"
                    className="ml-auto"
                  >
                    {archivingId === plan.id ? '归档中…' : '归档'}
                  </Button>
                </div>
              </StickerCard>
            )
          })}
        </div>
      )}

      <div className="mt-6 text-center">
        <Link
          href="/chinese"
          className="text-[12px] font-bold text-text-secondary no-underline hover:underline"
        >
          前往语文首页 →
        </Link>
      </div>
    </div>
  )
}
