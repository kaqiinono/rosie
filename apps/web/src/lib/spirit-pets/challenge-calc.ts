import type { CalcQuestion, MixedOp } from '@rosie/core'
import { assembleMixed, blockById, isMixedOpValid, matchesMixed, normalizeMixedOps, normalizeSelectedBlocks, storedCalcSources, replayQuestion, restoreInverseDisplay } from '@rosie/calc/utils/spirit-questions'
import type { Bank } from './challenge-bank'
import { arithmeticPrompt, shuffle, type Question } from './questions'

export async function calcBank({ db, owner, rule, pool, evidence }: Bank) {
  const custom = rule.sources.includes('strategy')
  let sources = storedCalcSources({ selected_blocks: pool.blocks.map(b => typeof b === 'string' ? b : b.id), mixed_ops: pool.mixed })
  if (custom) {
    const id = rule.filters.strategy?.[0]
    const query = db.from('calc_settings').select('selected_blocks,mixed_ops').eq('user_id',owner)
    const { data, error } = await (id ? query.eq('id',id) : query.eq('is_active',true)).maybeSingle()
    if (error) throw error
    if (!data) return []
    sources = storedCalcSources(data)
  }
  const mixed = normalizeMixedOps(sources.mixedOps)
  const allowed = new Set(normalizeSelectedBlocks(sources.selectedBlocks).map(b => b.id))
  const ops = new Map<string,MixedOp>(mixed.filter(m => m.enabled && isMixedOpValid(m)).map(m => [m.id,m]))
  const restricted = custom || allowed.size || ops.size
  const items: Question[] = []
  const generators = new Map<string,() => CalcQuestion>()
  function register(block?: string, mixedId?: string) {
    const op = mixedId && ops.get(mixedId)
    const spec = block && blockById(block)
    if (op) generators.set(op.id,() => ({ ...assembleMixed(op), sourceMixedOpId: op.id }))
    else if (spec) generators.set(spec.id,() => ({ ...spec.generateSingle(), sourceBlockId: spec.id }))
  }
  function accept(key: string, block?: string, mixedId?: string) {
    const op = mixedId && ops.get(mixedId)
    return mixedId ? !!op && matchesMixed(op,key) : !restricted || !!block && allowed.has(block)
  }
  if (custom) {
    for (const id of allowed) register(id)
    for (const id of ops.keys()) register(undefined,id)
  }
  for (const item of pool.calc) {
    try {
      if (!accept(item.key,item.block,item.mixed)) continue
      const q = replayQuestion({ signature: item.key, level: item.level === 99 ? 'C' : item.level,
        blockId: item.block, mixedOpId: item.mixed })
      if (!q) continue
      if (item.answer?.kind === 'int') {
        const display = restoreInverseDisplay(item.key,item.answer)
        if (display) Object.assign(q,{ display, answer: item.answer })
      }
      items.push({ ...arithmeticPrompt(q), topic: item.mixed || item.block })
      register(item.block,item.mixed)
    } catch { /* Retired formats are unavailable for replay. */ }
  }
  // Generated questions have no regular calc session. Keep their original attribution for retries.
  for (const q of evidence.previous) {
    if (accept(q.key,q.sourceBlockId,q.sourceMixedOpId)) items.push(q)
  }
  const fresh = shuffle([...generators])
  for (let i = 0; fresh.length && i < Math.max(100,fresh.length * 3); i++) {
    const [topic,generate] = fresh[i % fresh.length]
    try { items.push({ ...arithmeticPrompt(generate()), topic }) }
    catch { /* A mixed source may have no valid combination. */ }
  }
  return items
}
