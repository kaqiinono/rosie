import type { CalcProblemState } from '@rosie/core'
import { coverageUniverse, finiteCoverageUniverses } from './calc-coverage'
import { hasIndependentAttempt } from './calc-evidence'

/** Generation and reporting share the same ordered v1 formula registry. */
export const FINITE_BLOCK_IDS = new Set(finiteCoverageUniverses().map(({ blockId }) => blockId))

export function isFiniteBlock(blockId: string): boolean {
  return FINITE_BLOCK_IDS.has(blockId)
}

export function enumerateFinite(blockId: string): string[] {
  const universe = coverageUniverse(blockId)
  if (!universe) return []
  return Array.from({ length: universe.size }, (_, index) => universe.signatureAt(index))
}

export function unseenSignatures(
  blockId: string,
  statesForBlock: CalcProblemState[] | undefined,
): string[] {
  const U = enumerateFinite(blockId)
  if (!statesForBlock || statesForBlock.length === 0) {
    return [...U]
  }
  const practiced = new Set(
    statesForBlock.filter(hasIndependentAttempt).map((s) => s.signature),
  )
  return U.filter((sig) => !practiced.has(sig))
}

export function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

export function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}
