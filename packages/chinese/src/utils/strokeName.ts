import type { CharacterJson } from 'hanzi-writer'
import table from './stroke-names.json'

const entries: Readonly<Record<string, string>> = table.entries
const names: Readonly<Record<string, string>> = table.names
const swaps: Readonly<Record<string, (string | number)[]>> = table.swaps
const cache = new WeakMap<CharacterJson, { entry: string; labels: readonly string[] }>()

function fingerprint(data: CharacterJson) {
  const path = JSON.stringify(data.medians)
  let hash = 0
  for (let i = 0; i < path.length; i++) hash = (Math.imul(hash, 31) + path.charCodeAt(i)) >>> 0
  return hash.toString(16).padStart(8, '0')
}

/** Fix reviewed adjacent stroke reversals in the original font only.
 * Keep grading, animation and the comparison grids on the same ordering. */
export function orderedCharacter(char: string, data: CharacterJson): CharacterJson {
  const swap = swaps[char]
  if (!swap || fingerprint(data) !== swap[0]) return data
  const at = Number(swap[1])
  const swapIndex = (i: number) => i === at - 1 ? at : i === at ? at - 1 : i
  return {
    strokes: data.strokes.map((_, i) => data.strokes[swapIndex(i)]),
    medians: data.medians.map((_, i) => data.medians[swapIndex(i)]),
    radStrokes: data.radStrokes?.map(swapIndex),
  }
}

/** The generated table already includes the reviewed order corrections. */
export function textbookStrokeNames(char: string): string[] {
  return Array.from(entries[char]?.slice(8) ?? '', key => names[key] ?? '')
}

/** Match the exact median sequence used by the animation, including stroke order.
 * A new font or an unreviewed stroke gets no name until the data is refreshed. */
export function strokeNames(char: string, data: CharacterJson): readonly string[] {
  const entry = entries[char]
  if (!entry || entry.length !== data.strokes.length + 8) return []
  const cached = cache.get(data)
  if (cached?.entry === entry) return cached.labels
  if (fingerprint(data) !== entry.slice(0, 8)) return []
  const labels = textbookStrokeNames(char)
  cache.set(data, { entry, labels })
  return labels
}
