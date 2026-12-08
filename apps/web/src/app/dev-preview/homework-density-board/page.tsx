'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { useAuth, useImmersive } from '@rosie/core'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { useHomeworkData, useTimetableData } from '@rosie/tasks'
import { LoadingOverlay } from '@rosie/ui'
import { Button } from '@rosie/ui/themes'
import { useTimeTree } from '@/components/time-tree/useTimeTree'
import { isDailyEnglishPlanPath } from '@/components/time-tree/weeklyPlanPractice'
import { dayOf } from '@/lib/time-tree/types'
import BoardFrame from '@/components/homework-board/BoardFrame'
import { makeBoardTasks } from '@/components/homework-board/plan'

export default function HomeworkDensityBoardPreview() {
  const { loading } = useAuth()
  const { setIsImmersive } = useImmersive()
  const homework = useHomeworkData()
  const timetable = useTimetableData()
  const scene = useTimeTree()
  const hasWordPlan = homework.data.some(item => item.enabled &&
    (isDailyEnglishPlanPath(item.practice_binding?.path) || item.practice_binding?.path.startsWith('/english/words/weekly/')))
  const wordPlans = englishWeeklyPlansStore.useSessionData(hasWordPlan ? homework.user : null)

  useEffect(() => {
    setIsImmersive(true)
    return () => setIsImmersive(false)
  }, [setIsImmersive])

  if (loading || homework.isLoading || timetable.isLoading || (hasWordPlan && wordPlans.isLoading) ||
      (homework.user && !homework.error && scene.isLoading && !scene.tree)) {
    return <main className="flex h-dvh flex-col"><LoadingOverlay visible placement="content" /></main>
  }
  if (!homework.user || homework.error) {
    return <main className="grid h-dvh place-content-center gap-3 text-center">
      <p>{homework.error ? '作业读取失败。' : '登录后查看自己的作业。'}</p>
      {Boolean(homework.error) && <Button type="button" onClick={() => void homework.refresh().catch(() => undefined)}>重试</Button>}
      <Button asChild variant="soft"><Link href="/demos">返回 Demo 总入口</Link></Button>
    </main>
  }

  const today = scene.tree?.today ?? dayOf(new Date())
  const seed = makeBoardTasks(homework.data, scene.tree, today, wordPlans.error ? undefined : wordPlans.data)
  return <BoardFrame key={homework.user.id} account={homework.user.id} seed={seed} today={today}
    timetable={timetable.error ? null : timetable.data} homework={homework.data} scene={scene} />
}
