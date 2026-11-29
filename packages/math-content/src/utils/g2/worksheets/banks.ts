import type { ProblemSet } from '@rosie/core'

const banks: Record<number, () => Promise<{ PROBLEMS: ProblemSet }>> = {
  1: () => import('../lesson1-data'),
  2: () => import('../lesson2-data'),
  3: () => import('../lesson3-data'),
  4: () => import('../lesson4-data'),
  5: () => import('../lesson5-data'),
  6: () => import('../lesson6-data'),
  7: () => import('../lesson7-data'),
  9: () => import('../lesson9-data'),
  10: () => import('../lesson10-data'),
  12: () => import('../lesson12-data'),
  13: () => import('../lesson13-data'),
  14: () => import('../lesson14-data'),
  15: () => import('../lesson15-data'),
}

export async function loadWorksheetBank(seq: number) {
  const { PROBLEMS } = await banks[seq]()
  return new Map(Object.values(PROBLEMS).flatMap((section: ProblemSet['lesson']) =>
    section.map(p => [p.id, p] as const)))
}
