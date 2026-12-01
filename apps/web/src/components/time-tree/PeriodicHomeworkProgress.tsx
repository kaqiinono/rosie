'use client'

import { useState } from 'react'
import { ChevronDown, StickerCard } from '@rosie/ui'
import { Badge, Button, Checkbox, Flex, Heading, Text } from '@rosie/ui/themes'
import { dayOf, type TreeAction, type WorkStep } from '@/lib/time-tree/types'
import { usesCountFlowers } from '@/lib/time-tree/flowers'
import HomeworkContentPanel from './HomeworkContentPanel'
import { periodicProgressLabel, periodicRowUnit } from './kidStepCopy'

type Edit = NonNullable<TreeAction['periodicEdit']>

export default function PeriodicHomeworkProgress({ step, today, busy, save }: {
  step: WorkStep
  today: string
  busy: boolean
  save?: (edit: Edit, rowId?: string) => Promise<void>
}) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const [selectedFlower, selectFlower] = useState<number | null>(null)
  const progress = step.periodic!
  const start = step.occurrence.split('/')[2]
  const upcoming = !step.planned || step.planned > today || start > today
  const closed = !!step.end || !!step.skipped
  const editable = !!save && !closed
  const disabled = busy || !editable || upcoming
  const next = progress.repetitions.length + 1
  const countFlowers = usesCountFlowers(step)
  const firstCourseDay = progress.groups[0]?.availableFrom
  const period = step.occurrence.split('/')[1] === 'weekly' ? '本周' : '本周期'
  const items = new Map(step.practice?.items?.map(item => [item.row.id, item]))
  const overdue = step.deadline < today
  const reading = /朗读|阅读|跟读/.test(step.name + (step.practice?.name ?? ''))
  return <StickerCard as="section" size="sm" tone="paper" elevation="flat" aria-label="周期作业进度">
    <Flex direction="column" gap="3">
      <Flex gap="2" align="center" justify="between" wrap="wrap">
        <Heading as="h3" size="3">{progress.mode === 'count' ? '完成次数' : '课程清单'}</Heading>
        <Badge color="green" size="2" role="status">{periodicProgressLabel(step)}</Badge>
      </Flex>
      <Text size="2" color="gray">{start} 至 {step.deadline}</Text>
      {overdue && (!closed || progress.atDeadline) && <Text size="2" color="orange">
        截止时完成 {periodicProgressLabel(step, 'deadline')}{!closed && ' · 可继续补做'}
      </Text>}
      {step.end && <Text size="2" color="green">
        {step.flowers?.complete ? dayOf(step.end) > step.deadline ? '补做完成' : '周期已完成' : '本次收工'} · {dayOf(step.end)}
      </Text>}
      {!!progress.removedChecked?.length && <Flex direction="column" gap="1">
        <Text size="2" weight="bold">已完成并移出本期清单</Text>
        {progress.removedChecked.map(row => <Text key={row.id} size="2">{row.label}</Text>)}
      </Flex>}
      {progress.mode === 'count' ? <>
        {countFlowers && <Flex gap="2" align="center" wrap="wrap" role="group" aria-label="每周完成次数">
          {(progress.target <= 12 ? Array.from({ length: progress.target }, (_, i) => i + 1) : [Math.min(next, progress.target)]).map(n => {
            const saved = n < next
            const selected = !saved && n === selectedFlower
            return <Button key={n} type="button" size="2" variant={saved || selected ? 'solid' : 'soft'}
              color={saved || selected ? 'crimson' : 'gray'} aria-pressed={saved || selected}
              aria-label={`第 ${n} 次${saved ? '，已保存' : ''}`}
              disabled={disabled || n !== next} onClick={() => selectFlower(selected ? null : n)}>
              <span aria-hidden="true" className={saved || selected ? undefined : 'grayscale'}>🌸</span>
            </Button>
          })}
          {editable && <Button type="button" size="2" color="crimson" disabled={disabled || selectedFlower !== next}
            onClick={() => void save?.('saveRepeat')}>
            {next === progress.target ? '保存并完成本周' : '保存进度'}
          </Button>}
        </Flex>}
        {!countFlowers && progress.target <= 12 && <Flex gap="1" wrap="wrap" aria-hidden="true">
          {Array.from({ length: progress.target }, (_, i) => <span key={i} className={i < progress.repetitions.length ? undefined : 'grayscale opacity-50'}>🌸</span>)}
        </Flex>}
        {firstCourseDay && firstCourseDay > today && <Text size="2" color="gray">{firstCourseDay} 可开始本期课程</Text>}
        {editable && !countFlowers && <Button type="button" size="3" color="green" disabled={disabled || (!!firstCourseDay && firstCourseDay > today)}
          onClick={() => void save?.('repeat')}>
          {next === progress.target ? `完成第 ${next} 次并结束${period}` : reading ? '读完一遍' : '完成一次'}
        </Button>}
        {progress.repetitions.map(({ id, day, flower }, i) => <Flex key={id} align="center" justify="between" gap="2">
          <Text size="2">第 {i + 1} 次 · <time dateTime={day}>{day}</time>{day > step.deadline && ' · 补做'}</Text>
          {editable && !flower && <Button type="button" size="2" variant="soft" color="gray" disabled={disabled}
            aria-label={`撤销第 ${i + 1} 次记录`} onClick={() => void save?.('undoRepeat', id)}>撤销</Button>}
        </Flex>)}
      </> : progress.groups.map(group => {
        const open = expanded === group.id && group.availableFrom <= today
        const done = progress.completed.includes(group.id)
        const checked = group.rowIds.filter(id => progress.checked.includes(id)).length
        const unit = periodicRowUnit(group.rowIds.flatMap(id => {
          const item = items.get(id)
          return item ? [item.row] : []
        }))
        const lessonLabel = group.label.match(/第\s*[一二三四五六七八九十百零〇0-9]+\s*讲/)?.[0] ?? group.label
        const locked = disabled || group.availableFrom > today
        return <StickerCard key={group.id} size="sm" elevation="flat" tone={done ? 'success' : 'white'}>
          <Flex direction="column" gap="2">
            <Button type="button" size="3" variant="soft" color={done ? 'green' : 'pink'} aria-expanded={open} disabled={group.availableFrom > today}
              style={{ height: 'auto', minHeight: 44, whiteSpace: 'normal' }} onClick={() => setExpanded(open ? null : group.id)}>
              <span aria-hidden="true" className={done ? undefined : 'grayscale opacity-50'}>🌸</span>
              <span className="min-w-0 flex-1 break-words text-left">{group.label}</span>
              {done ? '已完成' : `${checked}/${group.rowIds.length} ${unit}`}
              <ChevronDown size={16} aria-hidden="true" className={open ? 'rotate-180' : undefined} />
            </Button>
            {group.availableFrom > today && <Text size="2" color="gray">{group.availableFrom} 开始</Text>}
            {open && <>
              {group.rowIds.map(rowId => {
                const item = items.get(rowId)
                if (!item) return <Text key={rowId} size="2" color="red">此项缺少已保存的课程内容。</Text>
                const marked = progress.checked.includes(rowId)
                return <Flex key={rowId} align="start" gap="2">
                  <label className="grid size-11 shrink-0 place-items-center">
                    <Checkbox size="2" checked={marked} disabled={locked}
                      aria-label={`${item.row.label}，${marked ? '已完成' : '未完成'}`}
                      onCheckedChange={value => void save?.(value === true ? 'check' : 'uncheck', rowId)} />
                  </label>
                  <div className="min-w-0 flex-1">
                    <HomeworkContentPanel compact row={item.row} href={item.href} scheduledDate={group.availableFrom}
                      disabled={busy} activeHomeworkId={step.start && !step.end ? step.id : undefined}
                      onCorrect={!marked && !locked ? async () => { await save?.('check', rowId) } : undefined} />
                  </div>
                </Flex>
              })}
              {editable && !done && group.rowIds.length > 0 && checked === group.rowIds.length && <Button type="button" size="3" color="green"
                disabled={locked}
                style={{ height: 'auto', minHeight: 44, whiteSpace: 'normal' }} onClick={() => void save?.('finishGroup', group.id)}>
                完成{lessonLabel}{progress.completed.length + 1 === progress.groups.length && `并结束${period}`}
              </Button>}
            </>}
          </Flex>
        </StickerCard>
      })}
    </Flex>
  </StickerCard>
}
