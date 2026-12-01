type Point = { x: number; y: number }
export type Obstacle = { left: number; top: number; right: number; bottom: number; ellipse: boolean; decoration?: boolean }
export type BubbleSpace = { width: number; height: number; ground: Point; obstacles: Obstacle[] }
export type BubbleSpec = { id: string; diameter: number; radius: number; nearGround: boolean }
export type Placement = Point & BubbleSpec
export type MovingBubble = Placement & { homeX: number; homeY: number; vx: number; vy: number; pinned: boolean }

function clearance(x: number, y: number, space: BubbleSpace) {
  let free = Math.min(x, space.width - x, y, space.height - y)
  for (const box of space.obstacles) {
    if (box.ellipse) {
      const rx = (box.right - box.left) / 2
      const ry = (box.bottom - box.top) / 2
      const distance = Math.hypot((x - box.left - rx) / rx, (y - box.top - ry) / ry)
      free = Math.min(free, (distance - 1) * Math.min(rx, ry))
    } else {
      const dx = Math.max(box.left - x, 0, x - box.right)
      const dy = Math.max(box.top - y, 0, y - box.bottom)
      free = Math.min(free, Math.hypot(dx, dy))
    }
    if (free <= 0) break
  }
  return free
}

function directionFor(id: string) {
  let hash = 2166136261
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619)
  return ((hash >>> 0) % 360) * Math.PI / 180
}

type Candidate = Point & { free: number }

function sampleSpace(space: BubbleSpace, radius: number, stride = Math.max(12, Math.ceil(Math.sqrt(space.width * space.height / 14000))), minClearance = radius) {
  const candidates: Candidate[] = []
  for (let y = radius; y <= space.height - radius; y += stride) {
    for (let x = radius; x <= space.width - radius; x += stride) {
      const free = clearance(x, y, space)
      if (free >= minClearance) candidates.push({ x, y, free })
    }
  }
  return candidates
}

/** Greedy placement in queue order. A smaller bubble may still fit after a larger one goes into the box. */
export function packBubbles(specs: BubbleSpec[], space: BubbleSpace, previous: MovingBubble[], samples?: Candidate[]) {
  const placed: Placement[] = []
  if (!specs.length || !space.width || !space.height) return placed
  const prior = new Map(previous.map(body => [body.id, body]))
  const candidates = samples ? samples.map(point => ({ ...point })) : sampleSpace(space, Math.min(...specs.map(spec => spec.radius)))
  // Preserve the target under a finger or keyboard focus wherever it still fits.
  const ordered = [...specs].sort((a, b) => Number(!!prior.get(b.id)?.pinned) - Number(!!prior.get(a.id)?.pinned))
  for (const spec of ordered) {
    const { radius } = spec
    const old = prior.get(spec.id)
    let position: Point | undefined
    if (old && clearance(old.x, old.y, space) >= radius &&
      placed.every(other => Math.hypot(old.x - other.x, old.y - other.y) >= radius + other.radius)) {
      position = old
    } else {
      const x = old?.x ?? (spec.nearGround ? space.ground.x : space.width / 2)
      const y = old?.y ?? (spec.nearGround ? space.ground.y - radius : radius + 18 * (1 + Math.sin(directionFor(spec.id))))
      let best = Infinity
      for (const point of candidates) {
        if (point.free < radius) continue
        const score = Math.abs(point.x - x) * 0.6 + Math.abs(point.y - y) + 3 * Math.max(0, radius + 10 - point.free)
        if (score < best) {
          best = score
          position = point
        }
      }
    }
    if (!position) continue
    const { x, y } = position
    placed.push({ ...spec, x, y })
    for (const point of candidates) {
      point.free = Math.min(point.free, Math.hypot(point.x - x, point.y - y) - radius)
    }
  }
  return placed
}

const MIN_DIAMETER = 44

/** At minimum size, keep the centers as far apart as possible even when the rims touch. */
function spreadCenters(specs: BubbleSpec[], space: BubbleSpace, previous: MovingBubble[], samples: Candidate[]): Placement[] {
  const radius = specs[0].radius
  let sites = samples
  if (sites.length < specs.length) {
    // Leaf faces can yield space on a crowded screen. Their clickable date labels remain obstacles.
    const controls = { ...space, obstacles: space.obstacles.filter(box => !box.ellipse) }
    const stride = Math.max(2, Math.min(8, Math.floor(Math.sqrt(space.width * space.height / (specs.length * 8)))))
    sites = sampleSpace(controls, radius, stride)
    const inset = Math.min(radius, space.width / 2, space.height / 2)
    if (!sites.length) sites = sampleSpace(controls, inset, stride, 1)
    if (!sites.length) sites = sampleSpace(controls, inset, stride, 0)
    const decorations = controls.obstacles.filter(box => box.decoration)
    const decorationSpace = { ...space, obstacles: decorations }
    const clearsDecorations = ({ x, y }: Point) => !decorations.length || clearance(x, y, decorationSpace) >= radius
    sites = sites.filter(clearsDecorations)
    if (sites.length > 0 && sites.length < specs.length) {
      const divisions = Math.ceil(Math.sqrt(specs.length / sites.length))
      const refined: Candidate[] = []
      for (const site of sites) {
        const span = Math.min(stride / 2, Math.max(1, site.free - radius))
        for (let j = 0; j < divisions * divisions; j++) {
          const point = { ...site, x: site.x + ((j % divisions + 0.5) / divisions - 0.5) * span,
            y: site.y + ((Math.floor(j / divisions) + 0.5) / divisions - 0.5) * span }
          if (clearsDecorations(point)) refined.push(point)
        }
      }
      if (refined.length) sites = refined
    }
  }
  if (!sites.length) return []
  const prior = new Map(previous.map(body => [body.id, body]))
  const nearest = new Float64Array(sites.length).fill(Infinity)
  return specs.map(spec => {
    const target = prior.get(spec.id) ?? (spec.nearGround ? space.ground : { x: space.width / 2, y: radius })
    let best = 0
    let tie = Infinity
    for (let i = 0; i < sites.length; i++) {
      if (nearest[i] < nearest[best]) continue
      const distance = (sites[i].x - target.x) ** 2 + (sites[i].y - target.y) ** 2
      if (nearest[i] > nearest[best] || distance < tie) {
        best = i
        tie = distance
      }
    }
    const { x, y } = sites[best]
    for (let i = 0; i < sites.length; i++) {
      nearest[i] = Math.min(nearest[i], (sites[i].x - x) ** 2 + (sites[i].y - y) ** 2)
    }
    return { ...spec, x, y }
  })
}

export function releaseBubbles(specs: BubbleSpec[], space: BubbleSpace, previous: MovingBubble[]) {
  let placements = packBubbles(specs, space, previous)
  if (placements.length === specs.length || !space.width || !space.height) return { placements, overlapping: false }

  const samples = sampleSpace(space, MIN_DIAMETER / 2 + 1)
  const resized = (scale: number) => specs.map(spec => {
    const diameter = MIN_DIAMETER + Math.floor((spec.diameter - MIN_DIAMETER) * scale)
    return { ...spec, diameter, radius: diameter / 2 + 1 }
  })
  const smallest = resized(0)
  placements = packBubbles(smallest, space, previous, samples)
  if (placements.length < specs.length) {
    const spread = spreadCenters(smallest, space, previous, samples)
    return spread.length ? { placements: spread, overlapping: true } : { placements, overlapping: false }
  }

  // Find a roomy fit in the measured gaps. All probes reuse the same wall-clearance samples.
  let low = 0
  let high = 1
  for (let attempt = 0; attempt < 4; attempt++) {
    const scale = (low + high) / 2
    const trial = packBubbles(resized(scale), space, previous, samples)
    if (trial.length === specs.length) {
      placements = trial
      low = scale
    } else high = scale
  }
  return { placements, overlapping: false }
}

/** Split shared touch areas at the midpoint between centers, independently of paint order. */
export function overlapHitCells(placements: Placement[]) {
  const cells: Record<string, string> = {}
  for (const bubble of placements) {
    const r = bubble.diameter / 2
    let vertices = [{ x: -r, y: -r }, { x: r, y: -r }, { x: r, y: r }, { x: -r, y: r }]
    let clipped = false
    for (const other of placements) {
      const dx = other.x - bubble.x
      const dy = other.y - bubble.y
      const distanceSq = dx * dx + dy * dy
      if (!distanceSq || distanceSq >= bubble.diameter ** 2) continue
      clipped = true
      const next: Point[] = []
      for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i]
        const b = vertices[(i + 1) % vertices.length]
        const from = a.x * dx + a.y * dy - distanceSq / 2
        const to = b.x * dx + b.y * dy - distanceSq / 2
        if (from <= 0) next.push(a)
        if ((from < 0 && to > 0) || (from > 0 && to < 0)) {
          const t = from / (from - to)
          next.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
        }
      }
      vertices = next
    }
    if (clipped) {
      const percent = (v: number) => `${(50 + 50 * v / r).toFixed(2)}%`
      cells[bubble.id] = `polygon(${vertices.map(p => `${percent(p.x)} ${percent(p.y)}`).join(', ')})`
    }
  }
  return cells
}

export function movingBubble(item: Placement, previous?: MovingBubble): MovingBubble {
  const angle = directionFor(item.id)
  return { ...item, homeX: item.x, homeY: item.y,
    vx: previous?.vx ?? 11 * Math.cos(angle), vy: previous?.vy ?? 9 * Math.sin(angle), pinned: false }
}

/** Each move starts from a valid layout and is accepted only if it still clears every other bubble. */
export function driftBubbles(bodies: MovingBubble[], space: BubbleSpace, seconds: number) {
  for (const body of bodies) {
    if (body.pinned) continue
    const dx = body.vx * seconds
    const dy = body.vy * seconds
    const x = body.x + dx
    const y = body.y + dy
    if (Math.abs(x - body.homeX) > 28 && dx * (x - body.homeX) > 0) { body.vx *= -1; continue }
    if (Math.abs(y - body.homeY) > 22 && dy * (y - body.homeY) > 0) { body.vy *= -1; continue }
    if (clearance(x, y, space) < body.radius) {
      const blockX = clearance(x, body.y, space) < body.radius
      const blockY = clearance(body.x, y, space) < body.radius
      if (blockX || !blockY) body.vx *= -1
      if (blockY || !blockX) body.vy *= -1
      continue
    }
    const other = bodies.find(peer => peer !== body &&
      (x - peer.x) ** 2 + (y - peer.y) ** 2 < (body.radius + peer.radius) ** 2)
    if (!other) {
      body.x = x
      body.y = y
      continue
    }
    const distance = Math.hypot(other.x - body.x, other.y - body.y)
    const nx = (other.x - body.x) / distance
    const ny = (other.y - body.y) / distance
    const approaching = (body.vx - (other.pinned ? 0 : other.vx)) * nx + (body.vy - (other.pinned ? 0 : other.vy)) * ny
    if (approaching <= 0) continue
    const impulse = other.pinned ? 2 * approaching : approaching
    body.vx -= impulse * nx
    body.vy -= impulse * ny
    if (!other.pinned) {
      other.vx += impulse * nx
      other.vy += impulse * ny
    }
  }
}
