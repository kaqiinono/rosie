import { supabase, type WordEntry } from '@rosie/core'
import { planLevelLookup, type PlanLevelMap, type WordProgress } from './planQuestionPairs'

/** Read a fresh, owner-scoped snapshot for a new round or the visible day.
 * Only a successful lookup with no row means Lv1. */
export async function readEnglishPlanLevels(owner: string, entries: WordEntry[], vocabulary: WordEntry[]): Promise<PlanLevelMap> {
  const lookup = planLevelLookup(entries, vocabulary)
  const keys = [...lookup.keys()]
  const levels = new Map<string, WordProgress>()
  // Each shared key contains two UUIDs. Bound the length of the PostgREST URL.
  // A whole-textbook preview can contain thousands of keys. Page through the
  // learner's saved levels once instead of issuing hundreds of small requests.
  const bulk = keys.length > 128
  const size = bulk ? 500 : 32
  for (let i = 0; bulk || i < keys.length; i += size) {
    const query = supabase.from('english_plan_levels')
      .select('level_key,level,mastered,answered_at,a_count,b_count,e_count,f_count')
      .eq('user_id', owner)
    const { data, error } = await (bulk ? query.order('level_key').range(i, i + size - 1)
      : query.in('level_key', keys.slice(i, i + size)))
    if (error || !data) throw new Error('暂时无法读取单词练习等级，请重试。')
    for (const row of data) {
      const key = lookup.get(row.level_key)
      if (!key) continue
      const at = Date.parse(row.answered_at)
      const current = levels.get(key)
      if (current && (current.at > at || (current.at === at && row.level_key !== key))) continue
      levels.set(key, {
        level: row.level, mastered: row.mastered, at,
        A: row.a_count, B: row.b_count, E: row.e_count, F: row.f_count,
      })
    }
    if (bulk && data.length < size) break
  }
  return levels
}
