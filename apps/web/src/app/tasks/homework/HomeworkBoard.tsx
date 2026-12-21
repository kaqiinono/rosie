'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { useTimetableData, type Homework } from '@rosie/tasks'
import { LoadingOverlay } from '@rosie/ui'
import ScheduledPages from '@/components/workbook/ScheduledPages'
import { Button, Flex, Text } from '@rosie/ui/themes'
import BoardPanel, { defaultBoardDates } from '@/components/homework-board/BoardPanel'
import { makeFormalBoardTasks } from '@/components/homework-board/formalPlan'
import { useTreeHistory, type TreeController } from '@/components/time-tree/useTimeTree'
import { isDailyEnglishPlanPath } from '@/components/time-tree/weeklyPlanPractice'
import { PRACTICE_SCHEDULE_VERSION, type TreeData } from '@/lib/time-tree/types'

export default function HomeworkBoard({ account, homework, scene, onAdd }: {
  account: string
  homework: Homework[]
  scene: TreeController
  onAdd: () => void
}) {
  const [visibleDates, setVisibleDates] = useState<string[]>([])
  const syncAttempt = useRef<string | null>(null)
  const today = scene.tree?.today
  const dates = useMemo(() => today ? [...defaultBoardDates(today), ...visibleDates] : [], [today, visibleDates])
  const history = useTreeHistory(scene, dates)
  const timetable = useTimetableData()
  const hasWordPlan = homework.some(item => {
    const path = item.practice_binding?.path
    return isDailyEnglishPlanPath(path) || path?.startsWith('/english/words/weekly/')
  })
  const wordPlans = englishWeeklyPlansStore.useSessionData(hasWordPlan ? scene.user : null)
  const plans = wordPlans.error ? undefined : wordPlans.data
  const projectedTree = history.tree ?? scene.tree
  const seed = useMemo(() => projectedTree ? makeFormalBoardTasks(homework, projectedTree, plans) : null, [homework, projectedTree, plans])
  const historySteps = useMemo(() => {
    const liveIds = new Set(scene.tree?.steps.map(step => step.id))
    return history.tree?.steps.filter(step => !liveIds.has(step.id)) ?? []
  }, [history.tree, scene.tree])
  const project = useCallback((tree: TreeData) => {
    const steps = new Map(tree.steps.map(step => [step.id, step]))
    for (const step of historySteps) {
      if (!steps.has(step.id)) steps.set(step.id, step)
    }
    return makeFormalBoardTasks(homework, { ...tree, steps: [...steps.values()] }, plans)
  }, [historySteps, homework, plans])

  useEffect(() => {
    if (!scene.tree || scene.busy || (scene.tree.practiceScheduleVersion ?? 0) >= PRACTICE_SCHEDULE_VERSION) return
    const attempt = `${account}/${scene.revision}`
    if (syncAttempt.current === attempt) return
    syncAttempt.current = attempt
    void scene.run({ kind: 'sync' })
  }, [account, scene])

  if (!today || !seed || (hasWordPlan && wordPlans.isLoading) || timetable.isLoading) {
    if (scene.isLoading || today || (hasWordPlan && wordPlans.isLoading) || timetable.isLoading) {
      return <div className="relative flex min-h-[50dvh] flex-col"><LoadingOverlay visible placement="content" /></div>
    }
    return <Flex role="alert" align="center" justify="center" wrap="wrap" gap="3" p="4">
      <Text>{scene.message || '作业进度读取失败。'}</Text>
      <Button type="button" variant="soft" onClick={scene.retry}>重试</Button>
    </Flex>
  }

  return <>
    <ScheduledPages today={today} board/>
    {scene.tree && !history.tree && !history.isLoading && history.message && <Flex role="alert" align="center" gap="3" p="3">
      <Text size="2">{history.message}</Text>
      <Button type="button" size="1" variant="soft" onClick={history.retry}>重试</Button>
    </Flex>}
    <BoardPanel key={account} mode="formal" account={account} seed={seed} today={today} homework={homework} scene={history}
      timetable={timetable.error ? null : timetable.data} project={project} onAdd={onAdd} onVisibleDates={setVisibleDates}
      onSaveHomeworkTime={timetable.saveHomeworkTime} />
  </>
}
