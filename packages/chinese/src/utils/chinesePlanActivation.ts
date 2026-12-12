import { refreshSessionStore, supabase } from '@rosie/core'

export type ChinesePlanKind = 'roadmap' | 'special'

export async function refreshChinesePlanLists(owner: string) {
  await Promise.allSettled([
    refreshSessionStore('chinese_roadmap_plans', owner),
    refreshSessionStore('chinese_special_plans', owner),
    refreshSessionStore('chinese_special_plan_progress', owner),
  ])
}

export async function setChinesePlanActive(owner: string, kind: ChinesePlanKind, id: string, active: boolean) {
  const { error } = await supabase.rpc('set_chinese_plan_active', {
    p_kind: kind,
    p_plan_id: id,
    p_active: active,
  })
  if (error) throw error
  await refreshChinesePlanLists(owner)
}
