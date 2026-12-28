import { supabase } from '@rosie/core'
import type { WeeklyPlan } from '@rosie/core'
import { planFromRow } from '@rosie/english/hooks/useWeeklyPlan'
import { discardChangedPlanDraft } from '@rosie/english/utils/weeklyPlanProgress'

export async function loadWeeklyPlanById(
  userId: string,
  planId: string,
): Promise<WeeklyPlan | null> {
  try {
    const readStarted = Date.now()
    const { data, error } = await supabase
      .from('weekly_plans')
      .select('id, week_start, unit, lesson, week_start_day, new_words_per_day, plan_data, progress_data, plan_kind')
      .eq('user_id', userId)
      .eq('id', planId)
      .single()
    if (error || !data) return null
    const plan = planFromRow(data)
    discardChangedPlanDraft(userId, plan, readStarted)
    return plan
  } catch {
    return null
  }
}
