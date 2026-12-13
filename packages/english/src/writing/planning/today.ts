import { assessments } from '../course/assessments'
import { dayAt, daysPerWeek, yearProgress } from '../course/catalog'
import { matchesTask, type Grade, type WorkSummary } from '../types'
import { writingProgress, type WritingPlan } from './week'

export function todayCourse(grade: Grade, works: WorkSummary[], date: string, plan: WritingPlan | null) {
  const course = yearProgress(grade, works)
  const { next, completed, total, lessonDates } = course
  const planned = plan && plan.grade !== grade ? yearProgress(plan.grade, works) : course
  const calendar = plan && writingProgress(plan, planned.lessonDates)
  const day = calendar?.days.find(item => item.date === date)
  const schedule = plan && calendar && day
    ? { ...calendar, grade: plan.grade, day, exhausted: !planned.next }
    : null

  const checkpoint = assessments(grade).filter(item => item.week * daysPerWeek <= completed).at(-1)
  const attempts = checkpoint ? works.filter(work => matchesTask(work, checkpoint.task)) : []
  const trial = attempts.find(work => !work.finished)
  return {
    grade, next, completed, total, schedule,
    current: next && dayAt(next.project, next.completed),
    todayCount: lessonDates.filter(saved => saved === date).length,
    checkpoint: trial || !attempts.length ? checkpoint : undefined,
    trial,
  }
}

export type TodayCourse = ReturnType<typeof todayCourse>
