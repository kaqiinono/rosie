import { expandMask, planLevel } from './spellingTraining'
import type { SpellingLevel, EnglishPlanPair, EnglishPlanAttempt, EnglishPlanQuestionFormat, EnglishPlanQuizType, WeeklyPlan, WeekDayProgress, WordEntry } from '@rosie/core'
import { buildPlanPairs, completedPlanAttempts, type PlanQuestionOptions } from './planQuestionPairs'
import { orderPlanQuestions } from './planQuestionOrder'
import { configuredDayWords, planLessonMode, planWordKey, planWordLegacyKey, shuffle, type DailySessionWord } from './english-helpers'
import { createExampleQuestionPicker } from '../word-rounds/example-question'
import { PLAN_TYPES, planLetterGaps, supportsPlanType } from './planQuestionMaterials'

export function buildConfiguredPlanDays(
  dates: string[], requiredKeys: string[], preview: { keys: string[]; perDay: number }[],
  mode?: NonNullable<WeeklyPlan['practice']>['mode'],
) {
  const required = [...new Set(requiredKeys)]
  const assigned = new Set(required)
  const groups = preview.map(({ keys, perDay }) => {
    const words = [...new Set(keys)].filter(key => !assigned.has(key))
    for (const key of words) assigned.add(key)
    return { words, perDay }
  })
  if (mode === 'adaptive' && required.length && dates.length > 1) {
    // Register the shared pool once from day one for offline settlement.
    // Membership does not unlock a word or add it to the required workload.
    const pool = groups.flatMap(group => group.words)
    return {
      days: dates.map((date, index) => ({
        date, newWordKeys: index === 0 ? [...required, ...pool] : [...required],
      })),
      unassigned: [] as string[],
    }
  }
  return {
    days: dates.map((date, index) => ({
      date,
      newWordKeys: [...required, ...groups.flatMap(({ words, perDay }) =>
        words.slice(index * perDay, (index + 1) * perDay))],
    })),
    unassigned: groups.flatMap(({ words, perDay }) => words.slice(dates.length * perDay)),
  }
}

export { configuredDayWords }

function attemptsForPlan(plan: WeeklyPlan) {
  return Object.values(plan.progress).flatMap(day => Array.isArray(day?.wordAttempts) ? day.wordAttempts : [])
}

function independentSpelling(answer: EnglishPlanAttempt) {
  return answer.task === 'C' && answer.independent && !answer.usedHint && (answer.spellingLevel ?? 6) === 6
}

function previewCovered(answer: EnglishPlanAttempt) {
  return answer.correct && !answer.usedHint && (answer.independent ||
    (answer.pair?.single === 'preview' && answer.task === 'C' &&
      (answer.spellingLevel === 4 || answer.spellingLevel === 5)))
}

function spellingFromKey(key: string) {
  const spelling = planWordLegacyKey(key).split('::').slice(2).join('::')
  return spelling.trim().toLowerCase().replace(/\s+/g, ' ') || key
}

type PreviewPlan = Pick<WeeklyPlan, 'days' | 'wordKinds' | 'progress' | 'practice' | 'dailyLessonModes'>

function passedKeys(attempts: EnglishPlanAttempt[], required: string[]) {
  const keys = new Set(required)
  return new Set(attempts.filter(a => keys.has(a.key) && independentSpelling(a) && a.correct &&
    (!a.pair || (a.pair.level >= 3 && a.pair.single !== 'preview'))).map(a => a.key))
}

function spellingCount(keys: Iterable<string>) {
  return new Set(Array.from(keys, spellingFromKey)).size
}

// Only settled pairs earn unlocks. A spelling can earn once per assigned day.
// Looking back at a date must not expose later answers or change its required review.
export function configuredPreviewAccess(plan: PreviewPlan, date: string) {
  const { required, preview, dynamic } = configuredDayWords(plan, date)
  const practice = plan.practice
  const canSpell = practice && (practice.mode === 'adaptive' ||
    (practice.spellingMode !== 'phonics' && practice.spellingMode !== 'mixed' &&
      (practice.consolidateTypes.includes('C') ||
        (practice.previewTypes.includes('C') && Object.values(plan.dailyLessonModes ?? {}).includes('both')))))
  const progressive = Boolean(canSpell && required.length && preview.length)
  const attempts = completedPlanAttempts(plan.progress[date]?.wordAttempts ?? [])
  const passed = passedKeys(attempts, required)
  const unlocked = new Set<string>()
  let carried = 0
  if (dynamic) {
    const pool = new Set(preview)
    let cursor = 0
    for (const day of plan.days) {
      if (day.date > date) continue
      const current = day.date === date
      const settled = current ? attempts : completedPlanAttempts(plan.progress[day.date]?.wordAttempts ?? [])
      const earned = current ? passed : passedKeys(settled,
        day.newWordKeys.filter(key => plan.wordKinds?.[key] !== 'preview'))
      if (current) carried = unlocked.size
      const target = unlocked.size + spellingCount(earned)
      // Preserve words actually practised under a previous fixed schedule.
      for (const answer of settled) {
        if (unlocked.size >= target) break
        if (pool.has(answer.key)) unlocked.add(answer.key)
      }
      while (unlocked.size < target && cursor < preview.length) unlocked.add(preview[cursor++])
    }
  } else {
    const count = progressive ? spellingCount(passed) : preview.length
    for (const key of preview.slice(0, count)) unlocked.add(key)
  }
  const limit = progressive ? Math.min(preview.length, carried + spellingCount(required)) : preview.length
  const covered = new Set(attempts.filter(previewCovered).map(a => a.key))
  const pending = new Set([...unlocked].filter(key => !covered.has(key)))
  // A first correct preview counts as coverage, but it still has spelling stages to practise.
  const mixPreview = progressive && (practice?.mode === 'adaptive' ? unlocked : pending).size > 0
  return { progressive, dynamic, carried, unlocked, pending, passed, required, limit, mixPreview }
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
  if (!access.mixPreview) return required

  const latest = new Map<string, EnglishPlanAttempt>()
  const history = access.dynamic
    ? plan.days.filter(day => day.date <= date).flatMap(day => plan.progress[day.date]?.wordAttempts ?? [])
    : plan.progress[date]?.wordAttempts ?? []
  for (const answer of history) {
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
  const additions = preview.filter(word => plan.practice?.mode === 'adaptive' || pending.has(keyOf(word))).sort(oldestFirst)
    .slice(0, Math.max(1, Math.floor(review.length / 2)))
  return [...weak, ...review.sort(oldestFirst).slice(0, Math.max(1, review.length - additions.length)), ...additions]
}

export type PlanActivity = Pick<WeeklyPlan, 'dailyWordEntryIds'> & {
  practised: ReadonlySet<string>
  started: ReadonlySet<string>
}

export function configuredPlanProgress(plan: WeeklyPlan, date: string) {
  const day = configuredDayWords(plan, date)
  const previewAccess = configuredPreviewAccess(plan, date)
  const available = day.dynamic ? [...previewAccess.unlocked] : day.preview
  const planKeys = new Set(plan.days.flatMap(item => item.newWordKeys))
  const required = [...planKeys].filter(key => plan.wordKinds?.[key] !== 'preview')
  const preview = [...planKeys].filter(key => plan.wordKinds?.[key] === 'preview')
  // Keep plan coverage separate from global mastery and independent spelling.
  // A first pass is visible, but only matching slots on one assignment earn credit.
  const practised = new Set<string>()
  const started = new Set<string>()
  const attempts: EnglishPlanAttempt[] = []
  const todayPractised = new Set<string>()
  let todayAttempts: EnglishPlanAttempt[] = []
  const pending = plan.pendingSession
  const dates = new Set(Object.keys(plan.progress))
  if (pending) dates.add(pending.selectedDate)
  for (const assignedDate of dates) {
    const saved = plan.progress[assignedDate]
    const recorded = Array.isArray(saved?.wordAttempts) ? saved.wordAttempts : []
    const draft = pending?.selectedDate === assignedDate
      ? pending.quizResults.flatMap(result => result.planAttempt ? [result.planAttempt] : []) : []
    const answers = [...recorded, ...draft].filter(answer => {
      const id = plan.dailyWordEntryIds?.[answer.key]
      return planKeys.has(answer.key) && (!id || !answer.wordEntryId || id === answer.wordEntryId)
    })
    const complete = completedPlanAttempts(answers)
    if (assignedDate === date) todayAttempts = complete
    for (const answer of answers) started.add(answer.key)
    for (const answer of complete) {
      practised.add(answer.key)
      if (assignedDate === date) todayPractised.add(answer.key)
    }
    attempts.push(...complete)
    // Older submissions only recorded completion of a group. Never infer
    // dictation, unlocked previews, or a correct answer from that flag.
    if (!saved?.wordAttempts && (saved?.consolidateDone || saved?.previewDone)) {
      const scope = configuredDayWords(plan, assignedDate)
      const covered = [
        ...(saved.consolidateDone ? scope.required : []),
        ...(!scope.dynamic && saved.previewDone ? scope.preview : []),
      ]
      for (const key of covered) {
        practised.add(key)
        if (assignedDate === date) todayPractised.add(key)
      }
    }
  }
  for (const key of practised) started.delete(key)
  const activity: PlanActivity = { practised, started, dailyWordEntryIds: plan.dailyWordEntryIds }
  const todaySpelling = new Set(todayAttempts
    .filter(answer => independentSpelling(answer) && answer.correct).map(answer => answer.key))
  const passedPreview = new Set(attempts.filter(previewCovered).map(answer => answer.key))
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
    previewAccess,
    activity,
    practisedCount: practised.size,
    startedCount: started.size,
    totalCount: planKeys.size,
    requiredToday: day.required.length,
    requiredPractised: day.required.filter(key => todayPractised.has(key)).length,
    requiredSpelled: day.required.filter(key => todaySpelling.has(key)).length,
    requiredTotal: required.length,
    requiredMastered: mastered.length,
    requiredMasteredKeys: new Set(mastered),
    previewTotal: preview.length,
    previewCovered: preview.filter(key => passedPreview.has(key)).length,
    previewToday: available.length,
    previewPractised: available.filter(key => todayPractised.has(key)).length,
  }
}

export function mergeConfiguredPlanDay(
  plan: PreviewPlan, date: string, attempts: EnglishPlanAttempt[], score: number,
): WeekDayProgress {
  const previous = plan.progress[date]
  const day = configuredDayWords(plan, date)
  const keys = new Set([...day.required, ...day.preview])
  const byId = new Map((previous?.wordAttempts ?? []).map(attempt => [attempt.id, attempt]))
  for (const attempt of attempts) if (keys.has(attempt.key)) byId.set(attempt.id, attempt)
  const wordAttempts = [...byId.values()]
  const practised = new Set(completedPlanAttempts(wordAttempts).map(answer => answer.key))
  const requiredKeys = new Set(day.required)
  const requiredAnswers = attempts.filter(answer => requiredKeys.has(answer.key))
  const previewAnswers = attempts.filter(answer => keys.has(answer.key) && !requiredKeys.has(answer.key))
  const consolidateDone = day.required.every(key => practised.has(key))
  const available = day.dynamic ? [...configuredPreviewAccess({
    ...plan, progress: { ...plan.progress, [date]: { ...previous, quizDone: false, wordAttempts } },
  }, date).unlocked] : day.preview
  const previewDone = available.every(key => practised.has(key))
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
  pair?: EnglishPlanPair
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

export function buildConfiguredPlanQuestions(
  plan: WeeklyPlan, words: DailySessionWord[], seed: number,
  canUsePassage: (word: WordEntry) => boolean, options: PlanQuestionOptions = {},
): ConfiguredPlanQuestion[] {
  const practice = plan.practice
  if (practice?.mode === 'adaptive') return buildPlanPairs(plan, words, seed, canUsePassage, options)
  const { vocabulary, owner } = options
  const recorded = attemptsForPlan(plan)
  const pickExample = practice && (practice.consolidateTypes.includes('F') || practice.previewTypes.includes('F'))
    ? createExampleQuestionPicker(vocabulary ?? words.map(word => word.entry), seed) : undefined
  const gapWords = words.filter(word => selectedPlanWordTypes(plan, word).includes('D')).map(word => word.entry)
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
    const selected = selectedPlanWordTypes(plan, word)
    const known = word.met ||
      history.some(a => (a.task === 'D' || a.task === 'cloze') && a.correct && a.independent)
    const writingLevel = planLevel(practice?.spellingMode, 'C', history, known)
    const gap = gaps?.get(word.entry)
    const types = selected.filter(type => type === 'D' ? Boolean(gap) : supportsPlanType(word.entry, type, canUsePassage))
    if (!types.length || (plan.practice?.mode === 'all' && selected.includes('E') && !types.includes('E'))) {
      throw new Error(`${word.entry.word} 无法使用计划中勾选的题型，请修改题型或检查课文。`)
    }
    const chosen = practice?.mode === 'random'
      ? [leastPractised(shuffle(types, seed + index + 1), history)] : types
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
