import type { CalcAnswer, CalcProblemState, CalcQuestion, MixedOp } from '@rosie/core'
import { parseSignature } from './calc-ast'
import { checkAnswer } from './calc-answer'
import { addHasCarry, hasAnyCarry, needsDivMidRemainder, subHasBorrow } from './calc-block-gens'
import { blockById } from './calc-blocks'
import { conceptKeyOf } from './calc-concept-key'
import { isMasteryEvidence } from './calc-evidence'
import { restoreInverseDisplay } from './calc-inverse'
import { learningStatusFromEvidence } from './calc-mastery'
import { assembleMixed, isMixedOpValid, matchesMixed } from './calc-mixed'
import { replayQuestion } from './calc-question-replay'

export type ChallengeEvidence = Pick<CalcProblemState,
  'signature' | 'status' | 'appearanceCount' | 'proficiency' | 'consecutiveWrong' | 'recentResults' | 'needsRemediation'>

type History = { key: string; block?: string; mixed?: string; level: number; answer?: CalcAnswer }
type Candidate = { question: CalcQuestion; concept: string; priority: number; tie: number }

// An inverse question's original signature contains the hidden operand. Reconstruct
// the equivalent operation solely from numbers already visible on the card.
function inverseExpression(display: string) {
  const match = /^(□|\d+)\s*([+−×÷])\s*(□|\d+)\s*=\s*(\d+)$/.exec(display)
  if (!match) return
  const [, left, op, right, result] = match
  const known = left === '□' ? right : left
  if (op === '+') return `sub(${result},${known})`
  if (op === '×') return `div(${result},${known})`
  if (op === '−') return left === '□' ? `add(${result},${known})` : `sub(${known},${result})`
  return left === '□' ? `mul(${result},${known})` : `div(${known},${result})`
}

/** Expose only a replayable expression, including for decks saved before source attribution. */
export function challengeFormula(key: string, display: string, answer: string, sourceBlockId?: string) {
  const inverse = display.includes('□')
  const signature = inverse ? inverseExpression(display) : key
  if (!signature) return
  const blockId = sourceBlockId ?? (answer.includes('…') ? 'div:rem'
    : answer.includes('.') ? (answer.split('.')[1].length === 2 ? 'dec:add2' : 'dec:add1') : undefined)
  try {
    const q = replayQuestion({ signature, blockId, level: 0 })
    if (!q || (!inverse && q.display !== display) || !checkAnswer(answer, q.answer)) return
    return { signature, blockId }
  } catch { /* Unsupported historical formats retain manual entry. */ }
}

// Prefer a harder example within a familiar source, without unlocking another block.
function difficulty(q: CalcQuestion) {
  const digits = (q.display.match(/[1-9]/g) ?? []).length
  if (q.answer.kind === 'fraction' || q.arity > 1) return digits + q.arity
  const ast = parseSignature(q.signature)
  if (typeof ast === 'number' || typeof ast.left !== 'number' || typeof ast.right !== 'number') return digits
  const { left, right, op } = ast
  const extraStep = op === 'add' ? addHasCarry(left, right)
    : op === 'sub' ? subHasBorrow(left, right)
    : op === 'mul' ? hasAnyCarry(left, right) : needsDivMidRemainder(left, right)
  return digits + Number(extraStep) * 2 + Number(Math.min(left, right) >= 6)
}

export function selectChallenge(
  pool: { calc: History[]; blocks: { id: string }[]; mixed: MixedOp[]; calcEvidence?: ChallengeEvidence[] },
  weak: Set<string>, avoid: Set<string>, count: number,
) {
  const evidence = new Map(pool.calcEvidence?.map(row => [row.signature, row]))
  const blocks = new Set(pool.blocks.map(b => b.id))
  const mixed = (pool.mixed ?? []).filter(op => op.enabled && isMixedOpValid(op))
  const generators = new Map<string, () => CalcQuestion>()
  const mastered = new Set<string>()
  const practiced = new Set<string>()
  const excluded = new Set([...avoid].filter(key => /^(frac:)?(add|sub|mul|div)\(/.test(key)).map(conceptKeyOf))
  const mistakes: Candidate[] = [], slow: Candidate[] = [], familiar: Candidate[] = [], fresh: Candidate[] = []

  for (const item of pool.calc) {
    const concept = conceptKeyOf(item.key)
    practiced.add(concept)
    const op = mixed.find(m => m.id === item.mixed)
    const block = item.block && (!blocks.size && !mixed.length || blocks.has(item.block))
      ? blockById(item.block) : undefined
    if ((blocks.size || mixed.length) && !block && !op) continue
    try {
      if (op && !matchesMixed(op, item.key)) continue
      const q = replayQuestion({ signature: item.key, level: item.level === 99 ? 'C' : item.level,
        blockId: item.block, mixedOpId: item.mixed })
      if (!q) continue
      const row = evidence.get(item.key)
      const recent = row?.recentResults.filter(isMasteryEvidence).slice(-5) ?? []
      const last = recent.at(-1)
      if (item.answer?.kind === 'int' && last?.presentationKey === 'inverse-blank') {
        const display = restoreInverseDisplay(item.key, item.answer)
        if (display) Object.assign(q, { display, answer: item.answer })
      }
      const status = row && learningStatusFromEvidence(row)
      const source = op?.id ?? block?.id
      if (op) generators.set(op.id, () => ({ ...assembleMixed(op), sourceMixedOpId: op.id }))
      else if (block) generators.set(block.id, () => ({ ...block.generateSingle(), sourceBlockId: block.id }))
      if (source && (status === 'mastered' || status === 'fluent')) mastered.add(source)

      const base = { question: q, concept, tie: Math.random() }
      const wrong = recent.filter(a => !a.correct).length
      const late = recent.filter(a => a.correct && a.withinLimit === false).length
      const unresolved = weak.has(item.key) || row?.needsRemediation || last?.correct === false
      if (unresolved || (wrong >= 2 && status === 'learning')) {
        mistakes.push({ ...base, priority: Number(!!unresolved) * 6 + wrong })
      } else if (row?.status === 'lagging' || (late >= 2 && status !== 'mastered' && status !== 'fluent')) {
        slow.push({ ...base, priority: late + Number(last?.withinLimit === false) })
      } else {
        familiar.push({ ...base, priority: status === 'learning' ? 1 : 0 })
      }
    } catch { /* Retired expressions stay in their original history. */ }
  }

  const sources = [...generators.keys()]
  const preferred = [...mastered]
  const generated = new Set<string>()
  for (let i = 0; sources.length && i < 80; i++) {
    const group = preferred.length && i < 48 ? preferred : sources
    const id = group[Math.floor(Math.random() * group.length)]
    try {
      const q = generators.get(id)!()
      const concept = conceptKeyOf(q.signature)
      if (practiced.has(concept) || generated.has(concept)) continue
      generated.add(concept)
      fresh.push({ question: q, concept, priority: difficulty(q) + (mastered.has(id) ? 100 : 0), tie: Math.random() })
    } catch { /* Skip retired mixed strategies. */ }
  }

  const selected = new Map<string, CalcQuestion>()
  const groups = [mistakes, slow, fresh, familiar]
  for (const group of groups) group.sort((a, b) => b.priority - a.priority || a.tie - b.tie)
  function take(group: Candidate[], slots: number, allowRecent = false) {
    for (const item of group) {
      if (slots <= 0 || selected.size === count) break
      if (selected.has(item.concept) || (!allowRecent && excluded.has(item.concept))) continue
      selected.set(item.concept, item.question)
      slots--
    }
  }
  take(mistakes, 3)
  take(slow, 4)
  take(fresh, 3)
  for (const allowRecent of [false, true]) {
    for (const group of [mistakes, slow, familiar, fresh]) take(group, count, allowRecent)
  }
  return selected.size === count ? [...selected.values()] : []
}
