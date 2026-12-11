'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowIcon, LoadingOverlay, StickerCard } from '@rosie/ui'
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
      <DropdownMenu.Trigger>
        <Button color="indigo" size="3">
          {first ? '创建第一个计划' : '新建计划'}
          <DropdownMenu.TriggerIcon />
        </Button>
      </DropdownMenu.Trigger>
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
    <div className="mx-auto grid max-w-5xl gap-5 px-4 py-5 sm:gap-6 md:px-6 md:py-7">
      <StickerCard as="section" aria-labelledby="math-plan-intro" tone="sky" className="grid gap-4 md:flex md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Image
            src="/math-adventure/rosie-math.webp"
            alt=""
            width={96}
            height={96}
            className="size-16 shrink-0 object-contain sm:size-24"
            unoptimized
          />
          <div>
            <h2 id="math-plan-intro" className="text-2xl font-black text-indigo-950 sm:text-3xl">每日一练</h2>
            <p className="text-text-secondary mt-1 text-sm leading-relaxed">
              按日期安排练习，或从选好的讲次里随机抽题。
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:shrink-0">
          <NewPlanMenu />
          <Button asChild size="3" variant="soft" color="indigo">
            <Link href="/math/ny/plan">前往做题 <span aria-hidden><ArrowIcon size={16} /></span></Link>
          </Button>
        </div>
      </StickerCard>

      {Boolean(message || error) && (
        <StickerCard role="alert" tone="danger" size="sm" elevation="flat" className="text-sm text-red-900">
          {message || '无法加载计划，请刷新后重试'}
        </StickerCard>
      )}
      {allPlans.length === 0 ? (
        !error && (
          <StickerCard as="section" variant="dashed" size="lg" elevation="flat" className="grid justify-items-center text-center">
            <Image src="/math-adventure/notes.webp" alt="" width={72} height={72} className="mb-3 object-contain" unoptimized />
            <h3 className="text-text-primary text-lg font-bold">还没有数学计划</h3>
            <p className="text-text-secondary mb-4 mt-1 text-sm">先选一个常规计划或随机计划，安排第一次练习。</p>
            <NewPlanMenu first />
          </StickerCard>
        )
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

    </div>
  )
}
