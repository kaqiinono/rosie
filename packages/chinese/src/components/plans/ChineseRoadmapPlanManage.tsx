'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRef, useState } from 'react'
import { useAuth } from '@rosie/core'
import { useChineseRoadmapPlan } from '../../hooks/useChineseRoadmapPlan'
import { getChineseBook, type ChineseBookMeta } from '../../utils/chinese-books'
import { localLessonKey } from '../../utils/chinese-helpers'
import type { ChineseRoadmapPlan } from '../../utils/chineseRoadmapPlanTypes'
import {
  formatPlanQuizTypes,
  fmtPlanDateTime,
  planStatusLabel,
} from './chinese-roadmap-plan-shared'
import { Badge, Button, DropdownMenu } from '@rosie/ui/themes'
import { ArrowIcon, LoadingOverlay, StickerCard } from '@rosie/ui'
import SpecialPlanDialog from '../../special/SpecialPlanDialog'
import ChineseSpecialPlanList from './ChineseSpecialPlanList'

function currentLessonLabel(book: ChineseBookMeta | null, key: string) {
  const match = /^u(\d+)-(?:l(\d+)|(garden|happy-reading))$/.exec(localLessonKey(key))
  if (!match || !book) return key
  const unit = book.units.find((item) => item.unit === Number(match[1]))
  const lesson = unit?.lessons.find((item) => match[2]
    ? item.lesson === Number(match[2])
    : item.kind === (match[3] === 'garden' ? 'garden' : 'happy_reading'))
  return unit && lesson ? `第${unit.unit}单元 · ${lesson.title}` : key
}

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
  const [specialDialogOpen, setSpecialDialogOpen] = useState(false)
  const [specialSaved, setSpecialSaved] = useState(false)
  const newPlanButton = useRef<HTMLButtonElement>(null)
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
    <div className="mx-auto grid max-w-5xl gap-5 px-4 py-5 sm:gap-6 md:px-6 md:py-7">
      <StickerCard as="section" aria-labelledby="chinese-plan-intro" tone="peach" className="grid gap-4 md:flex md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-3 sm:gap-5">
          <Image src="/chinese-adventure/rosie-writing.webp" alt="" width={96} height={96} className="size-16 shrink-0 object-contain sm:size-24" unoptimized />
          <div>
            <h2 id="chinese-plan-intro" className="text-2xl font-black text-orange-950 sm:text-3xl">语文学习计划</h2>
            <p className="text-text-secondary mt-1 text-sm leading-relaxed">跟着教材按课练，或选定单元和题型做专项练习。</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:shrink-0">
          <DropdownMenu.Root>
            <DropdownMenu.Trigger>
              <Button ref={newPlanButton} size="3" color="orange">
                新建计划 <DropdownMenu.TriggerIcon />
              </Button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Content align="end">
              <DropdownMenu.Item asChild>
                <Link href="/setting/plans/chinese/new">创建日常计划</Link>
              </DropdownMenu.Item>
              <DropdownMenu.Item disabled={!user} onSelect={() => {
                setSpecialSaved(false)
                setSpecialDialogOpen(true)
              }}>创建专项计划</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Root>
          <Button asChild size="3" color="orange" variant="soft">
            <Link href="/chinese">前往语文首页 <span aria-hidden><ArrowIcon size={16} /></span></Link>
          </Button>
        </div>
      </StickerCard>

      {sortedPlans.length === 0 ? (
        <StickerCard as="section" variant="dashed" elevation="flat" size="lg" className="grid justify-items-center text-center">
          <Image src="/home-stickers/calligraphy.webp" alt="" width={72} height={72} unoptimized className="mb-3 object-contain" />
          <h2 className="text-text-primary text-lg font-bold">还没有日常计划</h2>
          <p className="text-text-secondary mt-1 text-sm">用上方的「新建计划」选择起始课和每批练习的关数。</p>
        </StickerCard>
      ) : (
        <section aria-labelledby="chinese-daily-plans" className="grid gap-4">
          <h2 id="chinese-daily-plans" className="text-xl font-black text-text-primary">日常计划</h2>
          {sortedPlans.map((plan) => {
            const book = getChineseBook(plan.bookSlug)
            const busy = togglingId === plan.id
            return (
              <StickerCard
                as="article"
                size="none"
                elevation="sm"
                key={plan.id}
              >
                <div className="px-4 py-4 sm:px-5">
                  <div className="mb-2 flex flex-wrap gap-2">
                    <Badge variant="soft" {...statusBadgeProps(plan.status)}>
                      {planStatusLabel(plan.status)}
                    </Badge>
                    <Badge variant="soft" color="orange">
                      {book?.label ?? plan.bookSlug}
                    </Badge>
                  </div>
                  <h3 className="text-text-primary break-words text-lg font-black">{plan.title}</h3>
                  <StickerCard tone="peach" variant="soft" size="sm" radius="md" className="my-3">
                    <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                      <div>
                        <dt className="text-xs font-bold text-orange-800">当前关</dt>
                        <dd className="text-text-primary mt-1 break-words font-bold">{currentLessonLabel(book, plan.currentLessonKey)}</dd>
                      </div>
                      <div className="text-right">
                        <dt className="text-xs font-bold text-orange-800">已通关</dt>
                        <dd className="mt-1 font-black text-emerald-800">{plan.completedLessonKeys.length} 关</dd>
                      </div>
                    </dl>
                  </StickerCard>
                  <p className="text-text-secondary text-sm leading-relaxed">
                    每批 {plan.lessonsPerBatch} 关 · {formatPlanQuizTypes(plan.quizTypes)}
                  </p>
                  <p className="text-text-secondary mt-1 text-xs">
                    更新于 <time dateTime={plan.updatedAt}>{fmtPlanDateTime(plan.updatedAt)}</time>
                  </p>
                </div>
                <div className="mx-4 flex flex-wrap items-center gap-2 border-t border-orange-100 py-3 sm:mx-5">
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
        </section>
      )}

      {specialSaved && <p role="status" className="text-sm text-text-secondary">专项练习计划已保存。</p>}
      {user && <ChineseSpecialPlanList key={user.id} user={user} />}
      {user && specialDialogOpen && <SpecialPlanDialog key={user.id} owner={user.id} returnFocusRef={newPlanButton}
        onClose={() => setSpecialDialogOpen(false)} onSaved={() => {
          setSpecialDialogOpen(false)
          setSpecialSaved(true)
        }} />}
    </div>
  )
}
