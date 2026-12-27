import type { WordEntry, WordMasteryInfo, WordMasteryMap, WeeklyPlan } from '@rosie/core'
import { classifyPlanWords, getDailySessionWords, planWordIndex, planWordKey, wordKey } from './english-helpers'
import { configuredPreviewAccess } from './configuredEnglishPlan'
import { completedPlanAttempts } from './planQuestionPairs'
import {
  getWordMasteryLevel,
  MASTERY_ICON,
  ensureStageInit,
  isGraduated,
} from '@rosie/core'
import { todayStr } from '@rosie/core'

export type WeeklyReportWordRow = {
  key: string
  word: string
  kind: 'consolidate' | 'preview'
  unit: string
  lesson: string
  firstScheduledDay: string | null
  lastQuizDay: string | null
  lastScore: number | null
  didQuiz: boolean
  /** 答对次（App 累计计分） */
  correct: number
  /** 答错次 */
  incorrect: number
  /** 判题总次 = 答对 + 答错（每次选项判分累加） */
  totalGrades: number
  /** 0–100，无判题时 null */
  accuracyPercent: number | null
  reviewRounds: number
  lastSeen: string | null
  nextReviewDate: string | null
  /** 相对今天的复习剩余天数，负数为已过期 */
  daysToNextReview: number | null
  stage: number
  level: 0 | 1 | 2 | 3
  isHard: boolean
  isGraduated: boolean
}

const LEVEL_NAME: Record<0 | 1 | 2 | 3, string> = {
  0: '新接触',
  1: '起步',
  2: '巩固中',
  3: '熟练',
}

/**
 * All words in the plan (by scheduled newWordKeys), with first schedule day, daily quiz stats, and current mastery.
 */
export function buildWeeklyReportWordRows(
  plan: WeeklyPlan,
  vocab: WordEntry[],
  masteryMap: WordMasteryMap,
): WeeklyReportWordRow[] {
  const today = todayStr()
  const keyToEntry = planWordIndex(plan, vocab)
  const cls = classifyPlanWords(plan, vocab)

  const firstDay = new Map<string, string | null>()
  const lastQuiz = new Map<string, { date: string; score: number | null }>()
  for (const [index, day] of plan.days.entries()) {
    const access = plan.practice?.mode === 'adaptive' && plan.days.length > 1
      ? configuredPreviewAccess(plan, day.date) : null
    for (const k of day.newWordKeys) {
      if (!firstDay.has(k)) firstDay.set(k, access?.dynamic && cls.get(k) === 'preview' ? null : day.date)
    }
    const progress = plan.progress[day.date]
    if (access?.dynamic) {
      for (const key of access.unlocked) if (!firstDay.get(key)) firstDay.set(key, day.date)
      for (const answer of completedPlanAttempts(progress?.wordAttempts ?? [])) {
        const score = cls.get(answer.key) === 'preview' ? progress?.previewScore : progress?.consolidateScore
        lastQuiz.set(answer.key, { date: day.date, score: score ?? null })
      }
      continue
    }
    if (progress?.quizDone) {
      const quiz = { date: day.date, score: progress.lastScore ?? null }
      for (const { entry } of getDailySessionWords(plan, vocab, masteryMap, index)) {
        lastQuiz.set(planWordKey(plan, entry), quiz)
      }
    }
  }

  const rows: WeeklyReportWordRow[] = []
  for (const [k, firstScheduledDay] of firstDay) {
    const entry = keyToEntry.get(k)
    if (!entry) continue
    const kind: 'consolidate' | 'preview' = cls.get(k) === 'preview' ? 'preview' : 'consolidate'
    const m0: WordMasteryInfo = masteryMap[wordKey(entry)] ?? { correct: 0, incorrect: 0, lastSeen: today }
    const c = m0.correct ?? 0
    const ic = m0.incorrect ?? 0
    const totalGrades = c + ic
    const accuracyPercent
      = totalGrades > 0 ? Math.round((100 * c) / totalGrades) : null
    const m = m0.stage === undefined ? ensureStageInit(m0, today) : m0
    const level = getWordMasteryLevel(c)
    const graduated = isGraduated(m)
    const nextReview = m.nextReviewDate
    const daysToNextReview =
      !graduated && nextReview
        ? Math.round(
          (Date.parse(nextReview + 'T12:00:00') - Date.parse(today + 'T12:00:00')) / 86400000,
        )
        : null
    const reviewRounds = m0.reviewHistory?.length ?? 0
    const lastSeenDisplay = m0.lastSeen || null
    const quiz = lastQuiz.get(k)

    rows.push({
      key: k,
      word: entry.word,
      kind,
      unit: entry.unit,
      lesson: entry.lesson,
      firstScheduledDay,
      lastQuizDay: quiz?.date ?? null,
      lastScore: quiz?.score ?? null,
      didQuiz: Boolean(quiz),
      correct: c,
      incorrect: ic,
      totalGrades,
      accuracyPercent,
      reviewRounds,
      lastSeen: lastSeenDisplay,
      nextReviewDate: graduated ? null : nextReview ?? null,
      daysToNextReview: graduated ? null : daysToNextReview,
      stage: m.stage ?? 0,
      level,
      isHard: m.isHard === true,
      isGraduated: graduated,
    })
  }

  rows.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'consolidate' ? -1 : 1
    if (!a.firstScheduledDay || !b.firstScheduledDay) {
      return Number(!a.firstScheduledDay) - Number(!b.firstScheduledDay) || a.word.localeCompare(b.word)
    }
    return a.firstScheduledDay.localeCompare(b.firstScheduledDay) || a.word.localeCompare(b.word)
  })

  return rows
}

export function wordLevelName(level: 0 | 1 | 2 | 3): string {
  return LEVEL_NAME[level]
}

export { MASTERY_ICON }
