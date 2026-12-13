import type { WorkSummary, WritingTask } from '../types'
import type { CourseGrade, CourseProject, CourseWeek, Warmup } from './types'
import { year1 } from './year1'
import { year2 } from './year2'
import { warm1 } from './warm1'
import { warm2 } from './warm2'

export const daysPerWeek = 5
export const weeksPerTerm = 9
export const grades = [1, 2] as const

// A week belongs to exactly one manuscript. Adjacent weeks with the same project
// title share that manuscript. Stored tasks also freeze all day instructions.
function buildYear(grade: CourseGrade, weeks: CourseWeek[], warmups: Warmup[]) {
  const projects: CourseProject[] = []
  weeks.forEach((week, index) => {
    if (!index || weeks[index - 1].project !== week.project) {
      projects.push({ grade, firstWeek: index + 1, weeks: [] })
    }
    projects[projects.length - 1].weeks.push({ ...week, warmup: warmups[index] })
  })
  return projects
}

export const years = { 1: buildYear(1, year1, warm1), 2: buildYear(2, year2, warm2) }

export function projectKey(project: CourseProject) {
  return `ws-v1-g${project.grade}-w${project.firstWeek}`
}

// The existing primary key includes user_id. Reserve one stable slot per project so
// two devices starting the same work offline from one another cannot fork progress.
export function projectSlot(project: CourseProject) {
  return '9c92874e-d2fb-42ca-98c1-010000000' + project.grade + String(project.firstWeek).padStart(2, '0')
}

export function courseTask(project: CourseProject): WritingTask {
  const first = project.weeks[0]
  return {
    id: projectKey(project),
    course: project,
    mode: 'daily',
    grade: project.grade,
    genre: first.genre,
    title: first.project,
    prompt: '',
    goal: first.title,
    model: '', notice: '', plan: [], words: [], revise: [],
  }
}

export function dayAt(project: CourseProject, position: number) {
  const offset = Math.floor(position / daysPerWeek)
  const dayIndex = position % daysPerWeek
  const week = project.weeks[offset]
  return {
    week, offset, number: project.firstWeek + offset, dayIndex,
    day: week.days[dayIndex],
  }
}

export function projectProgress(project: CourseProject, works: WorkSummary[]) {
  const work = works.find(item => item.task_key === projectKey(project))
  const total = project.weeks.length * daysPerWeek
  const dates = work?.lesson_dates ?? []
  const completed = work?.finished ? total : Math.min(dates.length, total - 1)
  return { project, work, completed, total, dates }
}

export function yearProgress(grade: CourseGrade, works: WorkSummary[]) {
  const projects = years[grade].map(project => projectProgress(project, works))
  const total = projects.reduce((sum, item) => sum + item.total, 0)
  const completed = projects.reduce((sum, item) => sum + item.completed, 0)
  const dates = new Set(projects.flatMap(item => item.dates))
  const finished = projects.filter(item => item.work?.finished).length
  // The shelf is ordered most recently saved first. Resume the last chosen project,
  // then advance in book order and come back to any projects skipped in the map.
  const latest = works.find(work => projects.some(item => item.work?.id === work.id))
  const start = latest ? projects.findIndex(item => item.work?.id === latest.id) : 0
  const next = [...projects.slice(start), ...projects.slice(0, start)].find(item => !item.work?.finished)
  return { projects, total, completed, dates, finished, next }
}

export function currentGrade(works: WorkSummary[]): CourseGrade {
  const last = works.find(work => work.task_key.startsWith('ws-v1-g'))
  if (last?.task_key.startsWith('ws-v1-g2')) return 2
  return yearProgress(1, works).next ? 1 : 2
}
