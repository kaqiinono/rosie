'use client'

import Link from 'next/link'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { WeeklyPlan } from '@rosie/core'
import { fmtDate, englishPlanDisplayName } from '../../utils/english-helpers'
import { useAuth } from '@rosie/core'
import { useWordsContext } from '../../WordsContext'
import { useWeeklyPlan } from '../../hooks/useWeeklyPlan'
import { buildEnglishWeeklyReport } from '../../utils/buildEnglishWeeklyReport'
import { planDayCount, planEndDate, daysUntilExpiry } from './english-weekly-plan-shared'
import { englishPlanToday } from '../../utils/englishPlanDate'
import type { WordEntry } from '@rosie/core'
import { LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge, Button, DropdownMenu, Progress } from '@rosie/ui/themes'

interface Props {
  vocab: WordEntry[]
}

export default function EnglishWeeklyPlanManage({ vocab }: Props) {
  const router = useRouter()
  const { user } = useAuth()
  const { masteryMap } = useWordsContext()
  const { allPlans, deletePlan, savePlan, isLoading, error: loadError } = useWeeklyPlan(user)
  const [actionError, setActionError] = useState('')

  const sortedAllPlans = [...allPlans].sort((a, b) => b.weekStart.localeCompare(a.weekStart))

  const handleMarkWeekComplete = async (plan: WeeklyPlan) => {
    if (plan.weekCompletion) return
    if (!window.confirm('确定将本计划标记为已结束？将根据当前进度与掌握度生成结课报告并保存。'))
      return
    const report = buildEnglishWeeklyReport(plan, vocab, masteryMap)
    const weekCompletion = { completedAt: new Date().toISOString(), report }
    const updated: WeeklyPlan = { ...plan, weekCompletion }
    setActionError('')
    try {
      const saved = await savePlan(updated, true)
      if (saved.id) router.push(`/english/words/weekly/${saved.id}/report`)
    } catch {
      setActionError('暂时无法完成计划，请重试。')
    }
  }

  const handleDelete = async (plan: WeeklyPlan, label: string) => {
    if (!plan.id || !window.confirm(`确定删除「${label}」计划？`)) return
    setActionError('')
    try {
      await deletePlan(plan.id)
    } catch {
      setActionError('暂时无法删除计划，请重试。')
    }
  }

  if (isLoading) {
    return (
      <div className="relative min-h-[40vh]">
        <LoadingOverlay visible placement="content" />
      </div>
    )
  }

  return (
    <div className="grid gap-5">
      <StickerCard as="section" tone="mint" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Image src="/english-adventure/words.webp" alt="" width={96} height={96}
            className="size-16 shrink-0 object-contain sm:size-24" unoptimized />
          <div>
            <h2 className="text-2xl font-bold text-emerald-950 sm:text-3xl">单词计划</h2>
            <p className="text-text-secondary mt-1 text-sm">选好课程，把单词安排在一天或分到几天练习。</p>
          </div>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            <Button type="button" size="3" color="jade" disabled={!!loadError}>
              创建计划 <DropdownMenu.TriggerIcon />
            </Button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="end">
            <DropdownMenu.Item onSelect={() => {
              const today = englishPlanToday()
              const current = allPlans.find(plan => plan.planKind === 'daily' && plan.weekStart === today)
              router.push(`/setting/plans/english/${current?.id ?? 'new?kind=daily'}`)
            }}>
              创建日计划
            </DropdownMenu.Item>
            <DropdownMenu.Item onSelect={() => router.push('/setting/plans/english/new')}>
              创建多日计划
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </StickerCard>

      {(loadError || actionError) && <StickerCard role="alert" tone="danger" size="sm" elevation="flat" className="text-sm text-red-900">
        {loadError ? '无法读取英语计划，请刷新后重试。' : actionError}
      </StickerCard>}
      {!loadError && (sortedAllPlans.length === 0 ? (
        <StickerCard variant="dashed" elevation="flat" size="lg" className="grid justify-items-center text-center">
          <Image src="/english-adventure/plan.webp" alt="" width={64} height={64} unoptimized />
          <h3 className="text-text-primary mt-2 text-lg font-bold">还没有单词计划</h3>
          <p className="text-text-secondary mt-1 text-sm">从上方「创建计划」选择日计划或多日计划。</p>
        </StickerCard>
      ) : (
        <ul aria-label="单词计划列表" className="space-y-3">
          {sortedAllPlans.map((plan) => {
            const doneDays = plan.days.filter(
              (d) => plan.progress[d.date]?.quizDone === true,
            ).length
            const weekEnd = planEndDate(plan)
            const totalDays = planDayCount(plan)
            const remaining = daysUntilExpiry(weekEnd)
            const isDailyPlan = plan.planKind === 'daily'
            const lessonLabel = englishPlanDisplayName(plan)
            return (
              <StickerCard as="li" key={plan.id ?? plan.weekStart} elevation="sm" className="grid gap-4">
                <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex flex-wrap gap-2">
                      <Badge radius="full" color="jade">{isDailyPlan ? '日计划' : '多日计划'}</Badge>
                      {plan.weekCompletion ? <Badge radius="full" color="green">已结课</Badge> : (
                        <Badge radius="full" color={remaining < 0 ? 'red' : 'amber'}>
                          {remaining < 0 ? `已过期 ${Math.abs(remaining)} 天` : remaining === 0 ? '今天到期' : `还剩 ${remaining} 天`}
                        </Badge>
                      )}
                    </div>
                    <h3 className="text-text-primary break-words text-lg font-bold">{lessonLabel}</h3>
                    <p className="text-text-secondary mt-1 text-sm">
                      {isDailyPlan ? fmtDate(plan.weekStart) : `${fmtDate(plan.weekStart)} – ${fmtDate(weekEnd)}`}
                    </p>
                  </div>
                  <div>
                    <p className="text-text-secondary mb-1.5 text-sm">
                      已完成 <strong className="text-emerald-900">{doneDays} / {totalDays}</strong> 天
                    </p>
                    <Progress color="jade" radius="full" size="2" value={totalDays > 0 ? doneDays * 100 / totalDays : 0}
                      aria-label={`${lessonLabel}的完成进度`} aria-valuetext={`已完成 ${doneDays} 天，共 ${totalDays} 天`} />
                  </div>
                </div>
                <div role="group" aria-label={`${lessonLabel}的操作`} className="border-kid-line flex flex-wrap items-center gap-2 border-t-2 pt-3">
                  {(!plan.weekCompletion || isDailyPlan) && plan.id && (
                    <Button
                      type="button"
                      onClick={() => router.push(`/setting/plans/english/${plan.id}`)}
                      variant="soft"
                      color="jade"
                      size="2"
                    >
                      编辑计划
                    </Button>
                  )}
                  {!plan.weekCompletion && !isDailyPlan && (
                    <Button
                      type="button"
                      onClick={() => {
                        void handleMarkWeekComplete(plan)
                      }}
                      variant="soft"
                      color="gray"
                      size="2"
                    >
                      完成计划
                    </Button>
                  )}
                  {plan.weekCompletion && plan.id && (
                    <Button asChild variant="soft" color="jade">
                      <Link href={`/english/words/weekly/${plan.id}/report`}>结课报告</Link>
                    </Button>
                  )}
                  <Button
                    type="button"
                    disabled={!plan.id}
                    onClick={() => { void handleDelete(plan, lessonLabel) }}
                    variant="ghost"
                    color="red"
                    size="2"
                    className="ml-auto"
                  >
                    删除
                  </Button>
                </div>
              </StickerCard>
            )
          })}
        </ul>
      ))}
    </div>
  )
}
