'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { todayStr, useAuth } from '@rosie/core'
import { useAdaptiveWordPlan } from '../../hooks/useAdaptiveWordPlan'
import { wordKey } from '../../utils/english-helpers'
import {
  clampNewWordsPerDay,
  defaultReviewCap,
  defaultWeakReminderThreshold,
} from '../../utils/adaptivePlanDefaults'
import { buildDailyTask } from '../../utils/adaptivePlanScheduler'
import type { AdaptivePlanWordProgress, AdaptiveWordPlan } from '../../utils/adaptivePlanTypes'
import { useWordsContext } from '../../WordsContext'
import AdaptivePlanSettingsPanel from './AdaptivePlanSettingsPanel'
import AdaptivePlanStageRoadmap from './AdaptivePlanStageRoadmap'
import { DarkScope, LearningIcon, LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'

function fmtDateTime(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' })
}

export default function AdaptivePlanManage() {
  const { user } = useAuth()
  const { vocab } = useWordsContext()
  const {
    plans,
    deletePlan,
    updatePlan,
    pausePlan,
    activatePlan,
    archiveOrphanWords,
    loadProgressForPlans,
    loadProgress,
    isLoading,
  } = useAdaptiveWordPlan(user)
  const [deletingPlanId, setDeletingPlanId] = useState<string | null>(null)
  const [togglingPlanId, setTogglingPlanId] = useState<string | null>(null)
  const [settingsPlanId, setSettingsPlanId] = useState<string | null>(null)
  const [savingQuotaPlanId, setSavingQuotaPlanId] = useState<string | null>(null)
  const [savingTuningPlanId, setSavingTuningPlanId] = useState<string | null>(null)
  const [cleaningPlanId, setCleaningPlanId] = useState<string | null>(null)
  const [progressByPlanId, setProgressByPlanId] = useState<
    Record<string, AdaptivePlanWordProgress[]>
  >({})
  // Orphan rows (word deleted from the vocab) per active plan — the cleanup
  // button is an anomaly-repair tool and only shows when something is wrong.
  const [orphanCountByPlanId, setOrphanCountByPlanId] = useState<Record<string, number>>({})

  const vocabKeySet = useMemo(() => new Set(vocab.map((entry) => wordKey(entry))), [vocab])

  const sortedPlans = [...plans]
    .filter(
      (plan) => plan.status === 'active' || plan.status === 'paused' || plan.status === 'completed',
    )
    .sort((a, b) => {
      const rank = (s: typeof a.status) => (s === 'active' ? 0 : s === 'paused' ? 1 : 2)
      const diff = rank(a.status) - rank(b.status)
      if (diff !== 0) return diff
      return b.updatedAt.localeCompare(a.updatedAt)
    })

  const displayPlanIds = useMemo(
    () =>
      plans
        .filter(
          (plan) =>
            plan.status === 'active' || plan.status === 'paused' || plan.status === 'completed',
        )
        .map((plan) => plan.id)
        .sort(),
    [plans],
  )

  useEffect(() => {
    if (!user || displayPlanIds.length === 0) {
      setProgressByPlanId({})
      setOrphanCountByPlanId({})
      return
    }

    let cancelled = false
    void loadProgressForPlans(displayPlanIds)
      .then((rowsByPlanId) => {
        if (cancelled) return
        setProgressByPlanId(rowsByPlanId)
        const counts: Record<string, number> = {}
        if (vocabKeySet.size > 0) {
          for (const [id, rows] of Object.entries(rowsByPlanId)) {
            counts[id] = rows.filter(
              (row) => row.archivedAt == null && !vocabKeySet.has(row.wordKey),
            ).length
          }
        }
        setOrphanCountByPlanId(counts)
      })
      .catch((err) => {
        console.error('[adaptive_word_plan] progress load failed', err)
      })

    return () => {
      cancelled = true
    }
  }, [user, displayPlanIds, loadProgressForPlans, vocabKeySet])

  const handleDelete = async (plan: AdaptiveWordPlan) => {
    if (!window.confirm(`确定删除「${plan.title}」自适应计划？`)) return
    setDeletingPlanId(plan.id)
    try {
      await deletePlan(plan.id)
      setSettingsPlanId((prev) => (prev === plan.id ? null : prev))
    } finally {
      setDeletingPlanId(null)
    }
  }

  const handlePause = async (plan: AdaptiveWordPlan) => {
    setTogglingPlanId(plan.id)
    try {
      await pausePlan(plan.id)
    } catch (err) {
      console.error('[adaptive_word_plan] pause failed', err)
      window.alert('暂停失败，请检查网络后重试。')
    } finally {
      setTogglingPlanId(null)
    }
  }

  const handleActivate = async (plan: AdaptiveWordPlan) => {
    setTogglingPlanId(plan.id)
    try {
      await activatePlan(plan.id)
    } catch (err) {
      console.error('[adaptive_word_plan] activate failed', err)
      window.alert('恢复失败，请检查网络后重试。')
    } finally {
      setTogglingPlanId(null)
    }
  }

  const handleCleanOrphans = async (plan: AdaptiveWordPlan) => {
    const count = orphanCountByPlanId[plan.id] ?? 0
    if (
      !window.confirm(
        `「${plan.title}」中有 ${count} 个词已从词库删除，无法出题且会卡住计划完成。归档这些失效词？`,
      )
    ) {
      return
    }
    setCleaningPlanId(plan.id)
    try {
      const archived = await archiveOrphanWords(plan.id, vocabKeySet)
      setOrphanCountByPlanId((prev) => ({ ...prev, [plan.id]: 0 }))
      window.alert(`已归档 ${archived} 个失效词。`)
    } catch (err) {
      console.error('[adaptive_word_plan] clean orphans failed', err)
      window.alert('清理失败，请检查网络后重试。')
    } finally {
      setCleaningPlanId(null)
    }
  }

  const handleChangeNewWords = async (plan: AdaptiveWordPlan, n: number) => {
    const next = clampNewWordsPerDay(n)
    const nextReviewCap = Math.max(plan.reviewCap, defaultReviewCap(next))
    const nextWeakThreshold = Math.max(plan.backlogFuse, defaultWeakReminderThreshold(next))
    if (
      plan.status !== 'active' ||
      (plan.newWordsPerDay === next &&
        plan.reviewCap === nextReviewCap &&
        plan.backlogFuse === nextWeakThreshold)
    ) {
      return
    }
    setSavingQuotaPlanId(plan.id)
    try {
      await updatePlan({
        ...plan,
        newWordsPerDay: next,
        reviewCap: nextReviewCap,
        backlogFuse: nextWeakThreshold,
      })
    } finally {
      setSavingQuotaPlanId(null)
    }
  }

  const handleChangeReviewCap = async (plan: AdaptiveWordPlan, n: number) => {
    if (plan.status !== 'active' || plan.reviewCap === n) return
    setSavingTuningPlanId(plan.id)
    try {
      await updatePlan({ ...plan, reviewCap: n })
    } finally {
      setSavingTuningPlanId(null)
    }
  }

  const handleChangeBacklogFuse = async (plan: AdaptiveWordPlan, n: number) => {
    if (plan.status !== 'active' || plan.backlogFuse === n) return
    setSavingTuningPlanId(plan.id)
    try {
      await updatePlan({ ...plan, backlogFuse: n })
    } finally {
      setSavingTuningPlanId(null)
    }
  }

  const handleChangeBossEveryNNew = async (plan: AdaptiveWordPlan, n: number) => {
    if (plan.status !== 'active' || plan.bossEveryNNew === n) return
    setSavingTuningPlanId(plan.id)
    try {
      await updatePlan({ ...plan, bossEveryNNew: n })
    } finally {
      setSavingTuningPlanId(null)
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
    <div className="grid min-w-0 gap-5">
      <StickerCard as="section" tone="mint" className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Image src="/english-adventure/progress.webp" alt="" width={96} height={96} unoptimized className="size-16 shrink-0 object-contain sm:size-24" />
          <div>
            <h2 className="text-2xl font-bold text-emerald-950 sm:text-3xl">自适应计划</h2>
            <p className="text-text-secondary mt-1 text-sm">根据单词掌握情况，分批安排新词和复习。</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild color="jade" size="3">
            <Link href="/setting/plans/english/adaptive/new">创建自适应计划</Link>
          </Button>
          <Button asChild variant="soft" color="jade" size="3">
            <Link href="/english/words/daily">前往练习</Link>
          </Button>
        </div>
      </StickerCard>

      {sortedPlans.length === 0 ? (
        <StickerCard variant="dashed" elevation="flat" size="lg" className="grid justify-items-center gap-2 text-center">
          <LearningIcon name="wordCards" size={40} />
          <h3 className="text-text-primary text-lg font-bold">还没有自适应计划</h3>
          <p className="text-text-secondary text-sm">创建计划后，就能在这里看到每批新词的学习进度。</p>
        </StickerCard>
      ) : (
        <ul className="grid min-w-0 gap-4" aria-label="自适应计划列表">
          {sortedPlans.map((plan) => {
            const settingsOpen = settingsPlanId === plan.id
            const planRows = (progressByPlanId[plan.id] ?? []).filter(
              (row) => row.archivedAt == null,
            )
            const activationKeys =
              plan.status === 'active'
                ? buildDailyTask(plan, planRows, todayStr()).activateKeys
                : []
            return (
              <StickerCard as="li" key={plan.id} className="grid min-w-0 gap-4" elevation="sm">
                <div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                    <h3 className="text-text-primary min-w-0 break-words text-lg font-bold">{plan.title}</h3>
                    <Badge radius="full" color={plan.status === 'paused' ? 'gray' : plan.status === 'completed' ? 'blue' : 'green'}>
                      {plan.status === 'completed' ? '已完成' : plan.status === 'paused' ? '已暂停' : '进行中'}
                    </Badge>
                  </div>
                  <p className="text-text-secondary mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    <span>每批 {plan.newWordsPerDay} 个新词</span>
                    <span>更新于 <time dateTime={plan.updatedAt}>{fmtDateTime(plan.updatedAt)}</time></span>
                  </p>
                </div>

                {planRows.length > 0 ? (
                  <div className="min-w-0 overflow-hidden rounded-2xl bg-[var(--wm-surface)] text-[var(--wm-text)]">
                    <DarkScope>
                      <AdaptivePlanStageRoadmap rows={planRows} activationKeys={activationKeys} today={todayStr()} compact />
                    </DarkScope>
                  </div>
                ) : (
                  <p className="text-text-secondary text-sm">
                    {progressByPlanId[plan.id] ? '暂无有效单词进度' : '加载词汇状态…'}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-x-4 gap-y-3" role="group" aria-label={`${plan.title}的操作`}>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="soft" color="green">
                      <Link href={`/english/words/adaptive/${plan.id}/preview`}>轨迹预览</Link>
                    </Button>
                    <Button asChild variant="soft" color="green">
                      <Link href={`/english/words/adaptive/${plan.id}`}>孩子端练习</Link>
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {plan.status === 'active' && (
                      <Button type="button" variant="soft" color="gray" aria-expanded={settingsOpen}
                        onClick={() => setSettingsPlanId(settingsOpen ? null : plan.id)}>
                        {settingsOpen ? '收起设置' : '设置'}
                      </Button>
                    )}
                    {(plan.status === 'active' || plan.status === 'paused') && (
                      <Button type="button" variant="soft" color="gray" disabled={togglingPlanId === plan.id}
                        onClick={() => void (plan.status === 'active' ? handlePause(plan) : handleActivate(plan))}>
                        {togglingPlanId === plan.id ? '处理中…' : plan.status === 'active' ? '暂停' : '恢复'}
                      </Button>
                    )}
                    {plan.status === 'active' && (orphanCountByPlanId[plan.id] ?? 0) > 0 && (
                      <Button type="button" variant="soft" color="orange" disabled={cleaningPlanId === plan.id}
                        onClick={() => void handleCleanOrphans(plan)}>
                        {cleaningPlanId === plan.id ? '清理中…' : `清理 ${orphanCountByPlanId[plan.id]} 个失效词`}
                      </Button>
                    )}
                  </div>
                  <div className="ml-auto">
                    <Button type="button" color="red" variant="ghost" disabled={deletingPlanId === plan.id}
                      onClick={() => void handleDelete(plan)}>
                      {deletingPlanId === plan.id ? '删除中…' : '删除'}
                    </Button>
                  </div>
                </div>

                {plan.status === 'active' && settingsOpen && (
                  <div className="min-w-0 overflow-hidden rounded-2xl bg-[var(--wm-surface)] text-[var(--wm-text)]">
                    <DarkScope>
                      <AdaptivePlanSettingsPanel
                        plan={plan}
                        loadProgress={loadProgress}
                        onChangeNewWords={(n) => void handleChangeNewWords(plan, n)}
                        onChangeReviewCap={(n) => void handleChangeReviewCap(plan, n)}
                        onChangeBacklogFuse={(n) => void handleChangeBacklogFuse(plan, n)}
                        onChangeBossEveryNNew={(n) => void handleChangeBossEveryNNew(plan, n)}
                        savingQuota={savingQuotaPlanId === plan.id}
                        savingTuning={savingTuningPlanId === plan.id}
                      />
                    </DarkScope>
                  </div>
                )}
              </StickerCard>
            )
          })}
        </ul>
      )}
    </div>
  )
}
