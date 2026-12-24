import catalog from './catalog.json'
import { ids, type PetId, type Stage } from './growth'

export type Spirit = Omit<(typeof catalog)[number], 'id' | 'q'> & {
  id: PetId
  q: [string, string[], number, string]
}
export const spirits = catalog as Spirit[]
export const levels = [1, 2, 3, 4, 5, 6, 7, 8] as const
export function asPet(s: unknown): PetId {
  return ids.find((id) => id === s) ?? 'baize'
}
export function asStage(value: unknown): Stage {
  return levels.find((n) => value === n || value === String(n)) ?? 1
}
export const spiritById = (id: PetId) => spirits.find((x) => x.id === id) ?? spirits[0]
