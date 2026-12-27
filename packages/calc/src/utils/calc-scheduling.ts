import type { CalcProblemState, CalcQuestion, MixedOp } from '@rosie/core'
import { constrainedSignatures, multiDivisionSampler, type CalcBlock } from './calc-blocks'
import { parseSignature } from './calc-ast'
import { addHasCarry, subHasBorrow } from './calc-block-gens'
import { conceptKeyOf } from './calc-concept-key'
import { coverageUniverse } from './calc-coverage'
import { enumerateFinite, shuffleInPlace } from './calc-finite'
import { isRecallDue } from './calc-mastery'
import { assembleMixed, matchesMixed } from './calc-mixed'
import { isReorderSkeleton } from './calc-reorder'
import { replayQuestion } from './calc-question-replay'
import { mixedStructureModels, structureCoverageModels } from './calc-structure-coverage'
import type { MixingStage } from './calc-progression'
import { createVariety } from './calc-variety'

export type Source =
  | { kind: 'block'; block: CalcBlock; adaptiveLane?: 'next' }
  | { kind: 'mixed'; op: MixedOp }

export interface SelectionContext {
  states: Map<string, CalcProblemState>
  covered: Set<string>
  reserved: Set<string>
  recentSignatures: Set<string>
  recentConcepts: Set<string>
  variety?: ReturnType<typeof createVariety>
  today: string
  structureCells?: Map<string, Set<string>>
}

export type RecentRound = { questionLog?: { signature?: string }[] }

export function recentPractice(sessions: RecentRound[] = []) {
  const recentSignatures = new Set<string>()
  const recentConcepts = new Set<string>()
  const recentFacts: string[] = []
  for (const session of sessions.slice(0, 3)) {
    const round = new Set<string>()
    for (const { signature } of session.questionLog ?? []) {
      if (!signature) continue
      round.add(signature)
      recentSignatures.add(signature)
      recentConcepts.add(conceptKeyOf(signature))
    }
    recentFacts.push(...round)
  }
  return { recentSignatures, recentConcepts, recentFacts }
}

// New / weak / maintenance / due. Randomized rounding leaves even one-slot
// sources a chance to rotate through all four pools across sessions.
const shares = {
  initial: [60, 25, 10, 5],
  stabilized: [35, 35, 20, 10],
  graduated: [10, 30, 30, 30],
} as const

export function practiceQuotas(count: number, stage: MixingStage) {
  let carry = Math.random()
  return shares[stage].map((percent) => {
    const ideal = count * percent / 100 + carry
    const n = Math.floor(ideal)
    carry = ideal - n
    return n
  })
}

export function isWeakFormula(state: CalcProblemState): boolean {
  return !!state.needsRemediation || state.status === 'forced' || state.status === 'review' ||
    state.status === 'lagging' || state.consecutiveWrong > 0 ||
    (state.status !== 'mastered' && state.proficiency <= 2 && state.attemptCount >= 3)
}

function weakness(state: CalcProblemState) {
  return Number(!!state.needsRemediation) * 10 + Math.min(state.consecutiveWrong, 3) * 2 +
    Number(state.status === 'lagging' || state.status === 'review') * 3 - state.proficiency
}

function cooldown(signature: string, context: SelectionContext) {
  if (context.recentSignatures.has(signature)) return 2
  return context.recentConcepts.has(conceptKeyOf(signature)) ? 1 : 0
}

export function sourceMatches(source: Source, state: CalcProblemState) {
  if (source.kind === 'mixed') {
    return state.mixedOpId === source.op.id && matchesMixed(source.op, state.signature)
  }
  const block = source.block
  const universe = coverageUniverse(block.id)
  if (universe) return universe.indexOf(state.signature) !== null
  if (state.blockId !== block.id) return false
  if (block.id === 'add:100b' || block.id === 'sub:100b' || block.id === 'dec:divInt') {
    const ast = parseSignature(state.signature)
    if (typeof ast === 'number' || typeof ast.left !== 'number' || typeof ast.right !== 'number') return false
    if (block.id === 'dec:divInt') return !Number.isInteger(ast.left)
    return block.id === 'add:100b' ? addHasCarry(ast.left, ast.right) : subHasBorrow(ast.left, ast.right)
  }
  return true
}

/** Sample several valid proposals and prefer missing or less common structure
 * cells. Re-score after each pick so the whole round fills different gaps. */
function structureSampler(
  source: Source, history: CalcProblemState[], context: SelectionContext,
  variety: ReturnType<typeof createVariety>,
) {
  const model = source.kind === 'block'
    ? structureCoverageModels().find((item) => item.id === source.block.id)
    : mixedStructureModels([source.op])[0]
  const hits = new Map<string, number>()
  // Within a reorder skill, favour new examples of a pattern the learner
  // struggles with. The weak pool separately repeats the exact mistakes.
  const weakHits = source.kind === 'mixed' && isReorderSkeleton(source.op.skeleton)
    ? new Map<string, number>() : null
  if (model) {
    for (const key of context.structureCells?.get(model.id) ?? []) hits.set(key, 1)
    for (const state of history) {
      if (!context.covered.has(state.signature)) continue
      for (const key of model.classify(state.signature)) {
        hits.set(key, (hits.get(key) ?? 0) + 1)
        if (weakHits && isWeakFormula(state)) weakHits.set(key, (weakHits.get(key) ?? 0) + 1)
      }
    }
  }
  const block = source.kind === 'block' ? source.block : undefined
  // Three rounds can span a whole small pool. Keep recent formulas behind
  // equally varied choices, but below the cost of repeating an answer today.
  const cooldownWeight = block?.candidatePairs ? 3 : 10
  function historyCost(signature: string) {
    return (context.covered.has(signature) ? 1000 : 0) + cooldown(signature, context) * cooldownWeight
  }
  // div:multi already restricts each draw to the least-used quotient groups.
  const signatures = block?.candidatePairs ? constrainedSignatures(block) : undefined
  const pool = signatures?.map(signature => ({
    question: replayQuestion({ signature, blockId: block?.id, level: 0 })!,
    keys: model?.classify(signature) ?? [],
    cost: historyCost(signature),
  }))
  // A two-example factor (e.g. ×9 without carry) must not get the same
  // repeated coverage pressure as a factor with dozens of possible facts.
  const capacities = new Map<string, number>()
  for (const { keys } of pool ?? []) {
    for (const key of keys) capacities.set(key, (capacities.get(key) ?? 0) + 1)
  }
  const draws = block?.group === 'fraction' ? 24 : 12
  const gapBonus = pool || block?.group === 'fraction' ? 4 : 50
  return (used: Set<string>) => {
    const generate = source.kind === 'mixed'
      ? () => assembleMixed(source.op, used)
      : source.block.id === 'div:multi' ? multiDivisionSampler(used) : source.block.generateSingle
    if (!generate) return undefined
    let best: CalcQuestion | undefined
    let bestScore = -Infinity
    let bestKeys: string[] = []
    for (let i = 0; i < (pool?.length ?? draws); i++) {
      const candidate = pool?.[i]
      const q = candidate?.question ?? (source.kind === 'block'
        ? { ...generate(), sourceBlockId: source.block.id }
        : { ...generate(), sourceMixedOpId: source.op.id })
      if (candidate && used.has(q.signature)) continue
      const keys = candidate?.keys ?? model?.classify(q.signature) ?? []
      let score = -(used.has(q.signature) ? 10000 : 0) - (candidate?.cost ?? historyCost(q.signature))
      score -= variety.penalty(q.signature, block?.id)
      if (pool || block?.group === 'fraction') score += Math.random()
      for (const key of keys) {
        const n = hits.get(key) ?? 0
        const weight = Math.min(1, (capacities.get(key) ?? 12) / 12)
        score += weight * (n ? (1 + (weakHits?.get(key) ?? 0)) / n : gapBonus)
      }
      if (score > bestScore) {
        best = q
        bestScore = score
        bestKeys = keys
      }
    }
    for (const key of bestKeys) hits.set(key, (hits.get(key) ?? 0) + 1)
    return best
  }
}

export function scheduleSource(
  source: Source,
  count: number,
  stage: MixingStage,
  context: SelectionContext,
  drill = false,
): CalcQuestion[] {
  const blockId = source.kind === 'block' ? source.block.id : undefined
  const universe = blockId ? coverageUniverse(blockId) : null
  const used = new Set(context.reserved)
  const variety = context.variety ?? createVariety(context.recentSignatures, used)
  const out: CalcQuestion[] = []
  const history = [...context.states.values()].filter((state) =>
    !used.has(state.signature) && sourceMatches(source, state))
  const [fresh, weak, maintain, recall] = practiceQuotas(count, stage)
  const weakPool: CalcProblemState[] = []
  const duePool: CalcProblemState[] = []
  const maintenance: CalcProblemState[] = []
  for (const state of history) {
    if (isRecallDue(state, context.today)) duePool.push(state)
    else if (isWeakFormula(state)) weakPool.push(state)
    else if (state.status !== 'mastered') maintenance.push(state)
  }
  const oldest = (a: CalcProblemState, b: CalcProblemState) => a.updatedAt.localeCompare(b.updatedAt)
  weakPool.sort((a, b) => weakness(b) - weakness(a) || oldest(a, b))
  duePool.sort(oldest)
  maintenance.sort((a, b) => cooldown(a.signature, context) - cooldown(b.signature, context) || oldest(a, b))

  function take(pool: CalcProblemState[], quota: number, reason: CalcQuestion['selectionReason']) {
    for (const state of pool) {
      if (quota <= 0 || out.length >= count) break
      if (used.has(state.signature)) continue
      const q = replayQuestion(blockId ? { ...state, blockId } : state)
      if (!q) continue
      used.add(q.signature)
      variety.remember(q.signature)
      out.push({ ...q, selectionReason: reason === 'weak' && state.status === 'lagging' ? 'lagging' : reason })
      quota--
    }
  }

  const all = universe ? shuffleInPlace(enumerateFinite(universe.blockId)) : []
  const missing = all.filter((signature) => !context.covered.has(signature) && !used.has(signature))
  const sample = universe ? null : structureSampler(source, history, context, variety)
  function takeNew(quota: number) {
    while (out.length < count && quota-- > 0) {
      const signature = variety.draw(missing, blockId)
      const q = signature ? replayQuestion({ signature, blockId, level: 0 }) : sample?.(used)
      if (!q) break
      if (used.has(q.signature) && signature) continue
      used.add(q.signature)
      variety.remember(q.signature)
      // Open-ended pools cannot prove a formula is unseen from a bounded history.
      out.push({ ...q, selectionReason: universe ? 'coverage' : 'random-fill' })
    }
  }

  // Breakthrough drills exhaust missing facts first. In a daily round, hold
  // room for both overdue retrievals and genuinely new material.
  const newQuota = missing.length && count >= 2 ? Math.max(1, fresh) : fresh
  takeNew(drill ? count : newQuota)
  take(duePool, recall, 'mastered-recall')
  take(weakPool, weak, 'weak')
  take(maintenance.filter((state) => !context.recentSignatures.has(state.signature)), maintain, 'maintenance')
  takeNew(count - out.length)
  take(duePool, count, 'mastered-recall')
  take(weakPool, count, 'weak')
  take(maintenance, count, 'maintenance')
  // Only a finite universe can still be short. Global matching redistributes
  // competing sub-tables and marks any unavoidable duplicates.
  for (const signature of all) {
    if (out.length >= count) break
    if (used.has(signature)) continue
    const q = replayQuestion({ signature, blockId, level: 0 })
    if (q) out.push({ ...q, selectionReason: 'maintenance' })
  }
  while (out.length < count && all.length) {
    const signature = all[out.length % all.length]
    out.push({ ...replayQuestion({ signature, blockId, level: 0 })!, selectionReason: 'fallback' })
  }
  return out
}
