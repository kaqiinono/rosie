'use client'

import { settleOfflineCalc } from '@rosie/calc'
import { isActiveAccount, refreshSessionStore, supabase, type EnglishPlanAttempt, type VocabularyEvidence } from '@rosie/core'
import { isAcceptedSpelling, wordKey } from '@rosie/english/utils/english-helpers'
import { PLAN_QUESTION_PROFILES } from '@rosie/english/utils/englishQuestionTypes'
import { configuredQuestionStage } from '@rosie/english/utils/configuredEnglishPlan'
import { englishPlanToday } from '@rosie/english/utils/englishPlanDate'
import { saveConfiguredPlanProgress, validateConfiguredPlanAttempts } from '@rosie/english/utils/saveConfiguredPlanProgress'
import { parsePlanDataFromSupabase } from '@rosie/english/utils/weeklyPlanPayload'
import { lessonIdFromProblemId } from '@rosie/math-kit/constants'
import { planAssignmentId } from '@rosie/math-kit/utils/math-helpers'
import { dayOf } from '@/lib/time-tree/types'
import { requestPlanSync } from '@/lib/time-tree/planSync'
import { getOfflineOwner, readOfflineState, updateOfflineState, type OfflineOperation } from './store'
import { OfflineConflict, operationGroup, relatedStores } from './syncPolicy'

function canSync(owner: string) {
  return getOfflineOwner() === owner && isActiveAccount(owner)
}

async function settle(owner: string, accessToken: string, item: OfflineOperation) {
  switch (item.kind) {
    case 'calc':
      await settleOfflineCalc(owner, { ...item.draft, day: dayOf(item.finishedAt), finishedAt: item.finishedAt })
      break
    case 'math': {
      const assignment = item.assignment
      const { error } = await supabase.rpc('settle_offline_math_practice', {
        p_operation: item.id, p_problem: item.questionId,
        p_lesson: lessonIdFromProblemId(item.questionId), p_section: item.section,
        p_answer: item.answer, p_correct: item.correct, p_plan: item.planId,
        p_day: item.day, p_assignment: assignment ? planAssignmentId(assignment, item.day) : null,
        p_answered_at: item.answeredAt ?? null,
      })
      if (error) {
        if (error.code === 'PT409') throw new OfflineConflict('一道数学题的计划已变化，请联网核对。')
        throw error
      }
      break
    }
    case 'english': {
      const attempts: VocabularyEvidence[] = []
      const planAttempts: EnglishPlanAttempt[] = []
      let correctCount = 0
      for (const [index, question] of item.round.questions.entries()) {
        const value = item.answers[index]
        const answeredAt = item.answeredAtByQuestion?.[question.id]
        const correct = question.type === 'C' ? isAcceptedSpelling(value, question.word) : value === question.answer
        if (correct) correctCount++
        const independent = question.type !== 'C' || (!question.revealedHalf && (question.spellingLevel ?? 6) === 6)
        if (item.round.configured) {
          const task = configuredQuestionStage(question)
          // Old configured plans still require a sortable time. Keep that fallback out of evidence.
          const at = answeredAt ?? item.finishedAt ?? `${item.day}T04:00:00.000Z`
          planAttempts.push({ id: question.id, key: question.key ?? wordKey(question.word), wordEntryId: question.word.id, task, correct,
            ...(question.pair && { pair: question.pair }),
            spellingLevel: question.spellingLevel, independent, day: englishPlanToday(new Date(at)), at })
          if (task === 'cloze') continue
        }
        const { skill } = PLAN_QUESTION_PROFILES[question.type]
        if (!skill) continue
        const targetId = skill === 'spelling' ? question.word.spellingGroupId : question.word.practiceSenseId
        if (question.word.id && targetId) attempts.push({
          id: question.id, wordEntryId: question.word.id, targetId, skill, correct, independent,
          // The old operation hash includes the exact attempts JSON.
          ...(answeredAt ? { answeredAt } : {}),
        })
      }
      const score = Math.round(correctCount / item.round.questions.length * 100)
      if (item.round.configured) {
        const { data, error } = await supabase.from('weekly_plans').select('plan_data')
          .eq('id', item.round.planId).eq('user_id', owner).maybeSingle()
        if (error) throw error
        if (!data) throw new OfflineConflict('找不到这份英语计划，请联网核对。')
        const parsed = parsePlanDataFromSupabase(data.plan_data)
        try {
          validateConfiguredPlanAttempts(parsed, item.day, planAttempts)
        } catch {
          throw new OfflineConflict('英语计划已变化，请联网核对。')
        }
      }
      // Reuse stable IDs from the downloaded round so a partial sync can be retried.
      const attemptsPerRequest = 500
      for (let offset = 0; offset < Math.max(1, attempts.length); offset += attemptsPerRequest) {
        if (!canSync(owner)) throw new Error('登录原账号后可同步本机记录。')
        const batch = attempts.slice(offset, offset + attemptsPerRequest)
        const { error } = await supabase.rpc('settle_offline_english_weekly', {
          p_operation: offset === 0 ? item.id : batch[0].id,
          p_plan: item.round.planId, p_day: item.day,
          p_score: score, p_attempts: batch,
        })
        if (error) {
          if (error.code === 'PT409') throw new OfflineConflict('英语周计划已变化，请联网核对。')
          throw error
        }
      }
      if (item.round.configured) {
        if (!canSync(owner)) throw new Error('登录原账号后可同步本机记录。')
        await saveConfiguredPlanProgress(owner, item.round.planId, item.day, planAttempts, score)
      }
      break
    }
    case 'tree': {
      const response = await fetch('/api/time-tree', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + accessToken, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          kind: 'completeOffline', id: item.stepId, revision: item.revision, day: item.day,
          start: item.start, end: item.end, offlineProof: item.proof, protocol: 2, operationId: item.id,
        }),
        signal: AbortSignal.timeout(15_000),
      })
      if (!response.ok) {
        const body = await response.json().catch(() => null)
        if (response.status === 409) throw new OfflineConflict('生命树任务已变化，请联网核对。')
        throw new Error(typeof body?.error === 'string' ? body.error : '生命树暂时无法结算。')
      }
      break
    }
  }
}

const running = new Map<string, Promise<string | undefined>>()

export function syncOfflineQueue(owner: string, retryConflicts = false): Promise<string | undefined> {
  const existing = running.get(owner)
  if (existing) return retryConflicts ? existing.then(() => syncOfflineQueue(owner, true)) : existing
  const flush = async () => {
    if (!canSync(owner) || !navigator.onLine) return
    const state = await readOfflineState(owner)
    if (!state?.queue.length || !canSync(owner)) return
    const { data } = await supabase.auth.getSession()
    if (data.session?.user.id !== owner) return '登录原账号后可同步本机记录。'
    let error: string | undefined
    const blocked = new Set<string>()
    const refresh = new Set<string>()
    let saved = false
    for (const item of state.queue) {
      if (!canSync(owner)) return
      const group = operationGroup(item)
      if (blocked.has(group)) continue
      const conflict = state.conflicts?.[item.id]
      if (conflict && !retryConflicts) {
        blocked.add(group)
        error ??= conflict
        continue
      }
      try {
        await settle(owner, data.session.access_token, item)
        // Leave a receipt for idempotent replay if a switch interrupted settlement.
        if (!canSync(owner)) return
        saved = true
        for (const store of relatedStores[item.kind]) refresh.add(store)
        await updateOfflineState(owner, (current) => ({
          ...current,
          conflicts: Object.fromEntries(Object.entries(current.conflicts ?? {}).filter(([id]) => id !== item.id)),
          queue: current.queue.filter((operation) => operation.id !== item.id),
          tasks: item.kind === 'tree'
            ? Object.fromEntries(Object.entries(current.tasks).filter(([id]) => id !== item.stepId))
            : current.tasks,
          pack: item.kind === 'tree' && current.pack?.tree ? { ...current.pack,
            tree: { ...current.pack.tree, tasks: current.pack.tree.tasks.map((task) =>
              task.id === item.stepId ? { ...task, completed: true } : task) } } : current.pack,
        }))
      } catch (reason) {
        if (!canSync(owner)) return
        blocked.add(group)
        if (reason instanceof OfflineConflict) {
          const message = reason.message + '记录已保留，可手动同步重试。'
          await updateOfflineState(owner, current => ({
            ...current, conflicts: { ...current.conflicts, [item.id]: message },
          }))
          error = message
          continue
        }
        if (reason instanceof Error && item.kind !== 'calc') error = reason.message
        else error ??= '有记录暂未同步，已保留在本机。'
      }
    }
    if (!canSync(owner)) return
    if (saved) requestPlanSync(owner)
    await Promise.allSettled(Array.from(refresh, key => refreshSessionStore(key, owner)))
    return error
  }
  const operation = Promise.resolve(navigator.locks
    ? navigator.locks.request('rosie-offline-sync:' + owner, flush)
    : flush()).finally(() => running.delete(owner))
  running.set(owner, operation)
  return operation
}
