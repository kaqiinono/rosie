import { supabase } from './supabase'

/** Rebase each write on the latest row so a backup cannot replace another day's results. */
export async function patchWeeklyPlanCloudProgress(
  userId: string,
  planId: string,
  patch: (progress: Record<string, unknown>, planData: unknown) => Record<string, unknown> | null,
): Promise<Record<string, unknown> | null> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data: row, error } = await supabase.from('weekly_plans')
      .select('progress_data, plan_data, updated_at').eq('id', planId).eq('user_id', userId).maybeSingle()
    if (error) throw error
    if (!row) return null
    const progress = row.progress_data && typeof row.progress_data === 'object' && !Array.isArray(row.progress_data)
      ? row.progress_data as Record<string, unknown> : {}
    const next = patch(progress, row.plan_data)
    if (next === null) return progress

    const previous = row.updated_at ? Date.parse(`${row.updated_at}Z`) : 0
    const updatedAt = new Date(Math.max(Date.now(), Number.isFinite(previous) ? previous + 1 : 0)).toISOString()
    const write = supabase.from('weekly_plans').update({ progress_data: next, updated_at: updatedAt })
      .eq('id', planId).eq('user_id', userId)
    const guarded = row.updated_at === null ? write.is('updated_at', null) : write.eq('updated_at', row.updated_at)
    const { data, error: writeError } = await guarded.select('id').maybeSingle()
    if (writeError) throw writeError
    if (data) return next
  }
  throw new Error('计划进度刚刚更新，请重试。')
}
