import type { WeeklyPlan } from '@rosie/core'
import { planWordKey } from '@rosie/english/utils/english-helpers'
import { planAssignmentKey, planSessionKeys } from '@rosie/english/utils/weeklyPlanProgress'
import { readOfflineState, updateOfflineState, type OfflineEnglishRound, type OfflineState } from './store'

export function matchesOfflinePlan(round: OfflineEnglishRound, plan: WeeklyPlan | null, day: string) {
  if (!plan || round.planId !== plan.id || round.day !== day) return false
  if (round.assignmentKey) return round.assignmentKey === planAssignmentKey(plan)
  // Packs downloaded before assignment keys existed still carry each issued word.
  const keys = planSessionKeys(plan, day)
  return Boolean(round.configured) === Boolean(plan.practice) && round.questions.every(question => {
    const key = question.key ?? planWordKey(plan, question.word)
    const id = plan.dailyWordEntryIds?.[key]
    return keys.has(key) && (!id || id === question.word.id)
  })
}

export function offlineEnglishDraft(state: OfflineState | undefined, planId: string, day: string) {
  const round = state?.pack?.english
  const draft = state?.english
  if (!round || round.planId !== planId || round.day !== day || draft?.roundId !== round.id ||
    !draft.answers.length || draft.answers.length >= round.questions.length) return
  return { planId, day, roundId: round.id, count: draft.answers.length }
}

export async function clearOfflineEnglishDraft(owner: string, draft: NonNullable<ReturnType<typeof offlineEnglishDraft>>) {
  await updateOfflineState(owner, state => {
    const current = offlineEnglishDraft(state, draft.planId, draft.day)
    if (current?.roundId !== draft.roundId || current.count !== draft.count) throw new Error('离线进度已变化。')
    return { ...state, english: undefined }
  })
}

export async function discardReplacedEnglishPack(owner: string, plan: WeeklyPlan) {
  if (typeof indexedDB === 'undefined') return
  const round = (await readOfflineState(owner))?.pack?.english
  if (!round || round.planId !== plan.id || matchesOfflinePlan(round, plan, round.day)) return
  await updateOfflineState(owner, state => {
    if (state.pack?.english?.id !== round.id) return state
    // Completed submissions contain their own copy of the round in the queue.
    return { ...state, pack: { ...state.pack, english: undefined }, english: undefined }
  })
}
