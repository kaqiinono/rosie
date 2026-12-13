import type { CourseGrade, CourseWeek } from '../course/types'
import { g1Coach } from './g1'
import { g2Coach } from './g2'
import { upperGuide } from './upper'

const guides = { 1: g1Coach, 2: g2Coach }

export function teachingPoint(grade: CourseGrade, number: number, dayIndex: number, week: CourseWeek) {
  const [title, tip, prompt, kind] = week.days[dayIndex]
  const lesson = { grade, title, tip, prompt, kind }
  if (grade !== 1 && grade !== 2) {
    return { ...lesson, goal: week.title, ...upperGuide(grade, week.genre, kind) }
  }
  const [goal, strategy, prompts] = guides[grade][number - 1]
  return {
    ...lesson, goal, strategy, question: prompts[dayIndex],
  }
}

export type TeachingPoint = ReturnType<typeof teachingPoint>
