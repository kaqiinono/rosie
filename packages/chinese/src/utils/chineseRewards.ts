import { refreshSessionStore, supabase } from '@rosie/core'
import type { ChineseBookSlug } from './chinese-books'

const pending = new Map<string, ReturnType<typeof setTimeout>>()

// Grading can finish just after the submission. Coalesce both wallet reads.
export function refreshChineseRewards(owner: string) {
  clearTimeout(pending.get(owner))
  pending.set(owner, setTimeout(() => {
    pending.delete(owner)
    void Promise.allSettled(['calc_wallet', 'spirit_pets'].map(key => refreshSessionStore(key, owner)))
  }, 800))
}

export async function creditCharacters(owner: string, book: ChineseBookSlug, keys: string[]) {
  if (!keys.length) return
  const at = new Date().toISOString()
  const args = {
    p_owner: owner, p_plan: null, p_book: book, p_scope: 'standalone:' + crypto.randomUUID(),
    p_started_at: at, p_finished_at: at, p_keys: keys, p_ordered: [], p_runs: [],
  }
  const result = await supabase.rpc('settle_chinese_practice_v3', args)
  const { error } = result.error && !result.status
    ? await supabase.rpc('settle_chinese_practice_v3', args) : result
  if (error) throw error
  refreshChineseRewards(owner)
}
