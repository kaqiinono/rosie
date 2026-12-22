'use client'

import { useMemo } from 'react'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { useHomeworkData } from '@rosie/tasks'
import { isDailyEnglishPlanPath } from '@/components/time-tree/weeklyPlanPractice'
import type { TreeData } from '@/lib/time-tree/types'
import { homeworkDayPlans, type HomeworkDayPlans } from './dailyPlan'
import { makeFormalBoardTasks } from './formalPlan'

export function useHomeworkDayPlans(tree: TreeData | null): HomeworkDayPlans {
  return useHomeworkDayPlanData(tree).plans
}

export function useHomeworkDayPlanData(tree: TreeData | null) {
  const homework = useHomeworkData()
  const hasWordPlan = homework.data.some(item => {
    const path = item.practice_binding?.path
    return isDailyEnglishPlanPath(path) || path?.startsWith('/english/words/weekly/')
  })
  const wordPlans = englishWeeklyPlansStore.useSessionData(tree && hasWordPlan ? homework.user : null)
  const plans = wordPlans.error ? undefined : wordPlans.data
  const loading = homework.isLoading || hasWordPlan && wordPlans.isLoading
  const days = useMemo<HomeworkDayPlans>(() => tree && !loading ? homeworkDayPlans(makeFormalBoardTasks(homework.data, tree, plans)) : new Map(),
    [tree, loading, homework.data, plans])
  function retry() {
    if (homework.error) void homework.refresh().catch(() => {})
    if (wordPlans.error && homework.user) void englishWeeklyPlansStore.refreshInBackground(homework.user.id).catch(() => {})
  }
  return { plans: days, homework, loading, error: homework.error || wordPlans.error, retry }
}
