import type { CalcProblemState, CalcQuestion, MixedOp } from '@rosie/core'
import { makeQuestion, parseSignature } from './calc-ast'
import { blockById } from './calc-blocks'
import { conceptKeyOf } from './calc-concept-key'
import { coverageUniverse } from './calc-coverage'
import type { CurriculumSnapshotMap } from './calc-curriculum-snapshot'
import { hasIndependentAttempt } from './calc-evidence'
import { enumerateFinite, shuffleInPlace } from './calc-finite'
import { assembleMixed } from './calc-mixed'
import { createVariety } from './calc-variety'

interface SelectionHistory {
  problemStates: ReadonlyMap<string, CalcProblemState>
  curriculumSnapshots?: CurriculumSnapshotMap
}

interface DedupeOptions extends SelectionHistory {
  carriedSignatures?: Iterable<string>
  mixedOps?: readonly MixedOp[]
  recentSignatures?: ReadonlySet<string>
  recentConcepts?: ReadonlySet<string>
  recentFacts?: readonly string[]
}

/** A fact practised in a subset is also covered in the combined table and vice versa. */
export function coveredSignatures({
  problemStates,
  curriculumSnapshots,
}: SelectionHistory): Set<string> {
  const covered = new Set<string>()
  for (const [id, snapshot] of curriculumSnapshots ?? []) {
    const universe = coverageUniverse(id)
    if (!universe || snapshot.version !== universe.version || snapshot.universeSize !== universe.size) {
      continue
    }
    for (const i of snapshot.covered) {
      if (Number.isInteger(i) && i >= 0 && i < universe.size) covered.add(universe.signatureAt(i))
    }
  }
  for (const [signature, state] of problemStates) {
    if (hasIndependentAttempt(state)) covered.add(signature)
  }
  return covered
}

interface Slot {
  index: number
  blockId: string
  pool: string[]
}

function reviewPriority(reason: CalcQuestion['selectionReason']): number {
  if (reason === 'mastered-recall' || reason === 'lagging' || reason === 'weak') return 2
  return reason === 'prerequisite-recovery' ? 1 : 0
}

function replacementReason(question: CalcQuestion, defaultReason: CalcQuestion['selectionReason']) {
  const reason = question.selectionReason
  return reason === 'next-difficulty' || reason === 'prerequisite-recovery' ? reason : defaultReason
}

/** Match finite quotas before drawing replacements for open-ended sources. */
export function dedupeSessionQuestions(
  questions: CalcQuestion[],
  options: DedupeOptions,
): CalcQuestion[] {
  const result = questions.slice()
  const covered = coveredSignatures(options)
  const reserved = new Set(options.carriedSignatures)
  const variety = createVariety(options.recentFacts ?? options.recentSignatures ?? [], reserved)
  const usedConcepts = new Set(Array.from(reserved, conceptKeyOf))
  const openSignatures = new Set<string>()
  const concepts = new Map<string, string>()
  function concept(signature: string): string {
    const key = concepts.get(signature) ?? conceptKeyOf(signature)
    concepts.set(signature, key)
    return key
  }
  function penalty(signature: string): number {
    const key = concept(signature)
    return (
      (openSignatures.has(signature) ? 16 : 0) +
      (options.problemStates.get(signature)?.status === 'mastered' ? 8 : 0) +
      (usedConcepts.has(key) ? 2 : 0) +
      (options.recentSignatures?.has(signature) ? 4 : 0) +
      (options.recentConcepts?.has(key) ? 1 : 0)
    )
  }
  // Preserve exact-fact cooldown and overlap priorities before breaking ties
  // by answer, operand and finally the scheduler's original choice.
  function rank(signature: string, blockId?: string) {
    return penalty(signature) * 48 + variety.penalty(signature, blockId)
  }

  const pools = new Map<string, string[]>()
  const slots: Slot[] = []
  const open: number[] = []
  questions.forEach((question, index) => {
    const blockId = question.sourceBlockId
    const universe = blockId && coverageUniverse(blockId)
    if (!blockId || !universe) {
      open.push(index)
      if (!openSignatures.has(question.signature) && !reserved.has(question.signature)) {
        variety.remember(question.signature)
      }
      openSignatures.add(question.signature)
      return
    }
    // Keep scheduled rule examples outside the v1 denominator (e.g. zero).
    if (universe.indexOf(question.signature) === null && !reserved.has(question.signature)) {
      reserved.add(question.signature)
      variety.remember(question.signature)
      usedConcepts.add(concept(question.signature))
      return
    }
    const pool = pools.get(blockId) ?? shuffleInPlace(enumerateFinite(blockId))
    pools.set(blockId, pool)
    slots.push({ index, blockId, pool })
  })

  // Slots of one block have identical edges. Visit each block at most once per
  // augmenting path, moving a broader choice if a narrower pool runs out.
  const owner = new Map<string, Slot>()
  function assign(slot: Slot, practiced?: boolean, visited = new Set<string>()): boolean {
    if (visited.has(slot.blockId)) return false
    visited.add(slot.blockId)
    let best: string | undefined
    let bestScore = Infinity
    for (const signature of slot.pool) {
      if (owner.has(signature) || reserved.has(signature)) continue
      if (practiced !== undefined && covered.has(signature) !== practiced) continue
      const score = rank(signature, slot.blockId) + (signature === questions[slot.index].signature ? 0 : 0.1)
      if (score < bestScore) {
        bestScore = score
        best = signature
      }
    }
    if (!best) {
      for (const signature of slot.pool) {
        const previous = owner.get(signature)
        if (!previous || (practiced !== undefined && covered.has(signature) !== practiced)) continue
        if (assign(previous, practiced, visited)) {
          best = signature
          break
        }
      }
    }
    if (!best) return false
    // An augmenting path can move a fact to another slot without adding it.
    if (!owner.has(best) && !openSignatures.has(best)) variety.remember(best)
    owner.set(best, slot)
    usedConcepts.add(concept(best))
    return true
  }

  slots.sort((a, b) =>
    reviewPriority(questions[b.index].selectionReason) -
      reviewPriority(questions[a.index].selectionReason) || a.pool.length - b.pool.length,
  )
  const review = new Map<string, CalcQuestion['selectionReason']>()
  const pending = slots.filter((slot) => {
    const { signature, selectionReason } = questions[slot.index]
    if (!reviewPriority(selectionReason) || reserved.has(signature) || owner.has(signature)) return true
    owner.set(signature, slot)
    if (!openSignatures.has(signature)) variety.remember(signature)
    review.set(signature, selectionReason)
    usedConcepts.add(concept(signature))
    return false
  })
  // The second pass can move an earlier assignment but never loses a matched
  // signature. Only genuinely exhausted pools reach the repeat pass.
  const unmatched = pending.filter((slot) =>
    !assign(slot, questions[slot.index].selectionReason === 'maintenance'),
  )
  const repeats = unmatched.filter((slot) => !assign(slot))

  function put(slot: Slot, signature: string, repeat: boolean) {
    const question = questions[slot.index]
    // An overlapping block can take ownership of an identical original. Its
    // evidence still belongs to the scheduled review for this exact fact.
    const same = signature === question.signature
    if (same && !repeat && !review.has(signature) && question.selectionReason !== 'fallback') {
      return
    }
    const replacement = same
      ? question
      : makeQuestion(parseSignature(signature), question.level, question.category, question.coinBase)
    const reason = review.get(signature) ??
      replacementReason(question, covered.has(signature) ? 'maintenance' : 'coverage')
    result[slot.index] = {
      ...replacement,
      sourceBlockId: slot.blockId,
      selectionReason: repeat ? 'fallback' : reason,
    }
  }
  for (const [signature, slot] of owner) put(slot, signature, false)
  const frequency = new Map<string, number>()
  for (const slot of repeats) {
    const available = slot.pool.filter((signature) => !reserved.has(signature))
    const pool = available.length ? available : slot.pool
    const signature = pool.reduce((a, b) =>
      (frequency.get(a) ?? 0) <= (frequency.get(b) ?? 0) ? a : b,
    )
    frequency.set(signature, (frequency.get(signature) ?? 0) + 1)
    put(slot, signature, true)
  }

  for (const signature of owner.keys()) reserved.add(signature)
  open.sort((a, b) => reviewPriority(questions[b].selectionReason) - reviewPriority(questions[a].selectionReason))
  for (const index of open) {
    const original = questions[index]
    if (reserved.has(original.signature)) {
      const block = original.sourceBlockId && blockById(original.sourceBlockId)
      const mixed = options.mixedOps?.find((op) => op.id === original.sourceMixedOpId)
      let replacement: CalcQuestion | undefined
      let bestScore = Infinity
      for (let attempt = 0; attempt < 12 && bestScore > 0; attempt++) {
        const candidate = block ? block.generateSingle() : mixed ? assembleMixed(mixed, reserved) : null
        if (!candidate) break
        if (reserved.has(candidate.signature)) continue
        const score = rank(candidate.signature, original.sourceBlockId)
        if (score < bestScore) {
          bestScore = score
          replacement = candidate
        }
      }
      if (replacement && !openSignatures.has(replacement.signature)) variety.remember(replacement.signature)
      result[index] = replacement
        ? {
            ...replacement,
            sourceBlockId: original.sourceBlockId,
            sourceMixedOpId: original.sourceMixedOpId,
            selectionReason: replacementReason(original, 'random-fill'),
          }
        : { ...original, selectionReason: 'fallback' }
    }
    reserved.add(result[index].signature)
    usedConcepts.add(concept(result[index].signature))
  }
  return result
}
