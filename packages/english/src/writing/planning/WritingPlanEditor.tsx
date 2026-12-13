'use client'

import Link from 'next/link'
import { useState } from 'react'
import { useTodayStr } from '@rosie/core'
import { shiftCalendarDay } from '@rosie/core/calendar'
import { FormSelect, LoadingOverlay, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import { daysPerWeek, grades } from '../course/catalog'
import type { Grade } from '../types'
import { savePlan } from './plans'
import { useWritingWeek } from './useWritingWeek'
import { weekdays, writingMonday, type WritingPlan } from './week'

const options = Array.from({ length: daysPerWeek + 1 }, (_, count) => ({
  value: String(count), label: count ? count + ' 课' : '休息',
}))

export default function WritingPlanEditor({ owner, initialGrade }: { owner: string; initialGrade: Grade }) {
  const today = useTodayStr()
  const current = writingMonday(today)
  const [selected, select] = useState(current)
  const monday = selected < current ? current : selected
  const { week, reload } = useWritingWeek(owner, monday)
  if (!week) return <LoadingOverlay visible placement="content" />
  if (week.failed) return (
    <StickerCard tone="warning" className="flex flex-wrap items-center justify-between gap-2">
      <p role="alert">周计划暂时打不开。</p>
      <Button onClick={reload}>重新加载</Button>
    </StickerCard>
  )

  const initial = week.plan ?? {
    week_start: monday, grade: initialGrade, revision: 0,
    goals: weekdays.map((_, i) => {
      const date = shiftCalendarDay(monday, i)
      return date === today || (date > today && i < 5) ? 1 : 0
    }),
  }
  return <WeekForm key={week.key} owner={owner} initial={initial} today={today} select={select} reload={reload} />
}

function WeekForm({ owner, initial, today, select, reload }: {
  owner: string
  initial: WritingPlan
  today: string
  select: (date: string) => void
  reload: () => void
}) {
  const [saved, setSaved] = useState(initial)
  const [draft, setDraft] = useState(initial)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'failed' | 'conflict'>('idle')
  const { week_start: monday, grade, goals } = draft
  const current = writingMonday(today)
  const count = goals.filter(Boolean).length
  const total = goals.reduce((sum, goal) => sum + goal, 0)
  const changed = grade !== saved.grade || goals.some((value, i) => value !== saved.goals[i])
  const busy = status === 'saving'
  const locked = busy || status === 'conflict'
  const sunday = shiftCalendarDay(monday, 6)

  function feedback() {
    if (status === 'failed') return '保存失败，请重试。'
    if (status === 'saved') return '这一周的计划已保存。'
    if (!count) return saved.revision ? '保存后这一周全部休息。' : '请至少选择一天学习。'
    if (changed) return '保存或撤销修改后，就可以切换周次。'
    return saved.revision ? '这一周已安排。' : '保存后按这份安排开始学习。'
  }

  function edit(next: WritingPlan) {
    setStatus('idle')
    setDraft(next)
  }

  async function save() {
    setStatus('saving')
    try {
      const result = await savePlan(owner, draft)
      if (!result) return setStatus('conflict')
      setSaved(result)
      setDraft(result)
      setStatus('saved')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <StickerCard tone="mint" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black">{monday} 至 {sunday}</h2>
          <Badge color="green" radius="full" size="2">{count} 天 · {total} 课</Badge>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Button variant="soft" color="green" size="3" disabled={changed || locked || monday === current}
            onClick={() => select(shiftCalendarDay(monday, -7))}>上一周</Button>
          <Button variant="soft" color="green" size="3" disabled={changed || locked || monday === current}
            onClick={() => select(current)}>本周</Button>
          <Button variant="soft" color="green" size="3" disabled={changed || locked}
            onClick={() => select(shiftCalendarDay(monday, 7))}>下一周</Button>
        </div>
        <p className="text-sm text-emerald-950">每周单独安排。当天完成所选年级的 Write Source 每日课，达到目标后自动打卡。</p>
      </StickerCard>

      <StickerCard className="space-y-4">
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-6" role="group" aria-label="本周写作年级">
          {grades.map(value => (
            <Button key={value} size="3" color="green" variant={grade === value ? 'solid' : 'soft'}
              disabled={locked} aria-pressed={grade === value} onClick={() => edit({ ...draft, grade: value })}>
              G{value}
            </Button>
          ))}
        </div>
        <div className="space-y-2">
          {weekdays.map((name, i) => {
            const date = shiftCalendarDay(monday, i)
            return (
              <div key={date} className="flex items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold">{name}</span>
                  <span className="text-text-secondary text-sm">{date.slice(5)}</span>
                  {date === today && <Badge radius="full" color="green">今天</Badge>}
                </div>
                <FormSelect size="3" ariaLabel={name + '写作目标'} options={options}
                  value={String(goals[i])} disabled={locked} className="w-28"
                  onValueChange={value => edit({
                    ...draft, goals: goals.map((goal, j) => i === j ? Number(value) : goal),
                  })} />
              </div>
            )
          })}
        </div>
        {status === 'conflict' ? (
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p role="alert">计划已在其他地方更新，请重新读取。</p>
            <Button onClick={reload}>读取最新计划</Button>
          </div>
        ) : (
          <>
            <p role="status" className="text-text-secondary text-sm">{feedback()}</p>
            <div className="flex flex-wrap justify-end gap-2">
              {changed ? (
                <Button size="3" color="gray" variant="soft" disabled={busy} onClick={() => edit(saved)}>撤销修改</Button>
              ) : (
                <Button size="3" color="green" variant="soft" asChild>
                  <Link href={'/english/writing?grade=' + grade}>去写作</Link>
                </Button>
              )}
              <Button size="3" color="green" loading={busy}
                disabled={busy || (saved.revision ? !changed : !count)} onClick={save}>保存周计划</Button>
            </div>
          </>
        )}
      </StickerCard>
    </div>
  )
}
