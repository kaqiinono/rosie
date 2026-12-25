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
  /** Align the action with neighboring practice cards when their draft controls are visible. */
  footerDisplay?: string
}

export default function WritingToday({ owner, date, compact = false, footerDisplay }: Props) {
  const today = useTodayStr()
  const { week, reload } = useWritingWeek(owner, date, 'dashboard')
  const spacing = compact ? 'min-w-0' : 'mb-6'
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

  if (compact && date === today) {
    const action = day.done ? '查看作文' : day.count ? '继续写作' : '去写作'
    return (
      <StickerCard asChild interactive tone="sky" size="none" radius="md" elevation="sm"
        className="flex min-w-0 flex-col overflow-hidden">
        <Link href={'/english/writing?grade=' + grade} className="text-sky-900 no-underline"
          aria-label={`英语写作 G${grade}，${day.count}/${day.goal} 课，本周已打卡 ${checked}/${scheduled} 天，${action}`}>
          <div className="flex min-h-14 flex-1 flex-col justify-center gap-1.5 px-2.5 py-2 md:px-3">
            <div className="flex flex-wrap items-center gap-x-1 text-sm font-black lg:text-base">
              <LearningIcon name="plan" />英语写作
              <span className="ml-auto text-xs whitespace-nowrap tabular-nums">
                <strong className="text-lg leading-none">{day.count}</strong>/{day.goal}
              </span>
            </div>
            <Progress size="1" color="sky" value={Math.min(100, day.count * 100 / day.goal)} aria-label="写作课完成进度" />
            <span className="text-xs font-semibold">G{grade} · {day.done ? '已打卡' : `本周 ${checked}/${scheduled} 天`}</span>
          </div>
          {footerDisplay && <span className={footerDisplay + ' min-h-11 items-center justify-center border-t border-sky-200 bg-white/40 text-[13px] font-bold'}>
            {action} ›
          </span>}
        </Link>
      </StickerCard>
    )
  }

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
