import type { ProblemSet } from '@rosie/core'

const banks: Record<string, () => Promise<{ PROBLEMS: ProblemSet }>> = {
  'g1-44': () => import('../../g1/lesson44-data'),
  'g1-45': () => import('../../g1/lesson45-data'),
  'g1-46': () => import('../../g1/lesson46-data'),
  'g2-1': () => import('../lesson1-data'),
  'g2-2': () => import('../lesson2-data'),
  'g2-3': () => import('../lesson3-data'),
  'g2-4': () => import('../lesson4-data'),
  'g2-5': () => import('../lesson5-data'),
  'g2-6': () => import('../lesson6-data'),
  'g2-7': () => import('../lesson7-data'),
  'g2-9': () => import('../lesson9-data'),
  'g2-10': () => import('../lesson10-data'),
  'g2-11': () => import('../lesson11-data'),
  'g2-12': () => import('../lesson12-data'),
  'g2-13': () => import('../lesson13-data'),
  'g2-14': () => import('../lesson14-data'),
  'g2-15': () => import('../lesson15-data'),
  'g3-2': () => import('../../g3/lesson2-data'),
}

export async function loadWorksheetBank(seq: number, grade = 2) {
  const { PROBLEMS } = await banks[`g${grade}-${seq}`]()
  return new Map(Object.values(PROBLEMS).flatMap((section: ProblemSet['lesson']) =>
    section.map(p => [p.id, p] as const)))
}
