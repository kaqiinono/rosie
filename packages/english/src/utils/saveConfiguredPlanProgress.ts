import { exchangeDayCodes } from './englishQuizCodec'
import { patchWeeklyPlanCloudProgress, type EnglishPlanAttempt } from '@rosie/core'
import { englishWeeklyPlansStore } from '../hooks/useWeeklyPlan'
import { configuredDayWords, mergeConfiguredPlanDay } from './configuredEnglishPlan'
import { parsePlanDataFromSupabase } from './weeklyPlanPayload'
import { decodeWeeklyPlanProgress, WEEKLY_PLAN_SESSION_META_KEY } from './weeklyPlanProgress'

export function validateConfiguredPlanAttempts(
  parsed: ReturnType<typeof parsePlanDataFromSupabase>, date: string, attempts: EnglishPlanAttempt[],
) {
  const { required, preview } = configuredDayWords(parsed, date)
  const keys = new Set([...required, ...preview])
  if (!parsed.practice || attempts.some(attempt => !keys.has(attempt.key) ||
    (parsed.dailyWordEntryIds?.[attempt.key] && parsed.dailyWordEntryIds[attempt.key] !== attempt.wordEntryId))) {
    throw new Error('英语计划已修改，请重新打开练习。')
  }
}

export async function saveConfiguredPlanProgress(
  userId: string, planId: string, date: string, attempts: EnglishPlanAttempt[], score: number,
  clearPending = false, clearThrough = new Date().toISOString(),
) {
  const saved = await patchWeeklyPlanCloudProgress(userId, planId, (current, rawPlan) => {
    const parsed = parsePlanDataFromSupabase(rawPlan)
    validateConfiguredPlanAttempts(parsed, date, attempts)

    const { progress, pendingSession } = decodeWeeklyPlanProgress(current)
    const day = mergeConfiguredPlanDay({ ...parsed, progress }, date, attempts, score)
    const next: Record<string, unknown> = { ...current, [date]: exchangeDayCodes(day) }
    if (clearPending && pendingSession?.selectedDate === date && Date.parse(pendingSession.savedAt) <= Date.parse(clearThrough)) {
      delete next[WEEKLY_PLAN_SESSION_META_KEY]
    }
    return next
  })
  if (!saved) throw new Error('找不到这份英语计划。')
  const decoded = decodeWeeklyPlanProgress(saved)
  englishWeeklyPlansStore.patchSessionData(userId, plans =>
    plans.map(plan => plan.id === planId ? { ...plan, ...decoded } : plan),
  )
  return decoded
}
