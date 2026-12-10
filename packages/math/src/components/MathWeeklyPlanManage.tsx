'use client'

import Link from 'next/link'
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
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
        <div className="animate-bounce-slow text-4xl">📋</div>
        <div className="text-[14px] font-bold text-orange-400">正在加载计划…</div>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-extrabold text-orange-900">数学计划</h1>
          <p className="mt-1 text-[12px] text-gray-500">创建、修改与删除数学每日一练计划</p>
        </div>
        <NewPlanMenu />
      </div>

      {Boolean(message || error) && <p role="alert">{message || '无法加载计划，请刷新后重试'}</p>}
      {allPlans.length === 0 ? (
        <div
          className="rounded-2xl px-5 py-10 text-center"
          style={{
            background: 'rgba(255,248,240,0.65)',
            border: '2px dashed rgba(251,146,60,.35)',
          }}
        >
          <div className="mb-2 text-4xl">📅</div>
          <div className="mb-4 text-[14px] font-bold text-orange-800">还没有数学计划</div>
          <NewPlanMenu first />
        </div>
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
