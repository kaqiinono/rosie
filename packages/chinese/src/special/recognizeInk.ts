import type { HandwritingStroke } from '@rosie/ui'
import { distinct } from './inkPolicy'

type Ink = readonly HandwritingStroke[]
type Glyph = { char: string; shape: Uint8Array }
type Dictionary = { groups: Map<number, Glyph[]>; byChar: Map<string, Glyph> }

export type InkInspection =
  | { result: 'match' }
  | { result: 'order'; stroke: number; expectedStroke: number; reversed: boolean }
  | { result: 'uncertain'; reason: 'count' | 'missing' | 'unavailable' | 'tiny' | 'incomplete' | 'ambiguous' | 'shape'; expectedCount?: number }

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
      const byChar = new Map<string, Glyph>()
      for (const [char, encoded] of Object.entries(data.entries)) {
        const shape = Uint8Array.from(atob(encoded), value => value.charCodeAt(0))
        const count = shape.length / STRIDE
        let group = groups.get(count)
        if (!group) groups.set(count, group = [])
        const glyph = { char, shape }
        group.push(glyph)
        byChar.set(char, glyph)
      }
      return { groups, byChar }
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
    return (await loadDictionary()).byChar.get(char)?.shape.length === count * STRIDE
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

function strokeCost(input: Uint8Array, a: number, target: Uint8Array, b: number, direction?: 'forward' | 'reverse') {
  let forward = 0, reverse = 0
  for (let offset = 0; offset < STRIDE; offset += 2) {
    const x = input[a + offset], y = input[a + offset + 1]
    forward += (x - target[b + offset]) ** 2 + (y - target[b + offset + 1]) ** 2
    reverse += (x - target[b + STRIDE - offset - 2]) ** 2 + (y - target[b + STRIDE - offset - 1]) ** 2
  }
  return (direction === 'forward' ? forward : direction === 'reverse' ? reverse : Math.min(forward, reverse)) / SAMPLES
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
    const candidates = (await loadDictionary()).groups.get(ink.length) ?? []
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

/** 核验已知字，不向转录或候选列表补字。只有字形明确时才区分笔次、方向。 */
export async function inspectOrderedInk(char: string, ink: Ink): Promise<InkInspection> {
  try {
    if (!ink.length || ink.some(line => line.length < 2 ||
      line.some(p => !Number.isFinite(p.x) || !Number.isFinite(p.y)))) return { result: 'uncertain', reason: 'incomplete' }
    const { groups, byChar } = await loadDictionary()
    const target = byChar.get(char)
    // 有效模板的长边归一化为 0～255。空白或截断的数据不能用来推断笔数。
    if (!target || target.shape.length % STRIDE || !target.shape.includes(0) || !target.shape.includes(255)) {
      return { result: 'uncertain', reason: 'missing' }
    }
    const expectedCount = target.shape.length / STRIDE
    if (ink.length !== expectedCount) return { result: 'uncertain', reason: 'count', expectedCount }
    const group = groups.get(expectedCount)
    if (!group || ink.length > 36) return { result: 'uncertain', reason: 'missing' }
    const input = normalize(ink)
    if (!input) return { result: 'uncertain', reason: 'tiny' }
    if (!distinct(char, ink)) return { result: 'uncertain', reason: 'ambiguous' }

    // 逐笔寻找唯一对应的模板笔画。相邻两横很近时，不凭稍小的误差推断先后。
    const used = new Set<number>()
    let order: InkInspection | undefined
    for (let a = 0; a < input.length; a += STRIDE) {
      let best = Infinity, second = Infinity, closest = -1
      for (let b = 0; b < target.shape.length; b += STRIDE) {
        const cost = strokeCost(input, a, target.shape, b)
        if (cost < best) {
          second = best
          best = cost
          closest = b
        } else if (cost < second) second = cost
      }
      if (best >= 32 ** 2) return { result: 'uncertain', reason: 'shape' }
      if (used.has(closest) || second <= best * 1.3 + 16) return { result: 'uncertain', reason: 'ambiguous' }
      used.add(closest)
      const forward = strokeCost(input, a, target.shape, closest, 'forward')
      const reverse = strokeCost(input, a, target.shape, closest, 'reverse')
      // 短点反写对整字均值影响很小，必须单独核对；原地点击无方向可判。
      if (Math.max(forward, reverse) <= best * 1.3 + 16) return { result: 'uncertain', reason: 'ambiguous' }
      if (!order && (a !== closest || reverse < forward)) {
        order = { result: 'order', stroke: a / STRIDE + 1, expectedStroke: closest / STRIDE + 1, reversed: reverse < forward }
      }
    }

    // 按 255 格归一化。正序核验允许约一成的整体偏移，报告笔顺问题须达到独立识别标准。
    const cost = glyphCost(input, target.shape)
    if (cost >= (order ? 365 : 25 ** 2)) return { result: 'uncertain', reason: 'shape' }
    if (group.some(glyph => glyph !== target && glyphCost(input, glyph.shape) <= (cost + 32) * 1.75)) {
      return { result: 'uncertain', reason: 'ambiguous' }
    }
    return order ?? { result: 'match' }
  } catch {
    return { result: 'uncertain', reason: 'unavailable' }
  }
}

export async function verifyOrderedInk(char: string, ink: Ink): Promise<InkInspection['result']> {
  return (await inspectOrderedInk(char, ink)).result
}
