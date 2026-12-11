'use client'

import Image from 'next/image'
import Link from 'next/link'
import { LoadingOverlay, StickerCard } from '@rosie/ui'
import { useState } from 'react'
import { Button, DropdownMenu } from '@rosie/ui/themes'
import { useRouter } from 'next/navigation'
import type { ProblemSet } from '@rosie/core'
import { useAuth } from '@rosie/core'
import { useMathWeeklyPlan } from '@rosie/math-kit/hooks/useMathWeeklyPlan'
import { AllPlansList } from './math-weekly-plan-shared'

type Props = {
  problemSets?: Record<string, ProblemSet>
}

function NewPlanMenu({ first = false }: { first?: boolean }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger><Button color="orange">{first ? '创建第一个计划' : '新建计划'} <DropdownMenu.TriggerIcon /></Button></DropdownMenu.Trigger>
      <DropdownMenu.Content>
        <DropdownMenu.Item asChild><Link href="/setting/plans/math/new/random">新建随机计划</Link></DropdownMenu.Item>
        <DropdownMenu.Item asChild><Link href="/setting/plans/math/new">新建常规计划</Link></DropdownMenu.Item>
      </DropdownMenu.Content>
    </DropdownMenu.Root>
  )
}

export default function MathWeeklyPlanManage({ problemSets }: Props) {
  const router = useRouter()
  const { user } = useAuth()
  const { allPlans, currentWeekStart, deletePlan, setRandomActive, isLoading, error } = useMathWeeklyPlan(user)

  const [message, setMessage] = useState('')
  async function change(action: Promise<void>) {
    setMessage('')
    try { await action }
    catch (e) { setMessage(e instanceof Error ? e.message : '计划更新失败，请重试') }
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
      <StickerCard tone="sky" size="sm" elevation="sm" className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-text-primary text-base font-black">每日一练</h2>
          <p className="text-text-secondary mt-1 text-xs">管理常规计划和随机计划</p>
        </div>
        <NewPlanMenu />
      </StickerCard>

      {Boolean(message || error) && <p role="alert">{message || '无法加载计划，请刷新后重试'}</p>}
      {allPlans.length === 0 ? (
        <StickerCard variant="dashed" tone="sky" elevation="flat" className="py-9 text-center">
          <Image src="/english-adventure/plan.webp" alt="" width={56} height={56} className="mx-auto mb-2" unoptimized />
          <div className="mb-4 text-[14px] font-bold text-orange-800">还没有数学计划</div>
          <NewPlanMenu first />
        </StickerCard>
      ) : (
        <AllPlansList
          plans={allPlans}
          currentWeekStart={currentWeekStart ?? ''}
          defaultExpanded
          problemSets={problemSets}
          onDelete={(id) => void change(deletePlan(id))}
          onActivate={(id, active) => void change(setRandomActive(id, active))}
          onEdit={(plan) => {
            router.push(`/setting/plans/math/${encodeURIComponent(plan.id ?? plan.weekStart)}`)
          }}
        />
      )}

      <div className="mt-6 text-center">
        <Link
          href="/math/ny/plan"
          className="text-[12px] font-bold text-orange-500 no-underline hover:underline"
        >
          前往做题 →
        </Link>
      </div>
    </div>
  )
}
