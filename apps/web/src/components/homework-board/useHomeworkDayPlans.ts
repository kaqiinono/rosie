'use client'

import { useMemo } from 'react'
import { englishWeeklyPlansStore } from '@rosie/english/hooks/useWeeklyPlan'
import { useHomeworkData } from '@rosie/tasks'
import { isDailyEnglishPlanPath } from '@/components/time-tree/weeklyPlanPractice'
import type { TreeData } from '@/lib/time-tree/types'
import { homeworkDayPlans, type HomeworkDayPlans } from './dailyPlan'
import { makeFormalBoardTasks } from './formalPlan'

export function useHomeworkDayPlans(tree: TreeData | null): HomeworkDayPlans {
  const homework = useHomeworkData()
  const hasWordPlan = homework.data.some(item => {
    const path = item.practice_binding?.path
    return isDailyEnglishPlanPath(path) || path?.startsWith('/english/words/weekly/')
  })
  const wordPlans = englishWeeklyPlansStore.useSessionData(tree && hasWordPlan ? homework.user : null)
  const plans = wordPlans.error ? undefined : wordPlans.data
  const loading = homework.isLoading || hasWordPlan && wordPlans.isLoading
  return useMemo(() => tree && !loading ? homeworkDayPlans(makeFormalBoardTasks(homework.data, tree, plans)) : new Map(),
    [tree, loading, homework.data, plans])
}
