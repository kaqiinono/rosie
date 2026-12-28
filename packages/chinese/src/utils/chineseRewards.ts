import { capturePracticeGain } from '@rosie/rewards/practice-gains'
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

export async function creditCharacters(owner: string, book: ChineseBookSlug, keys: string[],
  run?: { scope:string; startedAt:string }) {
  if (!keys.length) return
  const gain = capturePracticeGain(owner,'chinese','characters')
  const at = run?.startedAt ?? new Date().toISOString()
  const args = {
    p_owner: owner, p_plan: null, p_book: book, p_scope: run ? 'live:'+run.scope+':'+keys[0] : 'standalone:' + crypto.randomUUID(),
    p_started_at: at, p_finished_at: run ? new Date().toISOString() : at, p_keys: keys, p_ordered: [], p_runs: [],
  }
  const result = await supabase.rpc('settle_chinese_practice_v3', args)
  const { data, error } = result.error && !result.status
    ? await supabase.rpc('settle_chinese_practice_v3', args) : result
  if (error) throw error
  if (data?.amount) gain(args.p_scope,at)
  refreshChineseRewards(owner)
}
