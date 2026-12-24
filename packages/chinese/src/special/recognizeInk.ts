import type { SpecialCell } from './types'

type Ink = SpecialCell['strokes']
type Glyph = { char: string; shape: Uint8Array }
type Dictionary = Map<number, Glyph[]>

const SAMPLES = 6
const STRIDE = SAMPLES * 2
let dictionary: Promise<Dictionary> | undefined

function loadDictionary() {
  if (!dictionary) {
    dictionary = (async () => {
      const response = await fetch('/chinese-handwriting/medians-v1.json', { signal: AbortSignal.timeout(5000) })
      if (!response.ok) throw new Error('字形数据暂不可用')
      const data = await response.json() as { entries: Record<string, string> }
      const groups = new Map<number, Glyph[]>()
      for (const [char, encoded] of Object.entries(data.entries)) {
        const shape = Uint8Array.from(atob(encoded), value => value.charCodeAt(0))
        const count = shape.length / STRIDE
        let group = groups.get(count)
        if (!group) groups.set(count, group = [])
        group.push({ char, shape })
      }
      return groups
    })().catch(error => {
      dictionary = undefined
      throw error
    })
  }
  return dictionary
}

export function preloadInkDictionary() {
  // An unavailable dictionary is retried at submit, with parent review as fallback.
  void loadDictionary().catch(() => undefined)
}

/** 核对已识别字的笔画数。缺少字形时由学生手动确认。 */
export async function matchesInkStrokeCount(char: string, count: number): Promise<boolean> {
  try {
    return (await loadDictionary()).get(count)?.some(glyph => glyph.char === char) ?? false
  } catch {
    return false
  }
}

/** Interpolate equally spaced points, then scale the whole character without changing its proportions. */
function normalize(ink: Ink) {
  const points: { x: number; y: number }[] = []
  for (const stroke of ink) {
    if (!stroke.length) return null
    const lengths = [0]
    for (let i = 1; i < stroke.length; i++) {
      const a = stroke[i - 1], b = stroke[i]
      lengths.push(lengths[i - 1] + Math.hypot(b.x - a.x, b.y - a.y))
    }
    let index = 0
    for (let i = 0; i < SAMPLES; i++) {
      const distance = lengths[lengths.length - 1] * i / (SAMPLES - 1)
      while (index < stroke.length - 1 && lengths[index] < distance) index++
      const prev = Math.max(index - 1, 0)
      const fraction = (distance - lengths[prev]) / (lengths[index] - lengths[prev] || 1)
      points.push({ x: stroke[prev].x + (stroke[index].x - stroke[prev].x) * fraction,
        y: stroke[prev].y + (stroke[index].y - stroke[prev].y) * fraction })
    }
  }
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys)
  const scale = Math.max(maxX - minX, maxY - minY)
  if (scale < 70) return null
  const cx = (maxX + minX) / 2, cy = (maxY + minY) / 2
  return Uint8Array.from(points.flatMap(p => [
    Math.round(127.5 + (p.x - cx) * 255 / scale),
    Math.round(127.5 + (p.y - cy) * 255 / scale),
  ]))
}

function strokeCost(input: Uint8Array, a: number, target: Uint8Array, b: number) {
  let forward = 0, reverse = 0
  for (let offset = 0; offset < STRIDE; offset += 2) {
    const x = input[a + offset], y = input[a + offset + 1]
    forward += (x - target[b + offset]) ** 2 + (y - target[b + offset + 1]) ** 2
    reverse += (x - target[b + STRIDE - offset - 2]) ** 2 + (y - target[b + STRIDE - offset - 1]) ** 2
  }
  return Math.min(forward, reverse) / SAMPLES
}

function glyphCost(input: Uint8Array, target: Uint8Array) {
  const count = input.length / STRIDE
  const used = new Uint8Array(count)
  let sum = 0, worst = 0
  for (let i = 0; i < count; i++) {
    let closest = -1, cost = Infinity
    for (let j = 0; j < count; j++) {
      if (used[j]) continue
      const value = strokeCost(input, i * STRIDE, target, j * STRIDE)
      if (value < cost) { closest = j; cost = value }
    }
    used[closest] = 1
    sum += cost
    worst = Math.max(worst, cost)
  }
  return 0.75 * sum / count + 0.25 * worst
}

/** Independent transcription. Ambiguous shapes, merged strokes and missing data may return null. */
export async function recognizeInk(ink: Ink): Promise<string | null> {
  if (!ink.length || ink.length > 36) return null
  const input = normalize(ink)
  if (!input) return null
  try {
    const candidates = (await loadDictionary()).get(ink.length) ?? []
    let first = Infinity, second = Infinity, result: string | null = null
    for (const { char, shape } of candidates) {
      const cost = glyphCost(input, shape)
      if (cost < first) {
        second = first
        first = cost
        result = char
      } else if (cost < second) {
        second = cost
      }
    }
    // Both an absolute geometric match and a clear gap to the runner-up are required.
    return first < 365 && second > (first + 32) * 1.75 ? result : null
  } catch {
    return null
  }
}
