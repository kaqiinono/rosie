'use client'

import Link from 'next/link'
import { LearningIcon, StickerCard } from '@rosie/ui'
import { Badge, Button } from '@rosie/ui/themes'
import type { Grade } from '../types'
import type { TodayCourse } from './today'
import { weekdays } from './week'

interface Props {
  grade: Grade
  schedule: TodayCourse['schedule']
  onGrade: (grade: Grade) => void
}

export default function WritingWeek({ grade, schedule, onGrade }: Props) {
  const settings = '/setting/plans/writing?grade=' + (schedule?.grade ?? grade)
  if (!schedule) return (
    <StickerCard as="section" tone="paper" className="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h2 className="font-black">写作周计划</h2>
        <p className="text-text-secondary text-sm">选好学习日，完成每日课就能自动打卡。</p>
      </div>
      <Button asChild variant="soft" color="green" size="3">
        <Link href={settings}><LearningIcon name="plan" />安排一周</Link>
      </Button>
    </StickerCard>
  )

  const { days, day, checked, scheduled, exhausted } = schedule

  return (
    <StickerCard as="section" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-black">G{schedule.grade} 写作周计划</h2>
          <p className="text-text-secondary text-sm">{scheduled ? '本周已打卡 ' + checked + ' / ' + scheduled + ' 天' : '本周休息'}</p>
        </div>
        <Button asChild variant="soft" color="gray" size="3">
          <Link href={settings}>调整计划</Link>
        </Button>
      </div>
      <ol className="grid grid-cols-7 gap-1" aria-label="本周每天已学课数和目标课数">
        {days.map((item, i) => (
          <li key={item.date} aria-current={item === day ? 'date' : undefined} className="text-center">
            <p className="mb-1 text-xs font-bold">{item === day ? '今天' : weekdays[i]}</p>
            <Badge radius="full" color={item.done ? 'green' : item.goal ? 'amber' : 'gray'}
              variant={item === day ? 'solid' : 'soft'} className="w-full justify-center">
              {item.goal ? item.count + '/' + item.goal : '休'}
            </Badge>
          </li>
        ))}
      </ol>
      {exhausted && day.remaining > 0 && <p role="status" className="text-sm">G{schedule.grade} 已学完，可以调整计划了。</p>}
      {grade !== schedule.grade && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-bold text-emerald-900">
            {day.goal ? day.done ? '今天已打卡' : '今天还差 ' + day.remaining + ' 课' : '今天休息'}
          </p>
          <Button variant="soft" color="green" size="3" onClick={() => onGrade(schedule.grade)}>
            回到 G{schedule.grade} 计划
          </Button>
        </div>
      )}
    </StickerCard>
  )
}
