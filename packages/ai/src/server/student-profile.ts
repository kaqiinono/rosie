import { businessDate } from '@rosie/core/calendar'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AiSubject } from '../types'
import { englishPlanForToday, summarizeMathMultiDayPlan, summarizePlan } from './student-plans'

export interface StudentSubjectProfile {
  activePlan: StudentActivePlan | null
  plan: {
    weekStart: string
    focus: string
    todayAssigned: number
    todayCompleted: boolean
  } | null
  mastery: {
    tracked: number
    due: number
    hard: number
    hardKeys: string[]
  }
  unresolved: {
    count: number
    keys: string[]
  }
}

export type StudentActivePlan =
  | {
      kind: 'english_adaptive'
      title: string
      mode: string
      newWordsPerDay: number
      total: number
      pending: number
      learning: number
      mastered: number
      dueToday: number
    }
  | {
      kind: 'chinese_roadmap'
      title: string
      currentLessonKey: string
      lessonsPerBatch: number
      completedLessons: number
      latestAccuracy: number | null
    }
  | {
      kind: 'math_multi_day'
      title: string
      startDate: string
      endDate: string
      lessonIds: string[]
      todayAssigned: number
      todayCompleted: boolean
      overdue: number
    }

export interface StudentProfile {
  generatedAt: string
  today: string
  subjects: Record<AiSubject, StudentSubjectProfile>
  calc: {
    unresolvedCount: number
    recentSignatures: string[]
  }
}

async function loadChineseRoadmapPlan(
  supabase: SupabaseClient,
  userId: string,
): Promise<StudentActivePlan | null> {
  const plan = await supabase
    .from('chinese_roadmap_plans')
    .select('id,title,current_lesson_key,lessons_per_batch,completed_lesson_keys')
    .eq('user_id', userId)
    .eq('status', 'active')
    .is('archived_at', null)
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (plan.error) throw plan.error
  if (!plan.data) return null

  const latestRun = await supabase
    .from('chinese_roadmap_plan_lesson_runs')
    .select('accuracy')
    .eq('user_id', userId)
    .eq('plan_id', plan.data.id)
    .order('finished_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (latestRun.error) throw latestRun.error

  return {
    kind: 'chinese_roadmap',
    title: String(plan.data.title),
    currentLessonKey: String(plan.data.current_lesson_key),
    lessonsPerBatch: Number(plan.data.lessons_per_batch),
    completedLessons: plan.data.completed_lesson_keys?.length ?? 0,
    latestAccuracy: latestRun.data?.accuracy == null ? null : Number(latestRun.data.accuracy),
  }
}

export function todayInShanghai(now = new Date()): string {
  return businessDate(now)
}

export async function loadStudentProfile(
  supabase: SupabaseClient,
  userId: string,
  today = todayInShanghai(),
): Promise<StudentProfile> {
  const [counts, chineseRoadmapPlan, englishPlans, mathPlans, chinesePlan] = await Promise.all([
    supabase.rpc('student_profile_counts', { p_owner: userId, p_day: today }),
    loadChineseRoadmapPlan(supabase, userId),
    supabase
      .from('weekly_plans')
      .select('week_start,plan_kind,unit,lesson,plan_data,progress_data')
      .eq('user_id', userId)
      .lte('week_start', today)
      .order('week_start', { ascending: false }),
    supabase
      .from('math_weekly_plans')
      .select('week_start,lesson_id,plan_data,progress_data,random_mode,random_status')
      .eq('user_id', userId)
      .lte('week_start', today)
      .order('week_start', { ascending: false }),
    supabase
      .from('chinese_weekly_plans')
      .select('week_start,lesson_key,days,progress')
      .eq('user_id', userId)
      .lte('week_start', today)
      .order('week_start', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ])
  for (const result of [counts, englishPlans, mathPlans, chinesePlan]) {
    if (result.error) throw result.error
  }
  if (!counts.data) throw new Error('student_profile_unavailable')
  const summary = counts.data as Record<AiSubject, Pick<StudentSubjectProfile, 'mastery' | 'unresolved'>> & {
    adaptive: StudentActivePlan | null
    calc: StudentProfile['calc']
  }
  const english = englishPlanForToday(englishPlans.data ?? [], today)
  return {
    generatedAt: new Date().toISOString(),
    today,
    subjects: {
      english: {
        ...summary.english,
        activePlan: english.preferAssignment ? null : summary.adaptive,
        plan: english.plan,
      },
      math: {
        ...summary.math,
        activePlan: summarizeMathMultiDayPlan(mathPlans.data ?? [], today),
        plan: null,
      },
      chinese: {
        ...summary.chinese,
        activePlan: chineseRoadmapPlan,
        plan: summarizePlan(chinesePlan.data, 'chinese', today),
      },
    },
    calc: summary.calc,
  }
}

export function buildStudentProfilePrompt(profile: StudentProfile, subject?: AiSubject): string {
  const subjects = subject ? [subject] : (['english', 'math', 'chinese'] as AiSubject[])
  const lines = subjects.map((key) => {
    const value = profile.subjects[key]
    const activePlan = value.activePlan
    const plan =
      activePlan?.kind === 'english_adaptive'
        ? `自适应计划“${activePlan.title}”（${activePlan.mode}），共${activePlan.total}词，学习中${activePlan.learning}，待激活${activePlan.pending}，已掌握${activePlan.mastered}，今日到期${activePlan.dueToday}`
        : activePlan?.kind === 'chinese_roadmap'
          ? `路线图计划“${activePlan.title}”，当前${activePlan.currentLessonKey}，每批${activePlan.lessonsPerBatch}课，已完成${activePlan.completedLessons}课${activePlan.latestAccuracy == null ? '' : `，最近正确率${Math.round(activePlan.latestAccuracy * 100)}%`}`
          : activePlan?.kind === 'math_multi_day'
            ? `多日计划“${activePlan.title}”（${activePlan.startDate}至${activePlan.endDate}），覆盖课次${activePlan.lessonIds.join('、') || '未标注'}，今日${activePlan.todayAssigned}题、${activePlan.todayCompleted ? '已完成' : '未完成'}，逾期未完成${activePlan.overdue}题`
            : value.plan
              ? `今日任务${value.plan.todayAssigned}项，${value.plan.todayCompleted ? '已完成' : '未完成'}，重点${value.plan.focus || '未标注'}`
              : '暂无学习计划'
    return `${key}: ${plan}；掌握记录${value.mastery.tracked}，到期复习${value.mastery.due}，困难项${value.mastery.hard}；未解决错题${value.unresolved.count}`
  })
  if (!subject || subject === 'math') {
    lines.push(`calc: 未解决口算错题${profile.calc.unresolvedCount}`)
  }
  return lines.join('\n')
}
