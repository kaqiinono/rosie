import type { EnglishPlanAttempt, EnglishPlanQuestionFormat, EnglishPlanQuizType, WeeklyPlan, WeekDayProgress, WordEntry } from '@rosie/core'
import { supabase } from '@rosie/core'
import { orderPlanQuestions } from './planQuestionOrder'
import { planLessonMode, planWordKey, shuffle, type DailySessionWord } from './english-helpers'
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
    .filter(answer => answer.task === 'C' && answer.independent && answer.correct).map(answer => answer.key))
  const passedPreview = new Set(attempts.filter(answer => answer.correct).map(answer => answer.key))
  const spellingByKey = new Map<string, EnglishPlanAttempt[]>()
  for (const answer of attempts) {
    if (answer.task !== 'C') continue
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

export type SharedPlanSkills = { meaning: ReadonlySet<string>; spelling: ReadonlySet<string> }

export async function readSharedPlanSkills(owner: string, words: WordEntry[]): Promise<SharedPlanSkills> {
  const targetIds = [...new Set(words.flatMap(word => [word.practiceSenseId, word.spellingGroupId])
    .filter((id): id is string => Boolean(id)))]
  const meaning = new Set<string>()
  const spelling = new Set<string>()
  if (!targetIds.length) return { meaning, spelling }
  // Keep the ID filter small enough for a single Data API request.
  const targetsPerRequest = 100
  for (let offset = 0; offset < targetIds.length; offset += targetsPerRequest) {
    const { data, error } = await supabase.from('vocabulary_skill_progress')
      .select('skill,target_id').eq('user_id', owner).in('skill', ['meaning', 'spelling'])
      .in('target_id', targetIds.slice(offset, offset + targetsPerRequest)).gt('stage', 0)
    if (error) throw error
    for (const row of data ?? []) {
      if (row.skill === 'meaning') meaning.add(row.target_id)
      if (row.skill === 'spelling') spelling.add(row.target_id)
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

function adaptiveQuestion(key: string, word: DailySessionWord, attempts: EnglishPlanAttempt[], shared?: SharedPlanSkills): ConfiguredPlanQuestion {
  const { entry, kind } = word
  const recognisedA = attempts.some(a => a.task === 'A' && a.correct)
  const recognisedB = attempts.some(a => a.task === 'B' && a.correct)
  if (kind === 'preview') return { key, kind, type: recognisedA ? 'B' : 'A' }
  const spelling = attempts.find(a => a.task === 'C')
  const cloze = attempts.find(a => a.task === 'cloze')
  const lastChoice = attempts.find(a => a.task === 'A' || a.task === 'B')
  const recognised = recognisedA && recognisedB ||
    (!attempts.length && entry.practiceSenseId && shared?.meaning.has(entry.practiceSenseId))
  if (spelling?.correct || (cloze?.correct && (!spelling || cloze.at > spelling.at)) ||
    (!spelling && entry.spellingGroupId && shared?.spelling.has(entry.spellingGroupId))) {
    return { key, kind, type: 'C' }
  }
  if (recognised || spelling) {
    const revealedHalf = configuredPlanLetterCue(entry)
    if (!cloze || cloze.correct || (spelling && spelling.at > cloze.at) ||
      (lastChoice?.correct && lastChoice.at > cloze.at)) return { key, kind, type: 'C', revealedHalf }
  }
  return { key, kind, type: recognisedA ? 'B' : 'A' }
}

export function buildConfiguredPlanQuestions(
  plan: WeeklyPlan, words: DailySessionWord[], seed: number,
  canUsePassage: (word: WordEntry) => boolean, shared?: SharedPlanSkills,
  advanceDay?: string, vocabulary?: WordEntry[], owner?: string,
): ConfiguredPlanQuestion[] {
  const recorded = attemptsForPlan(plan)
  const practice = plan.practice
  const pickExample = practice && practice.mode !== 'adaptive' &&
    (practice.consolidateTypes.includes('F') || practice.previewTypes.includes('F'))
    ? createExampleQuestionPicker(vocabulary ?? words.map(word => word.entry), seed) : undefined
  const gapWords = words.filter(word => selectedPlanWordTypes(plan, word).includes('E')).map(word => word.entry)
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
    if (plan.practice?.mode === 'adaptive') {
      const attempts = attemptsByKey.get(key) ?? []
      const question = adaptiveQuestion(key, word, attempts.filter(answer => answer.independent)
        .sort((a, b) => b.at.localeCompare(a.at)), shared)
      if (advanceDay && (word.kind === 'preview' || attempts.some(answer =>
        answer.day === advanceDay && answer.task === configuredQuestionStage(question)))) return []
      return [question]
    }
    const selected = selectedPlanWordTypes(plan, word)
    const gap = gaps?.get(word.entry)
    const types = selected.filter(type => type === 'E' ? Boolean(gap) : supportsPlanType(word.entry, type, canUsePassage))
    if (!types.length || (plan.practice?.mode === 'all' && selected.includes('D') && !types.includes('D'))) {
      throw new Error(`${word.entry.word} 无法使用计划中勾选的题型，请修改题型或检查课文。`)
    }
    const chosen = plan.practice?.mode === 'random' ? shuffle(types, seed + index + 1).slice(0, 1) : types
    return chosen.map(type => {
      if (type === 'E') {
        if (!gap) throw new Error(`${word.entry.word} 没有可用的挖空题目。`)
        return { key, kind: word.kind, ...gap }
      }
      if (type === 'F') {
        const example = pickExample?.(word.entry, index)
        if (!example) throw new Error(`${word.entry.word} 没有可用于填空的例句。`)
        return { key, kind: word.kind, ...example }
      }
      return { key, kind: word.kind, type }
    })
  })
  return orderPlanQuestions(groups, shuffled, seed + 1)
}
