import { createUserSessionStore, refreshSessionStore, supabase } from '@rosie/core'
import type { SpecialScope } from './selection'

type SpecialPlanRow = Pick<SpecialScope, 'units' | 'kinds'> & {
  id: string
  title: string
  book_slug: SpecialScope['book']
  practice_order: SpecialScope['order']
  lesson_keys: string[] | null
}

export type ChineseSpecialPlan = SpecialScope & { id: string; title: string }

const PLAN_SELECT = 'id, title, book_slug, units, kinds, practice_order, lesson_keys'

function toPlan({ book_slug, practice_order, lesson_keys, ...fields }: SpecialPlanRow): ChineseSpecialPlan {
  return { ...fields, book: book_slug, order: practice_order, lessonKeys: lesson_keys ?? undefined }
}

export const chineseSpecialPlansStore = createUserSessionStore<ChineseSpecialPlan[]>('chinese_special_plans', {
  empty: [],
  fetch: async (owner) => {
    const { data, error } = await supabase.from('chinese_special_plans')
      .select(PLAN_SELECT)
      .eq('user_id', owner)
      .is('archived_at', null)
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data as SpecialPlanRow[]).map(toPlan)
  },
})

function updateLoadedPlans(owner: string, update: (plans: ChineseSpecialPlan[]) => ChineseSpecialPlan[]) {
  const { status } = chineseSpecialPlansStore.getSnapshot(owner)
  if (status === 'ready') chineseSpecialPlansStore.patchSessionData(owner, update)
  if (status === 'loading') {
    void refreshSessionStore(chineseSpecialPlansStore.storeKey, owner).catch(() => undefined)
  }
}

export async function createChineseSpecialPlan(owner: string, id: string, title: string, scope: SpecialScope) {
  const { error } = await supabase.from('chinese_special_plans').upsert({
    id,
    user_id: owner,
    title,
    book_slug: scope.book,
    units: scope.units,
    lesson_keys: scope.lessonKeys ?? null,
    kinds: scope.kinds,
    practice_order: scope.order,
  }, { onConflict: 'user_id,id', ignoreDuplicates: true })
  if (error) throw error

  updateLoadedPlans(owner, plans => [
    { id, title, ...scope },
    ...plans.filter(plan => plan.id !== id),
  ])
}

export async function archiveChineseSpecialPlan(owner: string, id: string) {
  const { error } = await supabase.from('chinese_special_plans')
    .update({ archived_at: new Date().toISOString() })
    .eq('user_id', owner)
    .eq('id', id)
    .is('archived_at', null)
  if (error) throw error

  updateLoadedPlans(owner, plans => plans.filter(plan => plan.id !== id))
}
