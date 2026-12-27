import { completedPlanAttempts } from './planQuestionPairs'
import { exchangeDayCodes } from './englishQuizCodec'
import type { EnglishPlanAttempt, WeekDayProgress, WeeklyPlan } from '@rosie/core'
import { WEEKLY_PLAN_SESSION_META_KEY } from './weeklyPlanProgress'

/** Keep evidence on its original date. Only the edited day's completion flags are recalculated. */
export function reconcileDailyPlanProgress(before: WeeklyPlan, after: WeeklyPlan, raw: Record<string, unknown>) {
  const scope = (plan: WeeklyPlan) => plan.days.map(day => [day.date,
    day.newWordKeys.map(key => [key, plan.dailyWordEntryIds?.[key], plan.wordKinds?.[key] ?? 'consolidate'])
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  ])
  if (JSON.stringify(scope(before)) === JSON.stringify(scope(after))) return raw
  const result = { ...raw }
  delete result[WEEKLY_PLAN_SESSION_META_KEY]
  const newKeysById = new Map(Object.entries(after.dailyWordEntryIds ?? {}).map(([key, id]) => [id, key]))

  function rebind(answer: EnglishPlanAttempt): EnglishPlanAttempt {
    const id = answer.wordEntryId ?? before.dailyWordEntryIds?.[answer.key]
    const newKey = id && newKeysById.get(id)
    if (newKey) return { ...answer, key: newKey, wordEntryId: id }
    if (after.dailyWordEntryIds?.[answer.key]) {
      // A different entry now owns this key. Preserve the answer without crediting that entry.
      return { ...answer, key: `unassigned:${answer.id}::${answer.key}`, wordEntryId: id }
    }
    return id && !answer.wordEntryId ? { ...answer, wordEntryId: id } : answer
  }
  for (const [date, progress] of Object.entries(before.progress)) {
    if (!Array.isArray(progress?.wordAttempts)) continue
    result[date] = exchangeDayCodes({ ...progress, wordAttempts: progress.wordAttempts.map(rebind) })
  }
  const day = after.days[0]
  const current = day && result[day.date] as WeekDayProgress | undefined
  if (!day || !current) return result
  const answers = new Set(completedPlanAttempts(current.wordAttempts ?? []).map(attempt => attempt.key))
  // Legacy rounds only saved a completion flag. A completed group covers its
  // retained entries, including when the parent removes a lesson from that day.
  if (!before.practice && !after.practice) {
    const original = before.days.find(item => item.date === day.date)
    for (const key of original?.newWordKeys ?? []) {
      const kind = before.wordKinds?.[key] ?? 'consolidate'
      if (!(current.quizDone || (kind === 'preview' ? current.previewDone : current.consolidateDone))) continue
      const id = before.dailyWordEntryIds?.[key]
      const mapped = (id && newKeysById.get(id)) || key
      if (after.dailyWordEntryIds?.[mapped] === id && (after.wordKinds?.[mapped] ?? 'consolidate') === kind) {
        answers.add(mapped)
      }
    }
  }
  const required = day.newWordKeys.filter(key => after.wordKinds?.[key] !== 'preview')
  const preview = day.newWordKeys.filter(key => after.wordKinds?.[key] === 'preview')
  const consolidateDone = required.every(key => answers.has(key))
  const previewDone = preview.every(key => answers.has(key))
  const quizDone = day.newWordKeys.length > 0 && consolidateDone && (required.length > 0 || previewDone)
  result[day.date] = { ...current, consolidateDone, previewDone, quizDone,
    completedAt: quizDone ? current.completedAt : undefined,
    lastScore: quizDone ? current.lastScore : undefined,
    consolidateScore: consolidateDone ? current.consolidateScore : undefined,
    previewScore: previewDone ? current.previewScore : undefined,
  }
  return result
}
