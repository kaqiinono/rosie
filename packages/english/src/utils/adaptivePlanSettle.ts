import { nextStage, type WordProgress } from './planQuestionPairs'
import { adaptiveLevel, withAdaptiveLevel } from './adaptivePlanInit'
import type { EnglishPlanPair, VocabularyEvidence, EnglishPlanQuizType, SpellingLevel, WordEntry, WordMasteryInfo, WordMasteryMap, WeeklyPlan } from '@rosie/core'
import { advanceStage, regressStage } from '@rosie/core'
import { applyBoxAnswer } from './adaptivePlanBoxes'
import type { AdaptivePlanStats, AdaptivePlanWordProgress } from './adaptivePlanTypes'
import { classifyPlanWords } from './english-helpers'

export type SessionOutcome = {
  pair?: EnglishPlanPair
  wordEntryId?: string
  usedHint?: boolean
  guidedSpelling?: boolean
  wordKey: string
  correct: boolean
  answeredAt?: string
  quizType?: EnglishPlanQuizType
  spellingLevel?: SpellingLevel
  /** Planned L4/L5 scaffolding, with no hint, magic reveal or remedial mask. */
  plannedSpelling?: boolean
  auxiliary?: boolean
  usedRetry?: boolean
  usedHelp?: boolean
  usedHelpCount?: number
  evidence?: VocabularyEvidence
}

/** Any retry or help makes the answer assisted, regardless of question type. */
export function isIndependentCorrectOutcome(result: SessionOutcome): boolean {
  if (!result.correct) return false
  return !result.usedRetry && !result.usedHelp && !result.usedHelpCount &&
    !result.guidedSpelling && !result.plannedSpelling &&
    (result.quizType !== 'C' || (result.spellingLevel ?? 6) === 6)
}

export function isAuxiliaryQuestion(type: SessionOutcome['quizType']) {
  return type === 'E' || type === 'F'
}

export function passedPlannedSpelling(result: SessionOutcome) {
  return result.quizType === 'C' && result.plannedSpelling === true &&
    (result.spellingLevel === 4 || result.spellingLevel === 5) &&
    result.correct && !result.usedRetry && !result.usedHelpCount
}

// D already offers a correction in the letter grid. Context questions are
// recorded for usage feedback, but never enter the spelling repair queue.
export function pendingReinforcementOutcomes(results: SessionOutcome[]): SessionOutcome[] {
  const latest = new Map<string, SessionOutcome>()
  for (const result of results) {
    if (!isAuxiliaryQuestion(result.quizType)) latest.set(result.wordKey, result)
  }
  return [...latest.values()].filter(result =>
    result.quizType !== 'D' && !passedPlannedSpelling(result) && !isIndependentCorrectOutcome(result))
}

export type AdaptiveMasteryPatch = { wordKey: string; info: WordMasteryInfo }

export type SettleResult = {
  progressUpdates: AdaptivePlanWordProgress[]
  masteryPatches: AdaptiveMasteryPatch[]
  planStatsPatch: Partial<AdaptivePlanStats>
}

/** Last write wins within the session list; Step3 results should be appended after Step1. */
export function collapseSessionOutcomes(results: SessionOutcome[]): Map<string, boolean> {
  const m = new Map<string, boolean>()
  for (const r of results) m.set(r.wordKey, r.correct)
  return m
}

/** Keys that were answered wrong at least once during the session. */
export function wrongOnceKeys(results: SessionOutcome[]): Set<string> {
  const s = new Set<string>()
  for (const r of results) if (!r.correct) s.add(r.wordKey)
  return s
}

/** Keys in the active weekly plan classified as consolidate (§5.6.1 exempt from regress). */
export function buildConsolidateExemptSet(
  activeWeeklyPlan: WeeklyPlan | null | undefined,
  vocab: WordEntry[],
): Set<string> {
  if (!activeWeeklyPlan) return new Set()
  const classified = classifyPlanWords(activeWeeklyPlan, vocab)
  const exempt = new Set<string>()
  for (const [key, kind] of classified) {
    if (kind === 'consolidate') exempt.add(key)
  }
  return exempt
}

function progressMap(rows: AdaptivePlanWordProgress[]): Map<string, AdaptivePlanWordProgress> {
  return new Map(rows.map(r => [r.wordKey, r]))
}

function shouldAdvanceMastery(row: AdaptivePlanWordProgress): boolean {
  return row.status === 'MASTERED' ||
    (row.status === 'LEARNING' && row.boxIndex !== null && row.boxIndex >= 3 && row.boxIndex < 5)
}

function buildMasteryPatches(
  collapsed: Map<string, boolean>,
  progressByKey: Map<string, AdaptivePlanWordProgress>,
  masteryByKey: WordMasteryMap,
  consolidateExemptSet: Set<string>,
  today: string,
  blockedAdvanceKeys: Set<string> = new Set(),
): AdaptiveMasteryPatch[] {
  const patches: AdaptiveMasteryPatch[] = []

  for (const [wordKey, finalCorrect] of collapsed) {
    const row = progressByKey.get(wordKey)
    if (!row) continue

    const cur = masteryByKey[wordKey] ?? { correct: 0, incorrect: 0, lastSeen: '' }
    const shouldAdvance =
      finalCorrect && !blockedAdvanceKeys.has(wordKey) && shouldAdvanceMastery(row)
    const shouldRegress =
      !finalCorrect && row.streakWrong >= 2 && !consolidateExemptSet.has(wordKey)

    // Stamp lastSeen: the word was just practiced, and a brand-new mastery
    // record starts with lastSeen '' which Postgres rejects for the DATE column.
    if (shouldAdvance) {
      patches.push({ wordKey, info: { ...advanceStage(cur, today, wordKey), lastSeen: today } })
    } else if (shouldRegress) {
      patches.push({ wordKey, info: { ...regressStage(cur, today), lastSeen: today } })
    }
  }

  return patches
}

export type SettleStep3Args = {
  progressRows: AdaptivePlanWordProgress[]
  /** Step1 then Step3 outcomes; collapse before box + mastery writes. */
  results: SessionOutcome[]
  masteryByKey: WordMasteryMap
  consolidateExemptSet: Set<string>
  today: string
}

export function pairAnswer(result: SessionOutcome) {
  return {
    pair: result.pair,
    correct: result.correct && !result.usedRetry,
    independent: isIndependentCorrectOutcome(result),
    usedHint: result.usedHint ?? (!!result.usedHelpCount || (!!result.usedHelp && !result.plannedSpelling)),
  }
}

// Repairs may follow a pair, but can never replace either first attempt.
function pairedStages(results: SessionOutcome[], rows: Map<string, AdaptivePlanWordProgress>) {
  const groups = new Map<string, SessionOutcome[]>()
  const stages = new Map<string, WordProgress>()
  for (const result of results) {
    if (!result.pair) continue
    const group = groups.get(result.wordKey) ?? []
    group.push(result)
    groups.set(result.wordKey, group)
  }
  for (const [key, group] of groups) {
    const first = group.find(answer => answer.pair?.position === 1)
    const second = group.find(answer => answer.pair?.position === 2)
    if (group.length !== 2 || !first?.pair || !second?.pair ||
        first.pair.id !== second.pair.id || first.pair.level !== second.pair.level ||
        first.wordEntryId !== second.wordEntryId || first.pair.single || second.pair.single) continue
    if (first.pair.level === 5 && (second.quizType !== 'C' || second.spellingLevel !== 6)) continue
    const state = { ...adaptiveLevel(rows.get(key)), ...nextStage([pairAnswer(first), pairAnswer(second)]) }
    const type = first.quizType
    if (type === 'A' || type === 'B' || type === 'E' || type === 'F') state[type]++
    if (second.answeredAt) state.at = Date.parse(second.answeredAt)
    stages.set(key, state)
  }
  return { groups, stages }
}

// Paired rounds include both questions. Preserve legacy and Boss verdicts for unpaired slots.
export function assessAdaptiveWords(results: SessionOutcome[], progressRows: AdaptivePlanWordProgress[]) {
  const rows = progressMap(progressRows)
  const { groups, stages } = pairedStages(results, rows)
  const verified = new Set<string>()
  const blocked = new Set<string>()
  const masteryBlocked = new Set<string>()
  const collapsed = new Map<string, boolean>()
  for (const result of results.slice().reverse()) {
    const { wordKey, quizType } = result
    if (groups.has(wordKey) || isAuxiliaryQuestion(quizType)) continue
    if (!collapsed.has(wordKey)) collapsed.set(wordKey, result.correct)
    if (quizType === 'C' && isIndependentCorrectOutcome(result)) verified.add(wordKey)
    // Legacy sessions and Boss repair slots can contain a scaffold before a
    // separate independent check. Only a subsequent clean answer waives it.
    if (result.guidedSpelling && result.correct && !result.usedRetry && !result.usedHelpCount &&
        verified.has(wordKey)) continue
    const box = rows.get(wordKey)?.boxIndex
    if ((box === 3 || box === 4) && passedPlannedSpelling(result)) {
      masteryBlocked.add(wordKey)
      continue
    }
    if (!isIndependentCorrectOutcome(result)) blocked.add(wordKey)
  }
  for (const [key, state] of stages) {
    const group = groups.get(key)!
    const passed = state.mastered || state.level > group[0]!.pair!.level
    // The independent spelling history keeps its own verdict. A missed context
    // blocks promotion but cannot turn a correct C6 into a spelling regression.
    const last = group.find(r => r.pair?.position === 2)!
    collapsed.set(key, last.correct)
    if (!passed) blocked.add(key)
    if (!group.some(r => r.quizType === 'C' && isIndependentCorrectOutcome(r))) masteryBlocked.add(key)
  }
  for (const key of blocked) masteryBlocked.add(key)
  return { collapsed, blocked, masteryBlocked, stages }
}

export function settleStep3(args: SettleStep3Args): SettleResult {
  const { progressRows, results, masteryByKey, consolidateExemptSet, today } = args
  const { collapsed, blocked, masteryBlocked, stages } = assessAdaptiveWords(results, progressRows)
  const byKey = progressMap(progressRows)

  for (const wordKey of collapsed.keys()) {
    const row = byKey.get(wordKey)
    if (!row) continue
    const state = stages.get(wordKey)
    if (state) {
      byKey.set(wordKey, withAdaptiveLevel({
        ...row, status: 'LEARNING', activationPending: false, nextReviewDate: null,
        streakWrong: blocked.has(wordKey) ? row.streakWrong + 1 : 0,
      }, state))
    } else if (blocked.has(wordKey)) {
      byKey.set(wordKey, {
        ...row,
        // V2 keeps a failed word at its current stage. It receives priority in
        // the next main-line batch instead of falling back to Stage 1.
        streakWrong: row.streakWrong + 1,
        nextReviewDate: null,
      })
    } else {
      byKey.set(wordKey, applyBoxAnswer(row, true, today))
    }
  }

  const progressUpdates = [...collapsed.keys()]
    .map(k => byKey.get(k))
    .filter((r): r is AdaptivePlanWordProgress => r != null)

  return {
    progressUpdates,
    masteryPatches: buildMasteryPatches(
      collapsed,
      byKey,
      masteryByKey,
      consolidateExemptSet,
      today,
      masteryBlocked,
    ),
    planStatsPatch: {},
  }
}

export type SettleBossFirstPassArgs = {
  progressRows: AdaptivePlanWordProgress[]
  /** First-pass answers only — drive box changes. */
  firstPassResults: SessionOutcome[]
  /** Sink clears appended after first pass for mastery collapse only. */
  sinkResults?: SessionOutcome[]
  masteryByKey: WordMasteryMap
  consolidateExemptSet: Set<string>
  currentStats: AdaptivePlanStats
  today: string
  bossPassed: boolean
}

function buildBossPlanStatsPatch(
  stats: AdaptivePlanStats,
  firstPassResults: SessionOutcome[],
  sinkResults: SessionOutcome[],
): Partial<AdaptivePlanStats> {
  const total = firstPassResults.length
  if (total === 0) return {}

  const correct = firstPassResults.filter(isIndependentCorrectOutcome).length
  const firstPassPct = (correct / total) * 100
  const latestSinkOutcomes = new Map<string, SessionOutcome>()
  for (const result of sinkResults) latestSinkOutcomes.set(result.wordKey, result)
  const sinkCleared =
    latestSinkOutcomes.size === 0 ||
    [...latestSinkOutcomes.values()].every(isIndependentCorrectOutcome)

  if (firstPassPct >= 85 && sinkCleared) {
    return { bossFailStreak: 0 }
  }

  // Failure keeps the frozen Boss cohort intact. Formal Boss difficulty never downgrades.
  return {
    bossFailStreak: stats.bossFailStreak + 1,
  }
}

/** Boss settlement: pass graduates the frozen cohort; failure keeps it frozen. */
export function settleBossFirstPass(args: SettleBossFirstPassArgs): SettleResult {
  const {
    progressRows,
    firstPassResults,
    sinkResults = [],
    masteryByKey,
    consolidateExemptSet,
    currentStats,
    today,
    bossPassed,
  } = args

  const byKey = progressMap(progressRows)

  const collapsedFirstPass = collapseSessionOutcomes(firstPassResults)
  for (const wordKey of collapsedFirstPass.keys()) {
    const row = byKey.get(wordKey)
    if (!row) continue
    byKey.set(wordKey, bossPassed
      ? { ...row, status: 'MASTERED', boxIndex: null, targetBox: null, streakWrong: 0, nextReviewDate: null }
      : { ...row, status: 'LEARNING_PENDING', boxIndex: 5, targetBox: null, nextReviewDate: null })
  }

  const touchedKeys = new Set([
    ...firstPassResults.map(r => r.wordKey),
    ...sinkResults.map(r => r.wordKey),
  ])

  const progressUpdates = [...touchedKeys]
    .map(k => byKey.get(k))
    .filter((r): r is AdaptivePlanWordProgress => r != null)

  const collapsed = collapseSessionOutcomes([...firstPassResults, ...sinkResults])

  return {
    progressUpdates,
    masteryPatches: buildMasteryPatches(
      collapsed,
      byKey,
      masteryByKey,
      consolidateExemptSet,
      today,
      new Set(),
    ),
    planStatsPatch: buildBossPlanStatsPatch(currentStats, firstPassResults, sinkResults),
  }
}
