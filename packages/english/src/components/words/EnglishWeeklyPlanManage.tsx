'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { WeeklyPlan } from '@rosie/core'
import { fmtDate, formatPlanLessonLabel } from '../../utils/english-helpers'
import { useAuth } from '@rosie/core'
import { useWordsContext } from '../../WordsContext'
import { useWeeklyPlan } from '../../hooks/useWeeklyPlan'
import { buildEnglishWeeklyReport } from '../../utils/buildEnglishWeeklyReport'
import { planDayCount, planEndDate, daysUntilExpiry } from './english-weekly-plan-shared'
import { englishPlanToday } from '../../utils/englishPlanDate'
import type { WordEntry } from '@rosie/core'
import { Button, DropdownMenu } from '@rosie/ui/themes'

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
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-[var(--wm-text-dim)]">
        加载中…
      </div>
    )
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-fredoka text-xl font-extrabold text-[#f59e0b]">单词计划</h2>
          <p className="mt-0.5 text-[12px] text-[var(--wm-text-dim)]">按课程与日期分配每日单词</p>
        </div>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            <Button type="button" color="amber" highContrast disabled={!!loadError}>
              + 创建计划 <DropdownMenu.TriggerIcon />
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
      </div>

      {(loadError || actionError) && <p role="alert" className="mb-3 text-sm text-red-400">
        {loadError ? '无法读取英语计划，请刷新后重试。' : actionError}
      </p>}
      {!loadError && (sortedAllPlans.length === 0 ? (
        <div
          className="rounded-2xl px-5 py-10 text-center"
          style={{
            background: 'rgba(15,23,42,0.35)',
            border: '2px dashed rgba(245,158,11,.35)',
          }}
        >
          <div className="mb-2 text-4xl">📅</div>
          <div className="text-[14px] font-bold text-[#fbbf24]">还没有单词计划</div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {sortedAllPlans.map((plan) => {
            const doneDays = plan.days.filter(
              (d) => plan.progress[d.date]?.quizDone === true,
            ).length
            const showWeekExpiry = !plan.weekCompletion
            const totalDays = planDayCount(plan)
            const remaining = showWeekExpiry ? daysUntilExpiry(planEndDate(plan)) : 0
            const isExpired = showWeekExpiry && remaining < 0
            const weekEnd = planEndDate(plan)
            const isDailyPlan = plan.planKind === 'daily'
            const lessonLabel = formatPlanLessonLabel(plan.unit, plan.lesson)
            return (
              <article
                key={plan.id ?? plan.weekStart}
                className="overflow-hidden rounded-2xl border border-[var(--wm-border)] bg-[var(--wm-surface2)]"
              >
                <div className="h-1 bg-[#d97706]" />
                <div className="px-5 py-4">
                  <h3 className="text-[1rem] leading-snug font-extrabold text-[var(--wm-text)]">
                    {lessonLabel}
                  </h3>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <span className="rounded-full border border-[var(--wm-border)] bg-[rgba(255,255,255,.04)] px-2.5 py-0.5 text-[12px] font-bold text-[var(--wm-text-dim)]">
                      {isDailyPlan ? `日计划 · ${fmtDate(plan.weekStart)}` : `${fmtDate(plan.weekStart)} – ${fmtDate(weekEnd)}`}
                    </span>
                    <span className="rounded-full border border-[rgba(96,165,250,.3)] bg-[rgba(96,165,250,.08)] px-2.5 py-0.5 text-[12px] font-bold text-[#93c5fd]">
                      {doneDays}/{totalDays} 天完成
                    </span>
                    {showWeekExpiry && (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[12px] font-bold ${
                          isExpired
                            ? 'border-[rgba(248,113,113,.35)] bg-[rgba(248,113,113,.1)] text-[#f87171]'
                            : 'border-[rgba(251,191,36,.35)] bg-[rgba(251,191,36,.1)] text-[#fbbf24]'
                        }`}
                      >
                        {isExpired ? `已过期 ${Math.abs(remaining)} 天` : `还剩 ${remaining} 天`}
                      </span>
                    )}
                    {plan.weekCompletion && (
                      <span className="rounded-full border border-[rgba(74,222,128,.35)] bg-[rgba(74,222,128,.1)] px-2.5 py-0.5 text-[12px] font-extrabold text-[#86efac]">
                        已结课
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 border-t border-[var(--wm-border)] bg-[rgba(0,0,0,.12)] px-5 py-3">
                  {(!plan.weekCompletion || isDailyPlan) && plan.id && (
                    <Button
                      type="button"
                      onClick={() => router.push(`/setting/plans/english/${plan.id}`)}
                      variant="outline"
                      color="gray"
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
                      variant="outline"
                      color="gray"
                      size="2"
                    >
                      完成计划
                    </Button>
                  )}
                  {plan.weekCompletion && plan.id && (
                    <Link
                      href={`/english/words/weekly/${plan.id}/report`}
                      className="font-nunito rounded-xl border border-[var(--wm-border)] bg-[var(--wm-surface2)] px-3.5 py-2 text-[13px] font-extrabold text-[#c4b5fd] no-underline transition-colors hover:border-[rgba(196,181,253,.4)]"
                    >
                      结课报告
                    </Link>
                  )}
                  <Button
                    type="button"
                    disabled={!plan.id}
                    onClick={() => { void handleDelete(plan, lessonLabel) }}
                    variant="outline"
                    color="gray"
                    size="2"
                    className="ml-auto"
                  >
                    删除
                  </Button>
                </div>
              </article>
            )
          })}
        </div>
      ))}
    </div>
  )
}
