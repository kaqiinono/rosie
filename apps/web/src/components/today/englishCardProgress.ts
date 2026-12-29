import type { WeeklyPlan } from '@rosie/core'
import { configuredPlanProgress } from '@rosie/english/utils/configuredEnglishPlan'
import { englishPlanDayCompleted } from '@rosie/english/utils/englishPlanDate'
import { pickBestPendingSnapshot } from '@rosie/english/utils/weeklyPlanProgress'

/** Display only. Completion, rewards and routing still depend on the submitted day. */
export function englishCardProgress(plan: WeeklyPlan, date: string, owner?: string) {
  const saved = pickBestPendingSnapshot(owner, plan.id, plan.pendingSession, plan)
  const pending = saved && saved.selectedDate <= date ? saved : undefined
  const progress = configuredPlanProgress({
    ...plan,
    progress: Object.fromEntries(Object.entries(plan.progress).filter(([day]) => day <= date)),
    pendingSession: pending,
  }, date)
  const daily = plan.planKind === 'daily'
  const done = englishPlanDayCompleted(plan, date)
  const round = !done && pending?.selectedDate === date && pending.phase === 'quiz' &&
    pending.quizResults.length && pending.quizQs.length ? pending : null
  const completed = progress.requiredToday ? progress.requiredPractised : progress.previewPractised
  const assigned = progress.requiredToday || progress.previewToday
  const details = [
    round && `本轮已答 ${round.quizResults.length}/${round.quizQs.length} 题`,
    !daily && `累计已练 ${progress.practisedCount}/${progress.totalCount}`,
    progress.startedCount > 0 && `${progress.startedCount} 词进行中`,
    round && `当日已练 ${completed}/${assigned} 词`,
    done && plan.progress[date]?.lastScore !== undefined && `得分 ${plan.progress[date].lastScore}%`,
    progress.requiredTotal > 0 && (daily ? `独立默写 ${progress.requiredSpelled}/${progress.requiredToday}`
      : `两日默写达标 ${progress.requiredMastered}/${progress.requiredTotal}`),
    progress.previewTotal > 0 && `预习覆盖 ${progress.previewCovered}/${progress.previewTotal}`,
  ]
  return {
    // Today's report still counts distinct words when the card shows draft questions.
    requiredToday: progress.requiredToday,
    requiredPractised: progress.requiredPractised,
    previewToday: progress.previewToday,
    previewPractised: progress.previewPractised,
    doneCount: round ? round.quizResults.length : completed,
    total: round ? round.quizQs.length : assigned,
    unit: round ? '题' as const : '词' as const,
    subtitle: details.filter(Boolean).join(' · '),
  }
}
