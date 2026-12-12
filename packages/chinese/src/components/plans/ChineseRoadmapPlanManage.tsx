'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useAuth } from '@rosie/core'
import { AppDialog, ArrowIcon, BookOpen, LearningIcon, LoadingOverlay, StickerCard, Target } from '@rosie/ui'
import { Button, DropdownMenu } from '@rosie/ui/themes'
import { useBookCatalog } from '../../hooks/useChineseRoadmapProgress'
import { chineseRoadmapPlansStore, useChineseRoadmapPlan } from '../../hooks/useChineseRoadmapPlan'
import { chineseSpecialPlanProgressStore, chineseSpecialPlansStore, archiveChineseSpecialPlan, useChineseSpecialPlans } from '../../special/plans'
import { specialOrderLabels, specialPracticeHref, specialScopeLabel } from '../../special/selection'
import SpecialPlanDialog from '../../special/SpecialPlanDialog'
import { specialKindLabels } from '../../special/types'
import { localLessonKey } from '../../utils/chinese-helpers'
import { buildChinesePlanPracticeHref, currentBatchLessonKeys, orderedPlanLessonKeys } from '../../utils/chineseRoadmapPlanLogic'
import type { ChineseRoadmapPlan } from '../../utils/chineseRoadmapPlanTypes'
import { setChinesePlanActive, type ChinesePlanKind } from '../../utils/chinesePlanActivation'
import ChinesePlanCard from './ChinesePlanCard'
import { formatPlanQuizTypes } from './chinese-roadmap-plan-shared'

type CardActions = { busy: boolean; changing: boolean; onToggle: () => void; onArchive: () => void }
type PlanAction = { kind: ChinesePlanKind; id: string; title: string; action: 'enable' | 'pause' | 'archive' }

function DailyPlanCard({ user, plan, actions }: { user: User | null; plan: ChineseRoadmapPlan; actions: CardActions }) {
  const { catalog, isLoading } = useBookCatalog(user, plan.bookSlug)
  const lessons = catalog?.lessons ?? []
  const orderedKeys = orderedPlanLessonKeys(lessons, plan.bookSlug)
  const completedKeys = new Set(plan.completedLessonKeys)
  const batch = currentBatchLessonKeys(orderedKeys, plan.currentLessonKey, plan.lessonsPerBatch, completedKeys)
  const lesson = lessons.find(item => item.lessonKey === plan.currentLessonKey)
  const currentLabel = lesson ? `第 ${lesson.unit} 单元 · ${lesson.lessonTitle}` : localLessonKey(plan.currentLessonKey)
  const practiceHref = batch.length > 0 ? buildChinesePlanPracticeHref(plan, batch, { review: plan.status === 'completed' }) : null

  return (
    <ChinesePlanCard title={plan.title} book={plan.bookSlug}
      status={plan.status === 'archived' ? 'paused' : plan.status} {...actions}
      editHref={`/setting/plans/chinese/${plan.id}`} practiceHref={practiceHref}
      progressLoading={isLoading} progress={catalog ? {
        completed: orderedKeys.filter(key => completedKeys.has(key)).length,
        total: orderedKeys.length,
        unit: '关',
      } : null}>
      <p className="font-bold text-text-primary">{plan.status === 'completed' ? `复习 · ${currentLabel}` : currentLabel}</p>
      <p>每批 {plan.lessonsPerBatch} 关 · {formatPlanQuizTypes(plan.quizTypes)}</p>
    </ChinesePlanCard>
  )
}

function ErrorNotice({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <StickerCard role="alert" tone="danger" variant="soft" className="flex flex-wrap items-center gap-3">
      <p className="text-sm font-semibold text-red-800">{message}</p>
      {onRetry && <Button color="red" variant="soft" size="2" onClick={onRetry}>重试</Button>}
    </StickerCard>
  )
}

export default function ChineseRoadmapPlanManage() {
  const { user } = useAuth()
  const roadmap = useChineseRoadmapPlan(user)
  const special = useChineseSpecialPlans(user)
  const progress = chineseSpecialPlanProgressStore.useSessionData(special.plans.length ? user : null)
  const [specialDialogOpen, setSpecialDialogOpen] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [pendingAction, setPendingAction] = useState<PlanAction | null>(null)
  const [running, setRunning] = useState<PlanAction | null>(null)
  const newPlanButton = useRef<HTMLButtonElement>(null)
  const actionRunning = useRef(false)
  const activePlan = special.activeSpecialPlan ?? roadmap.activePlan

  async function applyAction(action: PlanAction) {
    if (!user || actionRunning.current) return
    actionRunning.current = true
    setRunning(action)
    setError('')
    setNotice('')
    const label = { enable: '启用', pause: '暂停', archive: '归档' }[action.action]
    try {
      if (action.action === 'archive') {
        if (action.kind === 'roadmap') await roadmap.archivePlan(action.id)
        else await archiveChineseSpecialPlan(user.id, action.id)
      } else {
        await setChinesePlanActive(user.id, action.kind, action.id, action.action === 'enable')
      }
      setNotice(`已${label}「${action.title}」。`)
      setPendingAction(null)
    } catch {
      setError(`${label}失败，请重试。`)
    } finally {
      actionRunning.current = false
      setRunning(null)
    }
  }

  function actionsFor(kind: ChinesePlanKind, id: string, title: string, active: boolean): CardActions {
    return {
      busy: running !== null,
      changing: running?.kind === kind && running.id === id && running.action !== 'archive',
      onToggle: () => void applyAction({ kind, id, title, action: active ? 'pause' : 'enable' }),
      onArchive: () => { setError(''); setPendingAction({ kind, id, title, action: 'archive' }) },
    }
  }

  if (roadmap.isLoading || special.isLoading) {
    return (
      <div className="relative flex min-h-[calc(100dvh-3.625rem)] items-center justify-center">
        <LoadingOverlay visible placement="content" />
      </div>
    )
  }

  const allEmpty = !roadmap.plans.length && !special.plans.length && !roadmap.error && !special.error
  const dailyPlans = [...roadmap.plans].sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active') || b.updatedAt.localeCompare(a.updatedAt))
  const specialPlans = [...special.plans].sort((a, b) => Number(b.isActive) - Number(a.isActive))

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-4 py-5 sm:px-6 sm:py-7">
      <StickerCard as="section" aria-labelledby="chinese-plan-intro" tone="peach" className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Image src="/chinese-adventure/rosie-writing.webp" alt="" width={112} height={112} className="size-20 shrink-0 object-contain sm:size-28" unoptimized />
          <div className="min-w-0">
            <h2 id="chinese-plan-intro" className="text-2xl leading-tight font-black text-orange-950 sm:text-3xl">语文学习计划</h2>
            <p className="mt-2 break-words text-sm leading-relaxed text-text-secondary">
              {activePlan ? <>今日练习 <strong className="text-orange-900">{activePlan.title}</strong></> : '启用一个计划，就能从「今日练习」开始。'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger>
              <Button ref={newPlanButton} size="3" color="orange" disabled={!user}>
                <LearningIcon name="plan" size={18} /> 新建计划 <DropdownMenu.TriggerIcon />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              <DropdownMenu.Item asChild><Link href="/setting/plans/chinese/new"><BookOpen size={16} aria-hidden="true" /> 创建日常计划</Link></DropdownMenu.Item>
              <DropdownMenu.Item onSelect={() => { setNotice(''); setSpecialDialogOpen(true) }}><Target size={16} aria-hidden="true" /> 创建专项计划</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
          <Button asChild size="3" color="orange" variant="soft">
            <Link href="/chinese">语文首页 <ArrowIcon size={16} /></Link>
          </Button>
        </div>
      </StickerCard>

      {notice && <p role="status" className="text-sm font-semibold text-orange-900">{notice}</p>}
      {error && !pendingAction && <ErrorNotice message={error} />}
      {!!roadmap.error && <ErrorNotice message="读取日常计划失败。" onRetry={() => {
        if (user) void chineseRoadmapPlansStore.ensureLoaded(user.id).catch(() => undefined)
      }} />}
      {!!special.error && <ErrorNotice message="读取专项计划失败。" onRetry={() => {
        if (user) void chineseSpecialPlansStore.ensureLoaded(user.id).catch(() => undefined)
      }} />}
      {!!progress.error && <ErrorNotice message="读取专项进度失败。" onRetry={() => {
        if (user) void chineseSpecialPlanProgressStore.refreshInBackground(user.id).catch(() => undefined)
      }} />}

      {allEmpty && (
        <StickerCard as="section" variant="dashed" elevation="flat" size="lg" className="grid justify-items-center text-center">
          <Image src="/home-stickers/calligraphy.webp" alt="" width={72} height={72} unoptimized className="mb-3 object-contain" />
          <h2 className="text-lg font-black text-text-primary">还没有语文计划</h2>
          <p className="mt-1 text-sm text-text-secondary">点「新建计划」选一个练习目标。</p>
        </StickerCard>
      )}
      {dailyPlans.length > 0 && (
        <section aria-labelledby="chinese-daily-plans" className="grid gap-3">
          <h2 id="chinese-daily-plans" className="flex items-center gap-2 text-xl font-black text-text-primary"><BookOpen size={20} className="text-orange-700" aria-hidden="true" />日常计划</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:gap-4">
            {dailyPlans.map(plan => <DailyPlanCard key={plan.id} user={user} plan={plan} actions={actionsFor('roadmap', plan.id, plan.title, plan.status === 'active')} />)}
          </div>
        </section>
      )}
      {specialPlans.length > 0 && (
        <section aria-labelledby="chinese-special-plans" className="grid gap-3">
          <h2 id="chinese-special-plans" className="flex items-center gap-2 text-xl font-black text-text-primary"><Target size={20} className="text-orange-700" aria-hidden="true" />专项计划</h2>
          <div className="grid gap-3 md:grid-cols-2 lg:gap-4">
            {specialPlans.map(plan => {
              const result = progress.data[plan.id]
              return (
                <ChinesePlanCard key={plan.id} title={plan.title} book={plan.book} status={plan.isActive ? 'active' : 'paused'}
                  {...actionsFor('special', plan.id, plan.title, plan.isActive)} practiceHref={specialPracticeHref(plan, { start: true })}
                  progressLoading={progress.isLoading} progress={result ? { ...result, unit: '题' } : null}>
                  <p className="font-bold text-text-primary">{specialScopeLabel(plan)}</p>
                  <p>{plan.kinds.map(kind => specialKindLabels[kind]).join(' · ')} · {specialOrderLabels[plan.order]}</p>
                </ChinesePlanCard>
              )
            })}
          </div>
        </section>
      )}

      {pendingAction && (
        <AppDialog open title="归档计划" description={`归档后，「${pendingAction.title}」会从计划列表移除。`}
          closeDisabled={!!running} onOpenChange={open => { if (!open) setPendingAction(null) }}>
          {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button size="3" variant="soft" color="gray" disabled={!!running} onClick={() => setPendingAction(null)}>取消</Button>
            <Button size="3" color="red" loading={!!running} onClick={() => void applyAction(pendingAction)}>归档</Button>
          </div>
        </AppDialog>
      )}
      {user && specialDialogOpen && <SpecialPlanDialog key={user.id} owner={user.id} returnFocusRef={newPlanButton}
        onClose={() => setSpecialDialogOpen(false)} onSaved={() => {
          setSpecialDialogOpen(false)
          setNotice('专项练习计划已保存。')
        }} />}
    </div>
  )
}
