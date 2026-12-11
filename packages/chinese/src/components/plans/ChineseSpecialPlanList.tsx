'use client'

import Link from 'next/link'
import { useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { StickerCard } from '@rosie/ui'
import { Badge, Button, Spinner } from '@rosie/ui/themes'
import { getChineseBook } from '../../utils/chinese-books'
import { archiveChineseSpecialPlan, chineseSpecialPlansStore, type ChineseSpecialPlan } from '../../special/plans'
import { specialOrderLabels, specialPracticeHref, specialUnitLabel } from '../../special/selection'
import { specialKindLabels } from '../../special/types'

export default function ChineseSpecialPlanList({ user }: { user: User }) {
  const { data: plans, isLoading, error } = chineseSpecialPlansStore.useSessionData(user)
  const [archivingId, setArchivingId] = useState<string | null>(null)
  const [archiveError, setArchiveError] = useState('')

  async function archive(plan: ChineseSpecialPlan) {
    if (archivingId || !window.confirm(`确定归档「${plan.title}」？`)) return
    setArchivingId(plan.id)
    setArchiveError('')
    try {
      await archiveChineseSpecialPlan(user.id, plan.id)
    } catch {
      setArchiveError('归档专项计划失败，请重试。')
    } finally {
      setArchivingId(null)
    }
  }

  if (!plans.length && !isLoading && !error) return null

  return (
    <section aria-labelledby="chinese-special-plans" className="grid gap-3">
      <h2 id="chinese-special-plans" className="text-xl font-black text-text-primary">专项计划</h2>
      {isLoading && <p role="status" className="flex items-center gap-2 text-sm text-text-secondary"><Spinner />正在读取专项计划…</p>}
      {!!error && <div role="alert" className="flex flex-wrap items-center gap-2">
        <span>读取专项计划失败。</span>
        <Button variant="soft" size="2" onClick={() => {
          void chineseSpecialPlansStore.ensureLoaded(user.id).catch(() => undefined)
        }}>重试</Button>
      </div>}
      {archiveError && <p role="alert" className="text-sm text-red-700">{archiveError}</p>}
      {plans.map(plan => (
        <StickerCard as="article" elevation="sm" key={plan.id}>
          <div className="grid gap-2">
            <div><Badge color="orange" variant="soft">{getChineseBook(plan.book)?.label ?? plan.book}</Badge></div>
            <h3 className="text-lg font-black break-words text-text-primary">{plan.title}</h3>
            <p className="text-sm text-text-secondary">{plan.units.map(specialUnitLabel).join('、')}</p>
            <p className="text-sm text-text-secondary">{plan.kinds.map(kind => specialKindLabels[kind]).join('、')} · {specialOrderLabels[plan.order]}</p>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-orange-100 pt-3">
            <Button asChild color="orange" variant="soft" size="2">
              <Link href={specialPracticeHref(plan)}>打开练习</Link>
            </Button>
            <Button variant="outline" color="gray" size="2" className="ml-auto"
              loading={archivingId === plan.id} disabled={archivingId !== null}
              onClick={() => void archive(plan)}>归档</Button>
          </div>
        </StickerCard>
      ))}
    </section>
  )
}
