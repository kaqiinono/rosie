'use client'

import { useCallback } from 'react'
import type { User } from '@supabase/supabase-js'
import { createUserSessionStore, supabase } from '@rosie/core'
import type { ChineseBookSlug } from '../utils/chinese-books'
import {
  mapPlanRowToModel,
  mapRunModelToRow,
  mapRunRowToModel,
} from '../utils/chineseRoadmapPlanMappers'
import { refreshChinesePlanLists, setChinesePlanActive } from '../utils/chinesePlanActivation'
import type {
  ChinesePlanQuizType,
  ChinesePlanRunSource,
  ChineseRoadmapPlan,
  ChineseRoadmapPlanLessonRun,
  ChineseRoadmapPlanLessonRunRow,
  ChineseRoadmapPlanRow,
} from '../utils/chineseRoadmapPlanTypes'

export type CreateChineseRoadmapPlanInput = {
  title: string
  bookSlug: ChineseBookSlug
  startLessonKey: string
  lessonsPerBatch?: number
  quizTypes: ChinesePlanQuizType[]
  /** When true, create and enable even if another plan is already active. */
  activateNow?: boolean
}

export type AdvanceAfterSessionInput = {
  completedLessonKeysInBatch: string[]
  nextCurrentLessonKey: string
  bookFinished: boolean
}

type CreateChineseRoadmapPlanResult = {
  ok: true
  planId: string
  status: 'active' | 'paused'
}

const PLAN_SELECT =
  'id, user_id, title, book_slug, start_lesson_key, current_lesson_key, lessons_per_batch, quiz_types, status, completed_lesson_keys, created_at, updated_at, archived_at'

const RUN_SELECT =
  'id, plan_id, user_id, lesson_key, started_at, finished_at, completed, total, correct, accuracy, by_type, quiz_types'

const RUN_FETCH_PAGE_SIZE = 1000

function createUuid(): string {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16)
    const nibble = char === 'x' ? value : (value & 0x3) | 0x8
    return nibble.toString(16)
  })
}

function clampLessonsPerBatch(value: number | undefined): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : 1
  return Math.min(10, Math.max(1, n))
}

function mergeCompletedKeys(existing: string[], added: string[]): string[] {
  const out = [...existing]
  const seen = new Set(existing)
  for (const key of added) {
    if (seen.has(key)) continue
    seen.add(key)
    out.push(key)
  }
  return out
}

async function loadAllPlansFromCloud(userId: string): Promise<ChineseRoadmapPlan[]> {
  // Must throw on failure: swallowing it here makes an unreachable network /
  // missing column look like "this plan doesn't exist" to every consumer.
  const { data, error } = await supabase
    .from('chinese_roadmap_plans')
    .select(PLAN_SELECT)
    .eq('user_id', userId)
    .is('archived_at', null)
    .order('updated_at', { ascending: false })

  if (error) {
    console.error('[chinese_roadmap_plan] load plans failed', error)
    throw error
  }
  return ((data ?? []) as ChineseRoadmapPlanRow[]).map(mapPlanRowToModel)
}

async function loadPlanFromCloud(
  userId: string,
  planId: string,
): Promise<ChineseRoadmapPlan | null> {
  const { data, error } = await supabase
    .from('chinese_roadmap_plans')
    .select(PLAN_SELECT)
    .eq('user_id', userId)
    .eq('id', planId)
    .maybeSingle()

  if (error) {
    console.error('[chinese_roadmap_plan] load plan failed', error)
    throw error
  }
  if (!data) return null
  return mapPlanRowToModel(data as ChineseRoadmapPlanRow)
}

/** Update mutable fields only — never touches book_slug. */
async function updatePlanFieldsToCloud(
  userId: string,
  plan: ChineseRoadmapPlan,
): Promise<ChineseRoadmapPlan> {
  const { data, error } = await supabase
    .from('chinese_roadmap_plans')
    .update({
      title: plan.title,
      start_lesson_key: plan.startLessonKey,
      current_lesson_key: plan.currentLessonKey,
      lessons_per_batch: plan.lessonsPerBatch,
      quiz_types: plan.quizTypes,
      updated_at: plan.updatedAt,
    })
    .eq('id', plan.id)
    .eq('user_id', userId)
    .is('archived_at', null)
    .select(PLAN_SELECT)
    .single()

  if (error || !data) throw error ?? new Error('Failed to update chinese roadmap plan')
  return mapPlanRowToModel(data as ChineseRoadmapPlanRow)
}

async function loadRunsForPlanFromCloud(
  userId: string,
  planId: string,
): Promise<ChineseRoadmapPlanLessonRun[]> {
  const all: ChineseRoadmapPlanLessonRun[] = []
  let from = 0

  while (true) {
    const { data, error } = await supabase
      .from('chinese_roadmap_plan_lesson_runs')
      .select(RUN_SELECT)
      .eq('user_id', userId)
      .eq('plan_id', planId)
      .order('finished_at', { ascending: false })
      .range(from, from + RUN_FETCH_PAGE_SIZE - 1)

    if (error) {
      console.error('[chinese_roadmap_plan] loadRuns failed', error)
      throw error
    }
    if (!data || data.length === 0) break

    all.push(...(data as ChineseRoadmapPlanLessonRunRow[]).map(mapRunRowToModel))
    if (data.length < RUN_FETCH_PAGE_SIZE) break
    from += RUN_FETCH_PAGE_SIZE
  }

  return all
}

async function insertRunsToCloud(runs: ChineseRoadmapPlanLessonRun[]): Promise<ChineseRoadmapPlanLessonRun[]> {
  if (runs.length === 0) return []

  const { data, error } = await supabase
    .from('chinese_roadmap_plan_lesson_runs')
    .insert(runs.map(mapRunModelToRow))
    .select(RUN_SELECT)

  if (error || !data) throw error ?? new Error('Failed to insert chinese roadmap plan runs')
  return (data as ChineseRoadmapPlanLessonRunRow[]).map(mapRunRowToModel)
}

export const chineseRoadmapPlansStore = createUserSessionStore<ChineseRoadmapPlan[]>(
  'chinese_roadmap_plans',
  {
    fetch: loadAllPlansFromCloud,
    empty: [],
  },
)

/** Lazy keyed cache: empty until `loadRunsForPlan` / `appendLessonRuns` patches entries. */
export const chineseRoadmapPlanRunsStore = createUserSessionStore<
  Record<string, ChineseRoadmapPlanLessonRun[]>
>('chinese_roadmap_plan_runs', {
  fetch: async () => ({}),
  empty: {},
})

export function useChineseRoadmapPlan(user: User | null) {
  const { data: plans, isLoading, error } = chineseRoadmapPlansStore.useSessionData(user)
  const { data: runsByPlanId } = chineseRoadmapPlanRunsStore.useSessionData(user)

  const activePlan = plans.find((item) => item.status === 'active') ?? null
  /** Most recently updated completed plan (plans are ordered by updated_at desc). */
  const completedPlan = plans.find((item) => item.status === 'completed') ?? null

  const createPlan = useCallback(
    async (input: CreateChineseRoadmapPlanInput): Promise<CreateChineseRoadmapPlanResult> => {
      if (!user) throw new Error('Cannot create chinese roadmap plan without a user')

      const { data, error } = await supabase.rpc('create_chinese_roadmap_plan', {
        p_id: createUuid(),
        p_title: input.title,
        p_book_slug: input.bookSlug,
        p_start_lesson_key: input.startLessonKey,
        p_lessons_per_batch: clampLessonsPerBatch(input.lessonsPerBatch),
        p_quiz_types: input.quizTypes,
        p_activate_now: input.activateNow === true,
      }).single()
      if (error || !data) throw error ?? new Error('Failed to create chinese roadmap plan')

      const savedPlan = mapPlanRowToModel(data as ChineseRoadmapPlanRow)
      await refreshChinesePlanLists(user.id)
      return { ok: true, planId: savedPlan.id, status: savedPlan.status === 'active' ? 'active' : 'paused' }
    },
    [user],
  )

  const savePlan = useCallback(
    async (plan: ChineseRoadmapPlan): Promise<void> => {
      if (!user) return

      const existing =
        plans.find((item) => item.id === plan.id) ?? (await loadPlanFromCloud(user.id, plan.id))
      if (!existing) return

      // book_slug is immutable after create — preserve existing and omit from UPDATE.
      const savedPlan = await updatePlanFieldsToCloud(user.id, {
        ...plan,
        userId: user.id,
        bookSlug: existing.bookSlug,
        createdAt: existing.createdAt,
        updatedAt: new Date().toISOString(),
      })

      chineseRoadmapPlansStore.patchSessionData(user.id, (prev) =>
        prev.map((item) => (item.id === savedPlan.id ? savedPlan : item)),
      )
    },
    [plans, user],
  )

  const pausePlan = useCallback(async (planId: string) => {
    if (user) await setChinesePlanActive(user.id, 'roadmap', planId, false)
  }, [user])

  const activatePlan = useCallback(async (planId: string) => {
    if (user) await setChinesePlanActive(user.id, 'roadmap', planId, true)
  }, [user])

  const archivePlan = useCallback(
    async (planId: string): Promise<void> => {
      if (!user) return

      const archivedAt = new Date().toISOString()
      const { error } = await supabase.from('chinese_roadmap_plans')
        .update({ status: 'archived', archived_at: archivedAt, updated_at: archivedAt })
        .eq('id', planId)
        .eq('user_id', user.id)
        .is('archived_at', null)
      if (error) throw error

      chineseRoadmapPlansStore.patchSessionData(user.id, (prev) =>
        prev.filter((item) => item.id !== planId),
      )
      chineseRoadmapPlanRunsStore.patchSessionData(user.id, (prev) => {
        if (!(planId in prev)) return prev
        const next = { ...prev }
        delete next[planId]
        return next
      })
    },
    [user],
  )

  const loadRunsForPlan = useCallback(
    async (planId: string): Promise<ChineseRoadmapPlanLessonRun[]> => {
      if (!user) return []
      const runs = await loadRunsForPlanFromCloud(user.id, planId)
      chineseRoadmapPlanRunsStore.patchSessionData(user.id, (prev) => ({
        ...prev,
        [planId]: runs,
      }))
      return runs
    },
    [user],
  )

  const appendLessonRuns = useCallback(
    async (
      planId: string,
      runs: Array<
        Omit<ChineseRoadmapPlanLessonRun, 'id' | 'planId' | 'userId' | 'durationSeconds' | 'source' | 'finishedPhases' | 'lessonTitle'> & {
          id?: string
          durationSeconds?: number | null
          source?: ChinesePlanRunSource
          finishedPhases?: string[]
          lessonTitle?: string
        }
      >,
    ): Promise<ChineseRoadmapPlanLessonRun[]> => {
      if (!user || runs.length === 0) return []

      const payload: ChineseRoadmapPlanLessonRun[] = runs.map((run) => ({
        id: run.id ?? createUuid(),
        planId,
        userId: user.id,
        lessonKey: run.lessonKey,
        startedAt: run.startedAt,
        finishedAt: run.finishedAt,
        completed: run.completed,
        total: run.total,
        correct: run.correct,
        accuracy: run.accuracy,
        byType: run.byType,
        quizTypes: run.quizTypes,
        durationSeconds: run.durationSeconds ?? null,
        source: run.source ?? 'plan',
        finishedPhases: run.finishedPhases ?? [],
        lessonTitle: run.lessonTitle ?? '',
      }))

      const inserted = await insertRunsToCloud(payload)
      chineseRoadmapPlanRunsStore.patchSessionData(user.id, (prev) => {
        const existing = prev[planId] ?? []
        return {
          ...prev,
          [planId]: [...inserted, ...existing],
        }
      })
      return inserted
    },
    [user],
  )

  const advanceAfterSession = useCallback(
    async (planId: string, input: AdvanceAfterSessionInput): Promise<void> => {
      if (!user) return

      const plan = await loadPlanFromCloud(user.id, planId)
      if (!plan || plan.status === 'archived' || plan.status === 'completed') return

      const { data, error } = await supabase.from('chinese_roadmap_plans')
        .update({
          completed_lesson_keys: mergeCompletedKeys(plan.completedLessonKeys, input.completedLessonKeysInBatch),
          current_lesson_key: input.nextCurrentLessonKey,
          updated_at: new Date().toISOString(),
          ...(input.bookFinished ? { status: 'completed' } : {}),
        })
        .eq('id', planId)
        .eq('user_id', user.id)
        .is('archived_at', null)
        .in('status', ['active', 'paused'])
        .select(PLAN_SELECT)
        .maybeSingle()
      if (error) throw error
      if (!data) return

      const savedPlan = mapPlanRowToModel(data as ChineseRoadmapPlanRow)
      chineseRoadmapPlansStore.patchSessionData(user.id, (prev) =>
        prev.map((item) => (item.id === savedPlan.id ? savedPlan : item)),
      )
    },
    [user],
  )

  return {
    plans,
    activePlan,
    completedPlan,
    isLoading,
    error,
    createPlan,
    savePlan,
    pausePlan,
    activatePlan,
    archivePlan,
    appendLessonRuns,
    advanceAfterSession,
    loadRunsForPlan,
    runsByPlanId,
  }
}
