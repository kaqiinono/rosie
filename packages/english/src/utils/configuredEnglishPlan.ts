import { expandMask, planLevel } from './spellingTraining'
import type { SpellingLevel, EnglishPlanAttempt, EnglishPlanQuestionFormat, EnglishPlanQuizType, WeeklyPlan, WeekDayProgress, WordEntry } from '@rosie/core'
import { supabase } from '@rosie/core'
import { businessDate, shiftCalendarDay, todayStr } from '@rosie/core/calendar'
import { orderPlanQuestions, PLAN_QUESTION_PROFILES } from './planQuestionOrder'
import { planLessonMode, planWordKey, planWordLegacyKey, shuffle, type DailySessionWord } from './english-helpers'
import { createExampleQuestionPicker } from '../word-rounds/example-question'
import { PLAN_TYPES, planLetterGaps, supportsPlanType } from './planQuestionMaterials'

export function buildConfiguredPlanDays(
  dates: string[], requiredKeys: string[], preview: { keys: string[]; perDay: number }[],
) {
  const required = [...new Set(requiredKeys)]
  const assigned = new Set(required)
  const groups = preview.map(({ keys, perDay }) => {
    const words = [...new Set(keys)].filter(key => !assigned.has(key))
    for (const key of words) assigned.add(key)
    return { words, perDay }
  })
  return {
    days: dates.map((date, index) => ({
      date,
      newWordKeys: [...required, ...groups.flatMap(({ words, perDay }) =>
        words.slice(index * perDay, (index + 1) * perDay))],
    })),
    unassigned: groups.flatMap(({ words, perDay }) => words.slice(dates.length * perDay)),
  }
}

export function configuredDayWords(plan: Pick<WeeklyPlan, 'days' | 'wordKinds'>, date: string) {
  const keys = plan.days.find(day => day.date === date)?.newWordKeys ?? []
  return {
    required: keys.filter(key => plan.wordKinds?.[key] !== 'preview'),
    preview: keys.filter(key => plan.wordKinds?.[key] === 'preview'),
  }
}

function attemptsForPlan(plan: WeeklyPlan) {
  return Object.values(plan.progress).flatMap(day => Array.isArray(day?.wordAttempts) ? day.wordAttempts : [])
}

function independentSpelling(answer: EnglishPlanAttempt) {
  return answer.task === 'C' && answer.independent && (answer.spellingLevel ?? 6) === 6
}

function spellingFromKey(key: string) {
  const spelling = planWordLegacyKey(key).split('::').slice(2).join('::')
  return spelling.trim().toLowerCase().replace(/\s+/g, ' ') || key
}

// Unlock only from settled answers on this assignment. Cross-plan history
// determines question difficulty, never how many preview words are available.
export function configuredPreviewAccess(plan: WeeklyPlan, date: string) {
  const { required, preview } = configuredDayWords(plan, date)
  const practice = plan.practice
  const canSpell = practice && practice.spellingMode !== 'phonics' && practice.spellingMode !== 'mixed' &&
    (practice.mode === 'adaptive' || practice.consolidateTypes.includes('C') ||
      (practice.previewTypes.includes('C') && Object.values(plan.dailyLessonModes ?? {}).includes('both')))
  const progressive = Boolean(canSpell && required.length && preview.length)
  const attempts = plan.progress[date]?.wordAttempts ?? []
  const requiredKeys = new Set(required)
  const passed = new Set(attempts.filter(a => requiredKeys.has(a.key) && independentSpelling(a) && a.correct)
    .map(a => a.key))
  // Two lessons can assign different keys to the same spelling.
  const limit = progressive ? Math.min(preview.length, new Set(required.map(spellingFromKey)).size) : preview.length
  const count = progressive ? new Set([...passed].map(spellingFromKey)).size : preview.length
  const unlocked = new Set(preview.slice(0, count))
  const covered = new Set(attempts.filter(a => a.independent && a.correct).map(a => a.key))
  const pending = new Set([...unlocked].filter(key => !covered.has(key)))
  return { progressive, unlocked, pending, passed, required, limit }
}

/** Select a new round only. Saved rounds retain their original slots and order. */
export function configuredRoundWords(
  plan: WeeklyPlan, date: string, words: DailySessionWord[], task: 'all' | DailySessionWord['kind'],
  access = configuredPreviewAccess(plan, date),
) {
  const { progressive, unlocked, pending, passed } = access
  if (!progressive) return task === 'all' ? words : words.filter(word => word.kind === task)
  const keyOf = (word: DailySessionWord) => planWordKey(plan, word.entry)
  const preview = words.filter(word => word.kind === 'preview' && unlocked.has(keyOf(word)))
  if (task === 'preview') return preview
  const required = words.filter(word => word.kind === 'consolidate')
  if (!pending.size) return required

  const latest = new Map<string, EnglishPlanAttempt>()
  for (const answer of plan.progress[date]?.wordAttempts ?? []) {
    if ((latest.get(answer.key)?.at ?? '') <= answer.at) latest.set(answer.key, answer)
  }
  const oldestFirst = (a: DailySessionWord, b: DailySessionWord) =>
    (latest.get(keyOf(a))?.at ?? '').localeCompare(latest.get(keyOf(b))?.at ?? '')
  const weak: DailySessionWord[] = []
  const review: DailySessionWord[] = []
  for (const word of required) {
    const key = keyOf(word)
    if (passed.has(key) && latest.get(key)?.correct) review.push(word)
    else weak.push(word)
  }
  // Keep every weak word and rotate the least recently practised strong words.
  // Even with just one pass, include both consolidation and a new preview.
  const additions = preview.filter(word => pending.has(keyOf(word))).sort(oldestFirst)
    .slice(0, Math.max(1, Math.floor(review.length / 2)))
  return [...weak, ...review.sort(oldestFirst).slice(0, Math.max(1, review.length - additions.length)), ...additions]
}

export function configuredPlanProgress(plan: WeeklyPlan, date: string) {
  const day = configuredDayWords(plan, date)
  const planKeys = new Set(plan.days.flatMap(item => item.newWordKeys))
  const required = [...planKeys].filter(key => plan.wordKinds?.[key] !== 'preview')
  const preview = [...planKeys].filter(key => plan.wordKinds?.[key] === 'preview')
  const pending = plan.pendingSession?.quizResults.flatMap(result => result.planAttempt ? [result.planAttempt] : []) ?? []
  const attempts = [...attemptsForPlan(plan), ...pending].filter(answer => answer.independent)
  const todayAttempts = [
    ...(plan.progress[date]?.wordAttempts ?? []),
    ...(plan.pendingSession?.selectedDate === date ? pending : []),
  ]
  const todayPractised = new Set(todayAttempts.map(answer => answer.key))
  const todaySpelling = new Set(todayAttempts
    .filter(answer => independentSpelling(answer) && answer.correct).map(answer => answer.key))
  const passedPreview = new Set(attempts.filter(answer => answer.correct).map(answer => answer.key))
  const spellingByKey = new Map<string, EnglishPlanAttempt[]>()
  for (const answer of attempts) {
    if (!independentSpelling(answer)) continue
    const wordAnswers = spellingByKey.get(answer.key)
    if (wordAnswers) wordAnswers.push(answer)
    else spellingByKey.set(answer.key, [answer])
  }
  const mastered = required.filter(key => {
    const spellings = spellingByKey.get(key)?.sort((a, b) => b.at.localeCompare(a.at)) ?? []
    const dates = new Map<string, boolean>()
    for (const answer of spellings) if (!dates.has(answer.day)) dates.set(answer.day, answer.correct)
    return spellings[0]?.correct && [...dates.values()].filter(Boolean).length >= 2
  })
  return {
    previewAccess: configuredPreviewAccess(plan, date),
    requiredToday: day.required.length,
    requiredPractised: day.required.filter(key => todayPractised.has(key)).length,
    requiredSpelled: day.required.filter(key => todaySpelling.has(key)).length,
    requiredTotal: required.length,
    requiredMastered: mastered.length,
    requiredMasteredKeys: new Set(mastered),
    previewTotal: preview.length,
    previewCovered: preview.filter(key => passedPreview.has(key)).length,
    previewToday: day.preview.length,
    previewPractised: day.preview.filter(key => todayPractised.has(key)).length,
  }
}

export function mergeConfiguredPlanDay(
  plan: Pick<WeeklyPlan, 'days' | 'wordKinds' | 'progress'>, date: string, attempts: EnglishPlanAttempt[], score: number,
): WeekDayProgress {
  const previous = plan.progress[date]
  const day = configuredDayWords(plan, date)
  const keys = new Set([...day.required, ...day.preview])
  const byId = new Map((previous?.wordAttempts ?? []).map(attempt => [attempt.id, attempt]))
  for (const attempt of attempts) if (keys.has(attempt.key)) byId.set(attempt.id, attempt)
  const wordAttempts = [...byId.values()]
  const practised = new Set(wordAttempts.map(answer => answer.key))
  const requiredKeys = new Set(day.required)
  const requiredAnswers = attempts.filter(answer => requiredKeys.has(answer.key))
  const previewAnswers = attempts.filter(answer => keys.has(answer.key) && !requiredKeys.has(answer.key))
  const consolidateDone = day.required.every(key => practised.has(key))
  const previewDone = day.preview.every(key => practised.has(key))
  const quizDone = consolidateDone && (day.required.length ? true : previewDone) && keys.size > 0
  const percent = (answers: EnglishPlanAttempt[]) => Math.round(
    100 * answers.filter(answer => answer.correct).length / answers.length,
  )
  return {
    ...previous, quizDone, consolidateDone, previewDone,
    ...(quizDone ? { completedAt: previous?.completedAt ?? attempts[0]?.day } : {}),
    ...(requiredAnswers.length ? { consolidateScore: percent(requiredAnswers) } : {}),
    ...(previewAnswers.length ? { previewScore: percent(previewAnswers) } : {}),
    lastScore: day.required.length && !requiredAnswers.length ? previous?.lastScore : score,
    wordAttempts,
  }
}

type SpellingResult = { at: string; correct: boolean }
export type SharedPlanSkills = { meaning: ReadonlySet<string>; spelling: ReadonlyMap<string, SpellingResult> }

export async function readSharedPlanSkills(owner: string, words: WordEntry[]): Promise<SharedPlanSkills> {
  const targetIds = [...new Set(words.flatMap(word => [word.practiceSenseId, word.spellingGroupId])
    .filter((id): id is string => Boolean(id)))]
  const meaning = new Set<string>()
  const spelling = new Map<string, SpellingResult>()
  if (!targetIds.length) return { meaning, spelling }
  // Keep the ID filter small enough for a single Data API request.
  const targetsPerRequest = 100
  for (let offset = 0; offset < targetIds.length; offset += targetsPerRequest) {
    const ids = targetIds.slice(offset, offset + targetsPerRequest)
    const [meanings, results] = await Promise.all([
      supabase.from('vocabulary_skill_progress').select('target_id').eq('user_id', owner)
        .eq('skill', 'meaning').in('target_id', ids).gt('stage', 0),
      supabase.rpc('read_plan_spelling_results', { p_owner: owner, p_targets: ids }),
    ])
    if (meanings.error) throw meanings.error
    for (const row of meanings.data ?? []) meaning.add(row.target_id)
    for (const row of results.data ?? []) {
      spelling.set(row.target_id, { at: row.answered_at, correct: row.correct })
    }
  }
  return { meaning, spelling }
}

export function selectedPlanWordTypes(plan: Pick<WeeklyPlan, 'practice' | 'dailyLessonModes'>, word: DailySessionWord) {
  const { practice } = plan
  if (!practice || practice.mode === 'adaptive') return []
  const { entry, kind } = word
  const mixed = planLessonMode(plan, entry) === 'both'
  const selected = mixed ? [...practice.consolidateTypes, ...practice.previewTypes]
    : kind === 'consolidate' ? practice.consolidateTypes : practice.previewTypes
  return PLAN_TYPES.filter(type => selected.includes(type))
}

export type ConfiguredPlanQuestion = EnglishPlanQuestionFormat & {
  spellingLevel?: SpellingLevel
  key: string
  kind: DailySessionWord['kind']
  revealedHalf?: number
}

export function planAnswerCorrect(answer: { finalCorrect: boolean; usedRetry: boolean }, configured: boolean) {
  return answer.finalCorrect && (!configured || !answer.usedRetry)
}

export function configuredQuestionStage(question: { type: EnglishPlanQuizType; revealedHalf?: number }) {
  return question.type === 'C' && question.revealedHalf ? 'cloze' as const : question.type
}

export function configuredPlanLetterCue(entry: WordEntry) {
  const parts = entry.word.match(/\p{L}/gu) ?? []
  return parts.length >= 2 ? Math.floor(parts.length / 2) : undefined
}

// Rotate among equally suitable formats, independently of the number of
// spelling levels. An assisted C still needs an independent check.
function leastPractised(types: EnglishPlanQuizType[], history: EnglishPlanAttempt[]) {
  const counts = new Map<EnglishPlanQuizType, number>()
  for (const a of history) if (a.task !== 'cloze') counts.set(a.task, (counts.get(a.task) ?? 0) + 1)
  return types.reduce((best, type) => (counts.get(type) ?? 0) < (counts.get(best) ?? 0) ? type : best)
}

// Merge a just-finished local round with cross-plan receipts by answer time.
function latestSpelling(history: EnglishPlanAttempt[], shared?: SpellingResult) {
  let latest = shared
  for (const attempt of history) {
    if (!independentSpelling(attempt)) continue
    const time = Date.parse(attempt.at)
    if (!Number.isFinite(time)) continue
    if (!latest || time > Date.parse(latest.at) || (time === Date.parse(latest.at) && !attempt.correct)) {
      latest = attempt
    }
  }
  return latest
}

function guidedWritingLevel(history: EnglishPlanAttempt[]): SpellingLevel {
  const last = history.find(a => a.task === 'C' || a.task === 'D' || a.task === 'cloze')
  if (last?.task === 'C' && last.correct) {
    if (last.spellingLevel === 4) return 5
    if (last.spellingLevel === 5) return 6
  }
  return 4
}

function adaptiveType(word: DailySessionWord, history: EnglishPlanAttempt[], shared: SharedPlanSkills | undefined,
  available: EnglishPlanQuizType[], context: {
    spelling?: SpellingResult; recentPass: boolean; since: string; today: string; advanceDay?: string
  }): EnglishPlanQuizType {
  const { spelling, recentPass, since, today, advanceDay } = context
  const { entry } = word
  const choices: EnglishPlanQuizType[] = ['B', 'A']
  if (word.kind === 'preview') return leastPractised(choices, history)
  const written = history.find(a => a.task === 'C')
  const recognised = word.met || spelling || written || (entry.practiceSenseId && shared?.meaning.has(entry.practiceSenseId)) ||
    history.some(a => a.task === 'D' || a.task === 'cloze' || ((a.task === 'A' || a.task === 'B') && a.correct && a.independent))
  if (!recognised) {
    const fresh = choices.find(type => !history.some(a => a.task === type))
    if (fresh) return fresh
  }
  // A required word stays in writing practice. Only an explicit extra round
  // after today's independent dictation can offer unused context exercises.
  if (recentPass) {
    if (advanceDay && history.some(a => a.day === advanceDay && independentSpelling(a) && a.correct)) {
      const extra = available.find(type => (type === 'E' || type === 'F') && !history.some(a => a.task === type))
      if (extra) return extra
    }
    return 'C'
  }
  const gap = history.find(a => a.task === 'D' || a.task === 'cloze')
  // A guided success continues the local spelling sequence, without granting
  // independent credit or overriding a newer miss from another plan.
  if (written?.correct && !independentSpelling(written) &&
    (!gap || Date.parse(written.at) > Date.parse(gap.at)) &&
    (!spelling || Date.parse(written.at) > Date.parse(spelling.at))) {
    const day = businessDate(written.at)
    if (day >= since && day <= today) return 'C'
  }
  const gapPassed = gap?.correct && gap.independent &&
    (!spelling || Date.parse(gap.at) > Date.parse(spelling.at)) &&
    (!written || written.correct || Date.parse(gap.at) > Date.parse(written.at))
  return available.includes('D') && !gapPassed ? 'D' : 'C'
}

const adaptiveFormats = [...PLAN_TYPES].sort((a, b) =>
  PLAN_QUESTION_PROFILES[a].difficulty - PLAN_QUESTION_PROFILES[b].difficulty)

export function buildConfiguredPlanQuestions(
  plan: WeeklyPlan, words: DailySessionWord[], seed: number,
  canUsePassage: (word: WordEntry) => boolean, shared?: SharedPlanSkills,
  advanceDay?: string, vocabulary?: WordEntry[], owner?: string,
): ConfiguredPlanQuestion[] {
  const recorded = attemptsForPlan(plan)
  const today = todayStr()
  const since = shiftCalendarDay(today, -6)
  const practice = plan.practice
  const pickExample = practice && (practice.mode === 'adaptive' || practice.consolidateTypes.includes('F') || practice.previewTypes.includes('F'))
    ? createExampleQuestionPicker(vocabulary ?? words.map(word => word.entry), seed) : undefined
  const gapWords = words.filter(word => practice?.mode === 'adaptive' || selectedPlanWordTypes(plan, word).includes('D')).map(word => word.entry)
  const gaps = gapWords.length ? planLetterGaps(gapWords, seed, owner) : undefined
  const attemptsByKey = new Map<string, EnglishPlanAttempt[]>()
  for (const answer of recorded) {
    const wordAnswers = attemptsByKey.get(answer.key)
    if (wordAnswers) wordAnswers.push(answer)
    else attemptsByKey.set(answer.key, [answer])
  }
  const shuffled = shuffle(words, seed)
  const groups = shuffled.map((word, index): ConfiguredPlanQuestion[] => {
    const key = planWordKey(plan, word.entry)
    const history = attemptsByKey.get(key) ?? []
    const adaptive = practice?.mode === 'adaptive'
    if (adaptive) history.sort((a, b) => b.at.localeCompare(a.at))
    const selected: EnglishPlanQuizType[] = adaptive ? adaptiveFormats : selectedPlanWordTypes(plan, word)
    const spelling = latestSpelling(history, word.entry.spellingGroupId
      ? shared?.spelling.get(word.entry.spellingGroupId) : undefined)
    const spellingDay = spelling && businessDate(spelling.at)
    const recentPass = Boolean(spelling?.correct && spellingDay && spellingDay >= since && spellingDay <= today)
    const known = adaptive ? recentPass : word.met ||
      history.some(a => (a.task === 'D' || a.task === 'cloze') && a.correct && a.independent)
    const writingLevel = adaptive && (practice.spellingMode ?? 'smart') === 'smart'
      ? (recentPass ? 6 : guidedWritingLevel(history))
      : planLevel(practice?.spellingMode, 'C', history, known)
    const gap = gaps?.get(word.entry)
    const types = selected.filter(type => type === 'D' ? Boolean(gap) : supportsPlanType(word.entry, type, canUsePassage))
    if (!types.length || (plan.practice?.mode === 'all' && selected.includes('E') && !types.includes('E'))) {
      throw new Error(`${word.entry.word} 无法使用计划中勾选的题型，请修改题型或检查课文。`)
    }
    const chosen = adaptive ? [adaptiveType(word, history, shared, types, { spelling, recentPass, since, today, advanceDay })]
      : practice?.mode === 'random' ? [leastPractised(shuffle(types, seed + index + 1), history)] : types
    if (advanceDay && adaptive && word.kind === 'consolidate' && history.some(a =>
      a.day === advanceDay && a.task === chosen[0] &&
      (a.task !== 'C' || a.spellingLevel === writingLevel))) return []
    return chosen.map(type => {
      if (type === 'D') {
        if (!gap) throw new Error(`${word.entry.word} 没有可用的挖空题目。`)
        const spellingLevel = planLevel(practice?.spellingMode, 'D', history, known)
        return { key, kind: word.kind, ...gap, spellingLevel,
          mask: expandMask(gap.answer, gap.mask, spellingLevel, seed + index) }
      }
      if (type === 'F') {
        const example = pickExample?.(word.entry, index)
        if (!example) throw new Error(`${word.entry.word} 没有可用于填空的例句。`)
        return { key, kind: word.kind, ...example }
      }
      if (type === 'C') return { key, kind: word.kind, type, spellingLevel: writingLevel }
      return { key, kind: word.kind, type }
    })
  })
  return orderPlanQuestions(groups, shuffled, seed + 1)
}
