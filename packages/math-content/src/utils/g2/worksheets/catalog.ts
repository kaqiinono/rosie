import type { WorksheetLesson } from './model'

const lessons: Record<number, () => Promise<{ default: WorksheetLesson }>> = {
  1: () => import('./lesson1'),
  2: () => import('./lesson2'),
  3: () => import('./lesson3'),
  4: () => import('./lesson4'),
  5: () => import('./lesson5'),
  6: () => import('./lesson6'),
  7: () => import('./lesson7'),
  9: () => import('./lesson9'),
  10: () => import('./lesson10'),
  12: () => import('./lesson12'),
  13: () => import('./lesson13'),
  14: () => import('./lesson14'),
  15: () => import('./lesson15'),
}

export const worksheetLessonSequences = Object.keys(lessons).map(Number)

export function worksheetSeq(topic: string): number | null {
  const match = /^g2-([1-9]\d*)$/.exec(topic)
  if (!match) return null
  const seq = Number(match[1])
  return Object.hasOwn(lessons, seq) ? seq : null
}

export async function loadWorksheetLesson(seq: number) {
  return (await lessons[seq]()).default
}

