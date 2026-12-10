import type { WorksheetLesson } from './model'

const lessons: Record<string, () => Promise<{ default: WorksheetLesson }>> = {
  'g1-44': () => import('./lesson1-44'),
  'g1-45': () => import('./lesson1-45'),
  'g1-46': () => import('./lesson1-46'),
  'g2-1': () => import('./lesson1'),
  'g2-2': () => import('./lesson2'),
  'g2-3': () => import('./lesson3'),
  'g2-4': () => import('./lesson4'),
  'g2-5': () => import('./lesson5'),
  'g2-6': () => import('./lesson6'),
  'g2-7': () => import('./lesson7'),
  'g2-9': () => import('./lesson9'),
  'g2-10': () => import('./lesson10'),
  'g2-11': () => import('./lesson11'),
  'g2-12': () => import('./lesson12'),
  'g2-13': () => import('./lesson13'),
  'g2-14': () => import('./lesson14'),
  'g2-15': () => import('./lesson15'),
  'g2-16': () => import('./lesson16'),
}

export const worksheetLessonTopics = Object.keys(lessons)
export const worksheetLessonSequences = worksheetLessonTopics
  .filter(topic => topic.startsWith('g2-'))
  .map(topic => Number(topic.slice(3)))

export function worksheetTopic(topic: string): { grade: number; seq: number } | null {
  const match = /^g([1-9]\d*)-([1-9]\d*)$/.exec(topic)
  if (!match || !Object.hasOwn(lessons, topic)) return null
  return { grade: Number(match[1]), seq: Number(match[2]) }
}

export function worksheetSeq(topic: string): number | null {
  return worksheetTopic(topic)?.seq ?? null
}

export async function loadWorksheetLesson(seq: number, grade = 2) {
  return (await lessons[`g${grade}-${seq}`]()).default
}
