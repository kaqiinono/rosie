import type { EnglishPlanAttempt, EnglishPlanPair, WeeklyPlan, WordEntry } from '@rosie/core'
import type { ConfiguredPlanQuestion } from './configuredEnglishPlan'
import { planWordKey, type DailySessionWord } from './english-helpers'
import { createExampleQuestionPicker, hasExampleQuestion } from '../word-rounds/example-question'
import { planLetterGaps, wordGapSource } from './planQuestionMaterials'
import { shuffle } from './seededShuffle'
import { expandMask } from './spellingTraining'

type Level = EnglishPlanPair['level']
type WordRound = [EnglishPlanAttempt, EnglishPlanAttempt?]

// A retry, a duplicate sync, or an answer from another round cannot fill a missing slot.
function completedWordRounds(answers: EnglishPlanAttempt[]): WordRound[] {
  const first = new Map<string, EnglishPlanAttempt>()
  for (const answer of answers) {
    if (answer.pair?.position === 1) first.set(answer.pair.id, answer)
  }
  const rounds: WordRound[] = []
  for (const answer of answers) {
    if (!answer.pair) continue
    const prior = first.get(answer.pair.id)
    if (!prior) continue
    if (answer.pair.single) {
      if (prior !== answer) continue
      rounds.push([answer])
    } else {
      if (answer.pair.position !== 2 || prior.pair?.single || prior.key !== answer.key ||
        prior.wordEntryId !== answer.wordEntryId || prior.pair?.level !== answer.pair.level) continue
      rounds.push([prior, answer])
    }
    first.delete(answer.pair.id)
  }
  return rounds
}

/** Keep the original single-question credit for manual and historical rounds. */
export function completedPlanAttempts(answers: EnglishPlanAttempt[]) {
  if (!answers.some(answer => answer.pair)) return answers
  const complete = new Set(completedWordRounds(answers).flat())
  return answers.filter(answer => !answer.pair || complete.has(answer))
}

type Stage = { level: Level; mastered: boolean }

type LevelAnswer = Pick<EnglishPlanAttempt, 'pair' | 'correct' | 'independent' | 'usedHint'>
export function nextStage([first, second]: [LevelAnswer, LevelAnswer?]): Stage {
  const { level } = first.pair!
  const keep = { level, mastered: level === 5 }
  const down = { level: Math.max(0, level - 1) as Level, mastered: false }
  const up = { level: Math.min(5, level + 1) as Level, mastered: level >= 4 }
  if (!second) {
    if (first.usedHint) return keep
    if (!first.correct) return down
    if (level === 5 && !first.independent) return keep
    return up
  }
  if (!first.correct && !second.correct) return down
  // Letter teams in C4/C5 are part of the exercise. An explicit hint prevents promotion.
  if (!first.correct || !second.correct || first.usedHint || second.usedHint) return keep
  if (level >= 4 && !second.independent) return keep
  return up
}

export type WordProgress = Stage & { at: number; A: number; B: number; E: number; F: number }
export type PlanLevelMap = ReadonlyMap<string, WordProgress>

export function initialPlanProgress(): WordProgress {
  return { level: 0, mastered: false, at: -Infinity, A: 0, B: 0, E: 0, F: 0 }
}

export function planLevelKey(entry: WordEntry): string {
  if (entry.practiceSenseId && entry.spellingGroupId) {
    return `sense:${entry.practiceSenseId}:${entry.spellingGroupId}`
  }
  return entry.id ? `entry:${entry.id}` : ''
}

// Cache only catalog links. Progress always comes from the current learner's new read.
const catalogLinks = new WeakMap<WordEntry[], Map<string, string[]>>()

function linkedEntries(vocabulary: WordEntry[]) {
  const cached = catalogLinks.get(vocabulary)
  if (cached) return cached
  const links = new Map<string, string[]>()
  for (const entry of vocabulary) {
    if (!entry.id || !entry.practiceSenseId || !entry.spellingGroupId) continue
    const key = planLevelKey(entry)
    const positions = links.get(key) ?? []
    positions.push(`entry:${entry.id}`)
    links.set(key, positions)
  }
  catalogLinks.set(vocabulary, links)
  return links
}

/** Include progress recorded before a catalog link was verified, even
 * when the new round uses a different textbook. */
export function planLevelLookup(entries: WordEntry[], vocabulary: WordEntry[]) {
  const keys = new Map<string, string>()
  for (const entry of entries) {
    const key = planLevelKey(entry)
    if (!key || keys.has(key)) continue
    keys.set(key, key)
    if (!entry.practiceSenseId || !entry.spellingGroupId) continue
    for (const position of linkedEntries(vocabulary).get(key) ?? []) keys.set(position, key)
  }
  return keys
}

/** A missing row in a loaded level map means a new word. Only legacy data
 * without a persistent identity or level map uses this assignment's answers. */
export function planPairProgress(plan: WeeklyPlan, words: DailySessionWord[], levels?: PlanLevelMap) {
  const byKey = new Map<string, WordProgress>()
  const local = new Map<string, WordProgress>()
  const byId = new Map<string, WordProgress>()
  for (const { entry } of words) {
    const key = planWordKey(plan, entry)
    const identity = planLevelKey(entry)
    const saved = identity ? levels?.get(identity) : undefined
    const progress: WordProgress = saved ?? initialPlanProgress()
    byKey.set(key, progress)
    if (levels && identity) continue
    local.set(key, progress)
    if (entry.id) byId.set(entry.id, progress)
  }
  if (!local.size) return byKey
  for (const day of Object.values(plan.progress)) {
    if (!day?.wordAttempts?.length) continue
    for (const round of completedWordRounds(day.wordAttempts)) {
      const [first, second] = round
      const progress = first.wordEntryId ? byId.get(first.wordEntryId) : local.get(first.key)
      if (!progress) continue
      const type = first.task
      if (type === 'A' || type === 'B' || type === 'E' || type === 'F') progress[type]++
      const at = Date.parse((second ?? first).at)
      if (at >= progress.at) Object.assign(progress, nextStage(round), { at })
    }
  }
  return byKey
}

export const LEVEL_FORMATS = {
  0: ['A/B', 'C4'], 1: ['C4', 'D3'], 2: ['C5', 'C6'], 3: ['D3', 'C6'], 4: ['E/F', 'C6'], 5: ['C6'],
} as const

const formatNames = {
  'A/B': '认读选择', C4: '组合拼写', C5: '混合拼写', C6: '独立默写', D3: '字母挖空', 'E/F': '语境填空',
}

export function levelFormatLabel(level: Level) {
  return LEVEL_FORMATS[level].map(format => formatNames[format]).join(' ＋ ')
}

type Format = 'A' | 'B' | 'C4' | 'C5' | 'C6' | 'D3' | 'E' | 'F'

/** Resolve the same exercise formats for live batches and schedule previews. */
export function levelFormats(
  state: WordProgress, entry: WordEntry | undefined, canUsePassage: (word: WordEntry) => boolean,
  kind: DailySessionWord['kind'] = 'consolidate',
): Format[] {
  const formats = LEVEL_FORMATS[state.level]
  return (kind === 'preview' ? formats.slice(0, 1) : formats).map((format): Format => {
    if (format === 'A/B') return state.A <= state.B ? 'A' : 'B'
    if (format === 'E/F') {
      const example = entry && hasExampleQuestion(entry)
      if (entry && canUsePassage(entry) && (!example || state.E <= state.F)) return 'E'
      if (example) return 'F'
    }
    if (format === 'E/F' || format === 'D3') return entry && !wordGapSource(entry) ? 'C5' : 'D3'
    return format
  })
}

export function buildPlanPairs(
  plan: WeeklyPlan, words: DailySessionWord[], seed: number, canUsePassage: (word: WordEntry) => boolean,
  options: PlanQuestionOptions,
): ConfiguredPlanQuestion[] {
  const progress = planPairProgress(plan, words, options.levels)
  return buildLevelQuestions(words.map(({ entry, kind }) => {
    const key = planWordKey(plan, entry)
    return { key, entry, kind, state: progress.get(key)! }
  }), seed, canUsePassage, options)
}

export function buildLevelQuestions(
  words: { key: string; entry: WordEntry; kind: DailySessionWord['kind']; state: WordProgress }[],
  seed: number, canUsePassage: (word: WordEntry) => boolean, { vocabulary, owner }: PlanQuestionOptions,
): ConfiguredPlanQuestion[] {
  const batch = shuffle(words, seed).map(word => ({
    ...word, formats: levelFormats(word.state, word.entry, canUsePassage, word.kind),
  }))
  const gaps = planLetterGaps(batch.filter(item => item.formats.includes('D3')).map(item => item.entry), seed, owner)
  const pickExample = batch.some(item => item.formats.includes('F'))
    ? createExampleQuestionPicker(vocabulary ?? words.map(word => word.entry), seed) : undefined
  const first: ConfiguredPlanQuestion[] = []
  const second: ConfiguredPlanQuestion[] = []
  batch.forEach(({ entry, key, kind, state, formats }, index) => {
    const id = crypto.randomUUID()
    const { level } = state
    const base = { key, kind }
    const make = (format: Format): ConfiguredPlanQuestion => {
      if (format === 'A' || format === 'B' || format === 'E') return { ...base, type: format }
      if (format === 'F') {
        const example = pickExample?.(entry, index, state.F)
        if (example) return { ...base, ...example }
      }
      if (format === 'D3') {
        const gap = gaps.get(entry)
        if (gap) return { ...base, ...gap, spellingLevel: 3, mask: expandMask(gap.answer, gap.mask, 3, seed + index) }
      }
      return { ...base, type: 'C', spellingLevel: format === 'C4' ? 4 : format === 'C6' ? 6 : 5 }
    }
    first.push({ ...make(formats[0]!), pair: { id, level, position: 1,
      ...(formats.length === 1 && { single: kind }), ...(level === 5 && { mastered: true }) } })
    if (formats[1]) second.push({ ...make(formats[1]), pair: { id, level, position: 2 } })
  })
  const challenges = shuffle(second, seed + 1)
  // Prevent a word from immediately following itself across the pass boundary.
  if (challenges.length && first.length > 1 && challenges[0].key === first.at(-1)?.key) {
    first.unshift(first.pop()!)
  }
  return [...first, ...challenges]
}

export type PlanQuestionOptions = { vocabulary?: WordEntry[]; owner?: string; levels?: PlanLevelMap }
