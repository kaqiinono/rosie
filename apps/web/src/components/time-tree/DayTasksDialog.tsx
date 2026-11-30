'use client'

import { useMemo, useRef, useState } from 'react'
import { AppDialog, LearningIcon, StatTile, StickerCard } from '@rosie/ui'
import { Button, Flex, Text, TextField } from '@rosie/ui/themes'
import type { TreeData } from '@/lib/time-tree/types'
import { dayPlanMinutes, isWeeklyPartialReceipt } from '@/lib/time-tree/flowers'
import { cycleHomeworkProgress, isClosedHomeworkCycle } from '@/lib/time-tree/cycleHomework'
import { periodicProgressLabel } from './kidStepCopy'
import { compareTreeTasks } from './sceneState'
import TaskCardList from './TaskCardList'
import { completionPreview, type TaskCompletions } from './useTaskCompletions'

type Props = {
  tree: TreeData
  days: string[]
  onClose: () => void
  onSelect: (id: string) => void
  completions: TaskCompletions
  onAdd: (day: string, name: string, id: string) => Promise<boolean>
  busy: boolean
  message: string
}

const WEEKDAYS = '日一二三四五六'
function dayTitle(day: string): string {
  const date = new Date(day + 'T00:00:00Z')
  return `${date.getUTCMonth() + 1}月${date.getUTCDate()}日 · 周${WEEKDAYS[date.getUTCDay()]}`
}

function dayMood(day: string, today: string): { icon: string; line: string } {
  if (day === today) return { icon: '☀️', line: '今天的小事都在这儿，做完一朵花就开啦。' }
  if (day > today) return { icon: '🌱', line: '这一天还没到。想先做，也可以偷偷开始。' }
  return { icon: '🍃', line: '在这里查看那天的任务和完成记录。' }
}

function cheer(done: number, total: number): string {
  if (!total) return '这一天还是空的，树叶在晒太阳。'
  if (done === 0) return '点右边的箭头看详情，点左边的圆勾记完成。'
  if (done === total) return '全部做完啦，给自己拍拍手！'
  return `已经做完 ${done} 件，还剩 ${total - done} 件。`
}

export default function DayTasksDialog({ tree, days, onClose, onSelect, completions, onAdd, busy, message }: Props) {
  const [goal, setGoal] = useState('')
  const [goalAdded, setGoalAdded] = useState(false)
  const submission = useRef<{ day: string; name: string; id: string } | null>(null)
  async function addGoal(day: string) {
    const name = goal.trim()
    if (!name || busy) return
    if (submission.current?.name !== name || submission.current.day !== day)
      submission.current = { day, name, id: crypto.randomUUID() }
    if (await onAdd(day, name, submission.current.id)) {
      submission.current = null
      setGoal('')
      setGoalAdded(true)
    }
  }
  const dates = [...days].sort()
  const cycles = useMemo(() => cycleHomeworkProgress(tree.steps), [tree.steps])
  const single = dates.length === 1 ? dayMood(dates[0], tree.today) : null
  return (
    <AppDialog
      open
      icon={single?.icon ?? '🌳'}
      title={single ? dayTitle(dates[0]) : '以前留下的任务'}
      description={single?.line ?? '这些日子的事情还挂在树上。'}
      onOpenChange={(open) => { if (!open) onClose() }}
    >
      <Flex direction="column" gap="4">
        {message && <Text size="2" color="red" role="alert">{message}</Text>}
        {dates.map((day) => {
          const steps = tree.steps
            .filter(step => (step.planned ?? step.scheduled) === day && !isWeeklyPartialReceipt(step))
            .sort((a, b) => compareTreeTasks(a, b, tree.today))
          const required = steps.filter((step) => !step.skipped)
          const completed = required.filter(step => completionPreview(step, completions.attemptFor(step)).complete)
          const doneMinutes = completed.reduce((sum, step) => sum + dayPlanMinutes(step), 0)
          const totalMinutes = required.reduce((sum, step) => sum + dayPlanMinutes(step), 0)
          const finished = required.length > 0 && completed.length === required.length
          const endedCycles = [...cycles.entries()].filter(([, item]) => item.step.deadline === day && day < tree.today)
          const mood = dates.length > 1 ? dayMood(day, tree.today) : null
          return (
            <section key={day} aria-label={`${dayTitle(day)} 的任务`}>
              <Flex direction="column" gap="3">
                {mood && (
                  <Flex direction="column" gap="1">
                    <Text size="4" weight="bold">{mood.icon} {dayTitle(day)}</Text>
                    <Text size="2" color="gray">{mood.line}</Text>
                  </Flex>
                )}
                {single && day === tree.today && (
                  <form className="flex items-center gap-2" onSubmit={event => {
                    event.preventDefault()
                    void addGoal(day)
                  }}>
                    <TextField.Root
                      className="min-w-0 flex-1"
                      aria-label="今天的小目标"
                      placeholder="写下想完成的小目标（如：写数学作业）"
                      value={goal}
                      maxLength={120}
                      disabled={busy}
                      onChange={event => {
                        setGoalAdded(false)
                        setGoal(event.target.value)
                      }}
                    >
                      <TextField.Slot aria-hidden="true"><LearningIcon name="crown" /></TextField.Slot>
                    </TextField.Root>
                    <Button type="submit" color="pink" disabled={busy || !goal.trim()}>添加</Button>
                  </form>
                )}
                {single && day === tree.today && goalAdded && !message && (
                  <Text size="2" color="green" role="status">添加成功</Text>
                )}
                {endedCycles.map(([key, { step, done, total }]) => (
                  <StickerCard key={key} tone="paper" size="sm" elevation="flat" radius="md">
                    <Text weight="bold">{step.name}</Text>
                    {step.periodic ? <Flex direction="column" align="start" gap="2">
                      <Text size="2">截止时完成 {periodicProgressLabel(step, 'deadline')}</Text>
                      <Button variant="soft" disabled={busy} onClick={() => onSelect(step.id)}>
                        {step.end || step.skipped ? '查看记录' : '打开原周期补做'}
                      </Button>
                    </Flex> : <Text as="p" size="2" color="gray">周期已结束 · 本周期完成 {done}/{total} 次</Text>}
                  </StickerCard>
                ))}
                {steps.length > 0 ? (
                  <>
                    <div className="grid grid-cols-2 gap-2">
                      <StatTile
                        size="sm"
                        tone={finished ? 'success' : 'accent'}
                        label="🌟 做完了"
                        value={`${completed.length}/${required.length}`}
                        unit="件"
                      />
                      <StatTile
                        size="sm"
                        tone="info"
                        label="计划用时"
                        value={`${doneMinutes}/${totalMinutes}`}
                        unit="分钟"
                        hint="已完成任务 / 全部任务"
                      />
                    </div>
                    <Text size="2">{endedCycles.length > 0 && required.every(step => step.end || isClosedHomeworkCycle(step, tree.today))
                      ? '当天的任务记录在下面。' : cheer(completed.length, required.length)}</Text>
                  </>
                ) : endedCycles.length === 0 ? (
                  <StickerCard tone="info" size="sm" elevation="flat" radius="md">
                    <Text size="3" weight="bold">这一天还是空的，树叶在晒太阳。</Text>
                  </StickerCard>
                ) : null}
                {steps.length > 0 && <TaskCardList tree={tree} steps={steps} cycles={cycles} busy={busy} completions={completions} onSelect={onSelect} />}
              </Flex>
            </section>
          )
        })}
      </Flex>
    </AppDialog>
  )
}
