'use client'

import Link from 'next/link'
import { useTodayStr } from '@rosie/core'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button, Progress } from '@rosie/ui/themes'
import { useWritingWeek } from './useWritingWeek'
import { writingProgress } from './week'

interface Props {
  owner: string
  date: string
  compact?: boolean
}

export default function WritingToday({ owner, date, compact = false }: Props) {
  const today = useTodayStr()
  const { week, reload } = useWritingWeek(owner, date, 'dashboard')
  const spacing = compact ? 'mt-3' : 'mb-6'
  if (week?.failed) return (
    <StickerCard variant="soft" tone="warning" size="sm"
      className={spacing + ' flex flex-wrap items-center justify-between gap-2'}>
      <p className="text-sm" role="alert">英语写作计划暂时无法读取。</p>
      <Button variant="soft" onClick={reload}>重试</Button>
    </StickerCard>
  )
  if (!week?.plan) return null
  const { grade } = week.plan
  const { days, scheduled, checked } = writingProgress(week.plan, week.dates)
  const day = days.find(item => item.date === date)
  if (!day?.goal) return null

  const content = (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 font-black text-emerald-950">
          <LearningIcon name="plan" />英语写作 · G{grade}
        </h3>
        <Badge color={day.done ? 'green' : 'amber'} radius="full" size="2">
          {day.done ? '已打卡' : date < today ? '未完成' : date > today ? '计划' : '待完成'}
          {' · '}{day.count} / {day.goal} 课
        </Badge>
      </div>
      <Progress color="green" value={Math.min(100, day.count * 100 / day.goal)} aria-label="写作课完成进度" />
      <div className="flex flex-wrap justify-between gap-2 text-sm text-emerald-900">
        <span>这周已打卡 {checked} / {scheduled} 天</span>
        {date === today && <span className="font-bold">{day.done ? '查看作文' :
          day.count ? '还剩 ' + day.remaining + ' 课' : '去写作'} ›</span>}
      </div>
    </>
  )
  const className = spacing + ' block space-y-2'
  return date === today ? (
    <StickerCard asChild interactive tone="mint" size="sm" elevation="sm" className={className}>
      <Link href={'/english/writing?grade=' + grade}>{content}</Link>
    </StickerCard>
  ) : (
    <StickerCard tone="mint" size="sm" className={className}>{content}</StickerCard>
  )
}
