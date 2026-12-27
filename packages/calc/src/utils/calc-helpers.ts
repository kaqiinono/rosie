import { todayStr } from '@rosie/core/calendar'
import { BLOCKS, blockById, VERTICAL_BLOCK_IDS } from './calc-blocks'
import { addHasCarry, hasAnyCarry, subHasBorrow } from './calc-block-gens'
import { parseSignature } from './calc-ast'
import { isMixedOpValid, matchesMixed } from './calc-mixed'
import { toInverseQuestion } from './calc-inverse'
import { coverageUniverse } from './calc-coverage'
import {
  evaluateBlockProgression,
  allocateMixingCounts,
  MIXING_STAGES,
  mixingStageFromProgression,
  progressionFactor,
  suggestedSuccessors,
  type BlockProgression,
} from './calc-progression'
import { CALC_FEATURES } from './calc-features'
import type { CurriculumSnapshotMap } from './calc-curriculum-snapshot'
import { maxRetryCeiling } from './calc-session-policy'
import { allocatePercentages } from './calc-planned-question-count'
import { shuffleInPlace, enumerateFinite } from './calc-finite'
import { coveredSignatures, dedupeSessionQuestions } from './calc-session-dedupe'
import { ruleSignatures } from './calc-rule-coverage'
import { createVariety } from './calc-variety'
import { isRecallDue } from './calc-mastery'
import { replayQuestion } from './calc-question-replay'
import { isWeakFormula, recentPractice, scheduleSource, sourceMatches, type Source, type RecentRound } from './calc-scheduling'
import type {
  CalcCategory,
  CalcLevel,
  CalcMistake,
  CalcOp,
  CalcProblemState,
  CalcQuestion,
  CalcSession,
  CalcSettings,
} from '@rosie/core'

export { allocatePercentages }

/** Online and offline entry points supply the Shanghai business day.
 * Keep the standalone selection engine independent of the app and auth client. */
function practiceDay(ctx: Pick<BuildCtx, 'today'>): string {
  return ctx.today ?? todayStr()
}

/** Coin reward including streak bonus. coinBase already accounts for ×2 on challenge questions. */
export function coinReward(question: Pick<CalcQuestion, 'coinBase'>, streak: number): number {
  let bonus = 0
  if (streak >= 10) bonus = 2
  else if (streak >= 5) bonus = 1
  return question.coinBase + bonus
}

export interface BuildCtx {
  problemStates: Map<string, CalcProblemState>
  /** Compact exact coverage for finite curricula; avoids re-serving archived formulas. */
  curriculumSnapshots?: CurriculumSnapshotMap
  recallCandidates?: CalcProblemState[]
  sessions?: CalcSession[]
  recentRounds?: RecentRound[]
  today?: string
  progressions?: Map<string, BlockProgression>
  structureCells?: Map<string, Set<string>>
}

/** Global mistake drills skip this scope. Daily carry-ins keep the source's
 * timing and presentation even when the same fact came from a subset. */
export function strategyMistakes(settings: CalcSettings, mistakes: CalcMistake[]): CalcMistake[] {
  const mixed = settings.mixedOps.filter((op) => op.enabled && isMixedOpValid(op))
  const result: CalcMistake[] = []
  for (const mistake of mistakes) {
    if (mistake.resolved) continue
    if (mistake.sourceMixedOpId) {
      if (mixed.some((op) => op.id === mistake.sourceMixedOpId && matchesMixed(op, mistake.signature))) {
        result.push(mistake)
      }
      continue
    }
    const source = settings.selectedBlocks.find(({ id }) => {
      const universe = coverageUniverse(id)
      return universe ? universe.indexOf(mistake.signature) !== null : mistake.sourceBlockId === id
    })
    if (source) result.push({ ...mistake, sourceBlockId: source.id })
  }
  return result
}

/** Reserve only actual carry-ins. Least recently practised items go first,
 * including unresolved items from older sessions. */
export function buildMistakeSession(
  mistakes: CalcMistake[], states: Map<string, CalcProblemState>, count: number, vertical: boolean,
): CalcQuestion[] {
  const unique = new Map(mistakes.filter((m) => !m.resolved).map((m) => [m.signature, m]))
  const last = (m: CalcMistake) => m.updatedAt ?? states.get(m.signature)?.updatedAt ?? m.lastWrongAt
  return [...unique.values()].sort((a, b) => last(a).localeCompare(last(b)))
    .slice(0, count).map((m) => {
      const state = states.get(m.signature)
      const mixed = m.sourceMixedOpId ?? (m.sourceBlockId ? undefined : state?.mixedOpId)
      const expr = m.display.replace(/\s*=\s*\?\s*$/, '')
      const q: CalcQuestion = {
        signature: m.signature, display: expr.includes('□') ? expr : expr + ' = ?',
        answer: m.answer, level: m.level, category: m.category, isChallenge: false,
        coinBase: 1,
        arity: mixed ? replayQuestion({ ...m, mixedOpId: mixed })?.arity ?? 1 : 1,
        selectionReason: 'carried-mistake',
        sourceMixedOpId: mixed,
        sourceBlockId: mixed ? undefined : m.sourceBlockId ?? state?.blockId ??
          (m.answer.kind !== 'int' ? undefined : inferVerticalBlockId(m.signature)),
      }
      return vertical ? applyVerticalAnswerMode(q) : q
    })
}

/** Daily allocation keeps manual percentages or adaptive source weights.
 * The scheduler chooses facts within each source before global matching. */
export function buildSession(
  settings: CalcSettings,
  ctx: BuildCtx,
  carried: CalcMistake[] = [],
  countOverride?: number,
): CalcQuestion[] {
  // 1. Sources (blocks first, then enabled+valid mixed ops)
  const sources: Source[] = []
  for (const sel of settings.selectedBlocks) {
    const block = blockById(sel.id)
    if (block) sources.push({ kind: 'block', block })
  }
  for (const op of settings.mixedOps) {
    if (op.enabled && isMixedOpValid(op)) sources.push({ kind: 'mixed', op })
  }
  if (
    CALC_FEATURES.adaptiveProgression &&
    settings.countMode === 'auto' &&
    settings.adaptiveExpansionEnabled
  ) {
    const selected = new Set(settings.selectedBlocks.map((item) => item.id))
    for (const blockId of suggestedSuccessors(selected, ctx.problemStates, ctx.progressions)) {
      const block = blockById(blockId)
      if (block) sources.push({ kind: 'block', block, adaptiveLane: 'next' })
    }
  }
  if (sources.length === 0) {
    if (settings.mixedOps.some((op) => op.enabled) || settings.selectedBlocks.length) return []
    sources.push({ kind: 'block', block: BLOCKS[0] })
  }

  const history = new Map(ctx.problemStates)
  for (const state of ctx.recallCandidates ?? []) {
    if (!history.has(state.signature)) history.set(state.signature, state)
  }
  const states = [...history.values()]

  // 2. Allocate counts per source.
  //    auto  → weakness-weighted allocate() of the global lastCount (原逻辑)
  //    manual→ each source's configured percentage of the session total
  let alloc: number[]
  if (settings.countMode === 'manual') {
    const percentages = sources.map((src) =>
      src.kind === 'block'
        ? (settings.selectedBlocks.find((b) => b.id === src.block.id)?.count ?? 0)
        : src.op.count,
    )
    alloc = allocatePercentages(countOverride ?? settings.lastCount, percentages)
  } else {
    const weights = sources.map((src) => {
      const matching = states.filter((state) => sourceMatches(src, state))
      const p =
        matching.length > 0
          ? matching.reduce((acc, s) => acc + s.proficiency, 0) / matching.length
          : 0
      const weakness = Math.max(0.05, 1 - p / 5)
      if (src.kind === 'block' && src.adaptiveLane === 'next') return 0.25
      return src.kind === 'block'
        ? Math.max(0.75, weakness) *
            (CALC_FEATURES.adaptiveProgression
              ? progressionFactor(src.block.id, history, ctx.sessions, ctx.progressions)
              : 1)
        : weakness
    })
    const nextIndexes = sources
      .map((source, index) => ({ source, index }))
      .filter(({ source }) => source.kind === 'block' && source.adaptiveLane === 'next')
      .map(({ index }) => index)
    if (nextIndexes.length > 0) {
      const nextSet = new Set(nextIndexes)
      const currentIndexes = sources.map((_, index) => index).filter((index) => !nextSet.has(index))
      const targetCount = countOverride ?? settings.lastCount
      const nextCount = Math.min(
        Math.max(0, targetCount - currentIndexes.length),
        allocateMixingCounts(targetCount, MIXING_STAGES.initial, true).nextExploration,
      )
      // A one-slot exploration budget must not expand to every successor.
      const exploring = shuffleInPlace(nextIndexes).slice(0, nextCount)
      const currentCount = targetCount - nextCount
      alloc = new Array<number>(sources.length).fill(0)
      const currentAlloc = allocate(
        currentCount,
        currentIndexes.map((index) => weights[index]),
      )
      const nextAlloc = allocate(
        nextCount,
        exploring.map((index) => weights[index]),
      )
      currentIndexes.forEach((sourceIndex, index) => {
        alloc[sourceIndex] = currentAlloc[index]
      })
      exploring.forEach((sourceIndex, index) => {
        alloc[sourceIndex] = nextAlloc[index]
      })
    } else {
      alloc = allocate(countOverride ?? settings.lastCount, weights)
    }
  }
  // Never produce an empty session (e.g. manual mode with all-zero counts, or no
  // sources selected → only the 兜底 block with count 0). Fall back to lastCount.
  let count = alloc.reduce((a, b) => a + b, 0)
  if (count === 0) {
    alloc[0] = settings.lastCount > 0 ? settings.lastCount : 20
    count = alloc[0]
  }

  const carry = buildMistakeSession(carried, history, maxRetryCeiling(count), settings.verticalForBigNumbers)
  const reserved = new Set(carry.map((q) => q.signature))
  const recent = recentPractice(ctx.sessions ?? ctx.recentRounds)
  const selectionHistory = { problemStates: history, curriculumSnapshots: ctx.curriculumSnapshots }
  const context = {
    ...recent, states: history, reserved, covered: coveredSignatures(selectionHistory),
    variety: createVariety(recent.recentFacts, reserved),
    today: practiceDay(ctx), structureCells: ctx.structureCells,
  }
  function generate(src: Source, n: number): CalcQuestion[] {
    if (n <= 0) return []
    const id = src.kind === 'block' ? src.block.id : 'mixed:' + src.op.id
    const progress = ctx.progressions?.get(id) ?? evaluateBlockProgression(id, history)
    const stage = mixingStageFromProgression(progress)
    const batch = scheduleSource(src, n, stage, context)
    for (const q of batch) {
      // Keep recall identity intact so a successful check counts as retention.
      if (q.selectionReason === 'mastered-recall' || q.selectionReason === 'fallback') continue
      if (src.kind === 'block' && src.adaptiveLane === 'next') q.selectionReason = 'next-difficulty'
      else if (progress.recovery && q.selectionReason === 'weak') q.selectionReason = 'prerequisite-recovery'
    }
    return batch
  }
  const raw = sources.flatMap((source, i) => generate(source, alloc[i]))
  const out: CalcQuestion[] = []
  function accept(batch: CalcQuestion[]) {
    const matched = CALC_FEATURES.sessionDedupe ? dedupeSessionQuestions(batch, {
      ...selectionHistory, ...recent, carriedSignatures: reserved, mixedOps: settings.mixedOps,
    }) : batch
    for (const q of matched) {
      if (CALC_FEATURES.sessionDedupe && (q.selectionReason === 'fallback' || reserved.has(q.signature))) continue
      reserved.add(q.signature)
      out.push(q)
    }
  }
  accept(raw)
  // Manual quotas never spill into another type. Auto may fill spare capacity
  // from selected sources, without expanding the parent-approved next lane.
  if (settings.countMode === 'auto' && out.length < count) {
    for (const source of shuffleInPlace(sources.slice())) {
      if (out.length >= count) break
      if (source.kind === 'block' && source.adaptiveLane === 'next') continue
      context.variety = createVariety(recent.recentFacts, reserved)
      accept(generate(source, count - out.length))
    }
  }

  // Reserve blanks before assigning vertical layouts. Carry-ins keep their original form.
  if (settings.includeInverse) applyInverseQuota(out)
  if (settings.verticalForBigNumbers) {
    for (let i = 0; i < out.length; i++) {
      out[i] = applyVerticalAnswerMode(out[i])
    }
  }

  return shuffleInPlace([...out, ...carry])
}

function applyInverseQuota(questions: CalcQuestion[]): void {
  const byOp = new Map<CalcOp, number[]>()
  let eligible = 0
  for (const [index, q] of questions.entries()) {
    if (!q.sourceBlockId || q.arity !== 1 || q.answer.kind !== 'int') continue
    const op = blockById(q.sourceBlockId)?.op
    if (!op) continue
    const indices = byOp.get(op) ?? []
    indices.push(index)
    byOp.set(op, indices)
    eligible++
  }
  if (!eligible) return

  const target = Math.max(1, Math.round(eligible * 0.3))
  // The allocator gives every group at least one slot. Limit groups for short rounds.
  const groups = shuffleInPlace([...byOp.values()]).slice(0, target)
  const quotas = allocatePercentages(target, groups.map((indices) => indices.length))
  // Alternate continuously so both each operation and the full round stay balanced.
  let hideRight = Math.random() < 0.5
  for (const [i, indices] of groups.entries()) {
    for (const index of shuffleInPlace(indices).slice(0, quotas[i])) {
      const inverse = toInverseQuestion(questions[index], hideRight)
      if (!inverse) continue
      questions[index] = inverse
      hideRight = !hideRight
    }
  }
}

export function canSwitchAnswerMode(q: CalcQuestion): boolean {
  if (q.answer.kind !== 'int' || q.display.includes('□')) return false
  try {
    const ast = parseSignature(q.signature)
    return typeof ast !== 'number' && typeof ast.left === 'number' && typeof ast.right === 'number'
  } catch {
    return false
  }
}

/** Tag a block-sourced multi-digit drill as 竖式 when its source is in VERTICAL_BLOCK_IDS. */
export function applyVerticalAnswerMode(q: CalcQuestion): CalcQuestion {
  if (!q.sourceBlockId || !VERTICAL_BLOCK_IDS.has(q.sourceBlockId)) return q
  if (q.answer.kind !== 'int' && q.answer.kind !== 'decimal') return q
  if (q.display.includes('□')) return q
  // 1000 以内：只有真正进位/退位才走竖式；不进位/不退位用数字键盘。
  if (q.sourceBlockId === 'add:1000' || q.sourceBlockId === 'sub:1000') {
    try {
      const ast = parseSignature(q.signature)
      if (
        typeof ast === 'number' ||
        typeof ast.left !== 'number' ||
        typeof ast.right !== 'number'
      ) {
        return q
      }
      if (q.sourceBlockId === 'add:1000' && !addHasCarry(ast.left, ast.right)) return q
      if (q.sourceBlockId === 'sub:1000' && !subHasBorrow(ast.left, ast.right)) return q
    } catch {
      return q
    }
  }
  return { ...q, answerMode: 'vertical' }
}

/**
 * When problem_state has no blockId (legacy / incomplete attribution), infer a
 * vertical-capable block id from digit shape. Avoids add/sub-within-100 heuristics
 * so strategy blocks (凑整 / 整百减) stay on the number pad.
 */
export function inferVerticalBlockId(signature: string): string | undefined {
  try {
    const ast = parseSignature(signature)
    if (typeof ast === 'number') return undefined
    if (typeof ast.left !== 'number' || typeof ast.right !== 'number') return undefined
    const a = ast.left
    const b = ast.right
    if (ast.op === 'mul') {
      // Carry 2d/3d×1d → vertical; no-carry stays on the pad.
      if (a >= 100 && a <= 999 && b >= 2 && b <= 9 && hasAnyCarry(a, b)) return 'mul:3d1d-c'
      if (a >= 10 && a <= 99 && b >= 2 && b <= 9 && hasAnyCarry(a, b)) return 'mul:2d1d-c'
      // Exclude trailing-zero facts (mul:zeros) from the 2d×2d 竖式 path.
      if (a >= 10 && a <= 99 && b >= 10 && b <= 99 && a % 10 !== 0 && b % 10 !== 0) {
        return 'mul:2d'
      }
    }
    if (ast.op === 'div' && a >= 10 && b >= 2 && b <= 9) return 'div:multi'
  } catch {
    /* ignore malformed signatures */
  }
  return undefined
}

/** Allocate a target count with a one-question floor for every source. */
function allocate(count: number, weights: number[]): number[] {
  const m = weights.length
  if (m === 0) return []
  const alloc = new Array<number>(m).fill(0)
  if (count <= 0) return alloc

  if (count >= m) {
    // base of 1 each, then distribute the remainder via largest-remainder
    for (let i = 0; i < m; i++) alloc[i] = 1
    const remaining = count - m
    const sumW = weights.reduce((a, b) => a + b, 0)
    const ideals = weights.map((w) => (sumW > 0 ? (remaining * w) / sumW : remaining / m))
    const floors = ideals.map((x) => Math.floor(x))
    for (let i = 0; i < m; i++) alloc[i] += floors[i]
    let leftover = remaining - floors.reduce((a, b) => a + b, 0)
    const order = ideals
      .map((x, i) => ({ i, frac: x - Math.floor(x) }))
      .sort((a, b) => b.frac - a.frac)
    let k = 0
    while (leftover > 0) {
      alloc[order[k % m].i] += 1
      leftover--
      k++
    }
  } else {
    // The requested count is a target, not a ceiling. Keep every configured
    // source represented even when that expands the actual session total.
    alloc.fill(1)
  }
  return alloc
}

// Voucher prices, labels and gradients live in the `voucher_templates` DB table
// and are accessed via `useVoucherCatalog`. The previously hardcoded constants
// were migrated by docs/voucher-templates.sql.

export function levelKey(level: CalcLevel): string {
  return typeof level === 'number' ? String(level) : level
}

export function parseLevelKey(key: string): CalcLevel {
  if (key === 'C') return 'C'
  const n = Number(key)
  return Number.isFinite(n) ? n : 1
}

export function categoryLabel(cat: CalcCategory): string {
  switch (cat) {
    case 'addsub':
      return '加减法'
    case 'muldiv':
      return '乘除法'
    case 'mixed':
      return '混合运算'
  }
}

/**
 * Pie-eligibility for a fraction question: same-denominator add/sub with a proper
 * (≤ 1) non-negative answer. Returns the two operand numerators, the shared
 * denominator, and the op — or null (caller falls back to the FractionPad keypad).
 * Parses the display so it also works for carried mistakes (no sourceBlockId).
 */
export function fractionPieSpec(
  q: CalcQuestion,
): { operands: [number, number]; den: number; op: '+' | '−' } | null {
  if (q.answer.kind !== 'fraction') return null
  if (q.answer.num < 0 || q.answer.num > q.answer.den) return null
  const m = q.display.match(/^(\d+)\/(\d+)\s*([+−-])\s*(\d+)\/(\d+)\s*=/)
  if (!m) return null
  const d1 = Number(m[2])
  const d2 = Number(m[5])
  if (d1 !== d2) return null
  return { operands: [Number(m[1]), Number(m[4])], den: d1, op: m[3] === '+' ? '+' : '−' }
}

export type DrillType = 'weak-formulas' | 'breakthrough' | 'coverage' | 'rules'

export interface DrillParams {
  type: DrillType
  blockId?: string
}

export function buildDrillSession(
  params: DrillParams,
  problemStates: Map<string, CalcProblemState>,
  count = 20,
  verticalForBigNumbers = true,
  ctx: Omit<BuildCtx, 'problemStates'> = {},
): CalcQuestion[] {
  const history = { ...ctx, problemStates }
  const covered = coveredSignatures(history)
  const recent = recentPractice(ctx.sessions ?? ctx.recentRounds)
  const present = (q: CalcQuestion) => verticalForBigNumbers ? applyVerticalAnswerMode(q) : q
  if (params.type === 'rules') {
    const all = shuffleInPlace(ruleSignatures())
    const missing = all.filter((signature) => !covered.has(signature))
    return (missing.length ? missing : all).slice(0, count).map((signature) => {
      const state = problemStates.get(signature)
      const recall = state && isRecallDue(state, practiceDay(ctx))
      return {
        ...replayQuestion({ signature, level: 0 })!,
        selectionReason: recall ? 'mastered-recall' : covered.has(signature) ? 'maintenance' : 'coverage',
      }
    })
  }
  if (params.type === 'weak-formulas') {
    const states = [...problemStates.values()].filter(isWeakFormula)
      .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt))
    const out: CalcQuestion[] = []
    for (const state of states) {
      const q = replayQuestion(state)
      if (q) out.push(present({ ...q, selectionReason: 'weak' }))
      if (out.length >= count) break
    }
    return shuffleInPlace(out)
  }
  const block = params.blockId ? blockById(params.blockId) : undefined
  if (!block) return []
  if (params.type === 'coverage') {
    const missing = shuffleInPlace(enumerateFinite(block.id).filter((sig) => !covered.has(sig)))
    const variety = createVariety(recent.recentFacts, [])
    const out: CalcQuestion[] = []
    while (missing.length && out.length < count) {
      const signature = variety.draw(missing, block.id)!
      variety.remember(signature)
      out.push(present({
        ...replayQuestion({ signature, blockId: block.id, level: 0 })!, selectionReason: 'coverage',
      }))
    }
    return shuffleInPlace(out)
  }
  const size = coverageUniverse(block.id)?.size ?? count
  const proposed = scheduleSource({ kind: 'block', block }, Math.min(size, count), 'initial', {
    ...recent, states: problemStates, covered, reserved: new Set(), today: practiceDay(ctx),
    variety: createVariety(recent.recentFacts, []),
    structureCells: ctx.structureCells,
  }, true)
  const matched = dedupeSessionQuestions(proposed, { ...history, ...recent })
  return shuffleInPlace(matched.filter((q) => q.selectionReason !== 'fallback').map(present))
}
