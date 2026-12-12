import type { CharacterJson } from 'hanzi-writer'

type Point = { x: number; y: number }
type Stroke = readonly Point[]
type Crossing = { prior: number; model: Point; ink: Point; path: Stroke }

// Hanzi Writer's y-axis points up. All comparisons use the same 1000² grid as the ink.
const inset = 50
const scale = (1000 - 2 * inset) / 1024
export const glyphTransform = `translate(${inset} ${inset}) scale(${scale} ${-scale}) translate(0 -900)`

export function gridPoint(point: Point) {
  return { x: inset + point.x * scale, y: inset + (900 - point.y) * scale }
}

function median(data: CharacterJson, index: number) {
  return data.medians[index].map(([x, y]) => gridPoint({ x, y }))
}

function distance(a: Point, b: Point) {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function interpolate(a: Point, b: Point, t: number) {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

function lengthOf(points: Stroke) {
  return points.reduce((sum, p, i) => i ? sum + distance(points[i - 1], p) : sum, 0)
}

// Sample by distance, not number of pointer events. A slow corner has many more
// samples than the straight part of a 撇折.
function pointAt(points: Stroke, length: number) {
  for (let i = 1; i < points.length; i++) {
    const span = distance(points[i - 1], points[i])
    if (span && length <= span) return interpolate(points[i - 1], points[i], length / span)
    length -= span
  }
  return points[points.length - 1]
}

function intersection(a: Point, b: Point, c: Point, d: Point, minSine: number) {
  const dx = b.x - a.x, dy = b.y - a.y
  const ex = d.x - c.x, ey = d.y - c.y
  const det = dx * ey - dy * ex
  if (!det || Math.abs(det) < minSine * distance(a, b) * distance(c, d)) return
  const t = ((c.x - a.x) * ey - (c.y - a.y) * ex) / det
  const u = ((c.x - a.x) * dy - (c.y - a.y) * dx) / det
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return interpolate(a, b, t)
}

// Only use clear, transverse intersections inside both strokes. A hook,
// tangent or endpoint meeting another stroke does not require a crossing.
function crossing(target: Stroke, prior: Stroke, ink: Stroke) {
  const total = lengthOf(prior)
  const written = lengthOf(ink)
  if (total < 120 || written < total * 0.55 || written > total * 1.65) return
  let along = 0
  for (let i = 1; i < prior.length; i++) {
    const a = prior[i - 1], b = prior[i]
    const dx = b.x - a.x, dy = b.y - a.y
    const span = distance(a, b)
    for (let j = 1; j < target.length; j++) {
      const model = intersection(a, b, target[j - 1], target[j], 0.8)
      if (!model) continue
      const at = along + distance(a, model)
      if (Math.min(at, total - at, distance(model, target[0]), distance(model, target[target.length - 1])) < 48) continue
      const location = at / total * written
      const before = pointAt(ink, location - 24), after = pointAt(ink, location + 24)
      if ((after.x - before.x) * dx + (after.y - before.y) * dy < 30 * span) continue
      return { model, ink: pointAt(ink, location), path: ink }
    }
    along += span
  }
}

// Require an actual crossing near the predicted location, with room for
// handwriting variation. A stroke that merely stops at the line is too short.
export function missedCrossing(points: Stroke, crossings: readonly Crossing[]) {
  return crossings.find(({ ink, path }) => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      if (Math.min(a.x, b.x) > ink.x + 90 || Math.max(a.x, b.x) < ink.x - 90 ||
          Math.min(a.y, b.y) > ink.y + 90 || Math.max(a.y, b.y) < ink.y - 90) continue
      for (let j = 1; j < points.length; j++) {
        const hit = intersection(a, b, points[j - 1], points[j], 0.25)
        if (hit && distance(hit, ink) <= 90 && Math.min(distance(points[0], hit),
          distance(points[points.length - 1], hit), distance(path[0], hit), distance(path[path.length - 1], hit)) >= 12) return false
      }
    }
    return true
  })?.prior
}

export function strokePlacement(data: CharacterJson, strokes: readonly Stroke[], name?: string) {
  const index = strokes.length
  if (!index || !data.medians[index] || (name !== '横' && name !== '竖')) return
  const target = median(data, index)
  const crossings: Crossing[] = []
  strokes.forEach((points, prior) => {
    if (points.length < 2) return
    const match = crossing(target, median(data, prior), points)
    if (match) crossings.push({ ...match, prior })
  })
  if (!crossings.length) return

  // Translate only this median, never the cached character or the child's ink.
  const shift = (axis: keyof Point) => crossings.reduce((sum, c) => sum + c.ink[axis] - c.model[axis], 0) / crossings.length
  const x = shift('x'), y = shift('y')
  const guide = target.map(p => ({ x: p.x + x, y: p.y + y }))
  if (Math.hypot(x, y) > 180 || guide.some(p => Math.min(p.x, p.y, 1000 - p.x, 1000 - p.y) < 20) ||
    missedCrossing(guide, crossings) !== undefined) return
  const medians = data.medians.slice()
  medians[index] = medians[index].map(([a, b]) => [a + x / scale, b - y / scale])
  return { crossings, x, y, data: { ...data, medians } }
}
