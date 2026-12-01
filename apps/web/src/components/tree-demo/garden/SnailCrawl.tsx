import { useEffect, useRef } from 'react'
import DecorationArt from './DecorationArt'
import { AnimalButton } from './SceneAnimal'
import styles from './SceneDecorations.module.css'

type Point = { x: number; y: number }
type Box = { left: number; right: number; top: number; bottom: number; ellipse?: boolean }
type Direction = 1 | -1
type Route = { limits: Box; obstacles: Box[] }

const artWidth = 72
const artTop = 22
const artBottom = 72
const crawlSpeed = 19
const obstacleSelector = '[data-snail-obstacle], [data-tree-obstacle], [data-tree-bubble-box]'

function readRoute(scene: Element, track: SVGGElement, range: SVGRectElement): Route | null {
  const matrix = track.getScreenCTM()
  if (!matrix) return null
  const inverse = matrix.inverse()
  const { x, y, width, height } = range.getBBox()
  const obstacles = Array.from(scene.querySelectorAll(obstacleSelector)).flatMap(node => {
    if (track.contains(node) || node.matches('[data-empty="true"]')) return []
    const rect = node.getBoundingClientRect()
    if (!rect.width || !rect.height) return []
    const corners = [
      [rect.left, rect.top], [rect.left, rect.bottom], [rect.right, rect.top], [rect.right, rect.bottom],
    ].map(([x, y]) => new DOMPoint(x, y).matrixTransform(inverse))
    return [{
      left: Math.min(...corners.map(point => point.x)),
      right: Math.max(...corners.map(point => point.x)),
      top: Math.min(...corners.map(point => point.y)),
      bottom: Math.max(...corners.map(point => point.y)),
      ellipse: node.getAttribute('data-tree-obstacle') === 'day-region',
    }]
  })
  return {
    limits: { left: x, right: x + width - artWidth, top: y - artTop, bottom: y + height - artBottom },
    obstacles,
  }
}

function clearPath(from: Point, to: Point, obstacles: Box[]) {
  const left = Math.min(from.x, to.x)
  const right = Math.max(from.x, to.x) + artWidth
  const top = Math.min(from.y, to.y) + artTop
  const bottom = Math.max(from.y, to.y) + artBottom
  return obstacles.every(box => {
    if (box.ellipse) {
      const centerX = (box.left + box.right) / 2
      const centerY = (box.top + box.bottom) / 2
      const dx = Math.max(left - centerX, centerX - right, 0)
      const dy = Math.max(top - centerY, centerY - bottom, 0)
      return Math.hypot(dx / ((box.right - box.left) / 2 + 3), dy / ((box.bottom - box.top) / 2 + 3)) >= 1
    }
    return right + 3 <= box.left || left - 3 >= box.right ||
      bottom + 3 <= box.top || top - 3 >= box.bottom
  })
}

function fitPosition(from: Point, { limits, obstacles }: Route): Point {
  const clamped = {
    x: Math.min(limits.right, Math.max(limits.left, from.x)),
    y: Math.min(limits.bottom, Math.max(limits.top, from.y)),
  }
  if (clearPath(clamped, clamped, obstacles)) return clamped
  let best = clamped
  let distance = Infinity
  const columns = Math.max(1, Math.ceil((limits.right - limits.left) / 6))
  for (const y of [clamped.y, limits.top, limits.bottom]) {
    for (let column = 0; column <= columns; column++) {
      const x = limits.left + ((limits.right - limits.left) * column) / columns
      const point = { x, y }
      const offset = Math.hypot(x - clamped.x, y - clamped.y)
      if (offset >= distance || !clearPath(point, point, obstacles)) continue
      best = point
      distance = offset
    }
  }
  return best
}

function nextTarget(from: Point, direction: Direction, { limits, obstacles }: Route): Point | null {
  const ahead = (distance: number) => Math.min(limits.right, Math.max(limits.left, from.x + direction * distance))
  const forward = ahead(24)
  if (Math.abs(forward - from.x) < 0.5) return null

  const center = { x: forward, y: 0 }
  if (clearPath(from, center, obstacles)) return center
  const straight = { x: forward, y: from.y }
  if (clearPath(from, straight, obstacles)) return straight

  for (const y of [limits.top, limits.bottom]) {
    if (y === from.y) continue
    const detour = { x: ahead(7), y }
    if (clearPath(from, detour, obstacles) && clearPath(detour, { x: forward, y }, obstacles)) return detour
  }
  for (const distance of [12, 6, 2]) {
    const short = { x: ahead(distance), y: from.y }
    if (Math.abs(short.x - from.x) > 0.5 && clearPath(from, short, obstacles)) return short
  }
  return null
}

export default function SnailCrawl() {
  const track = useRef<SVGGElement>(null)
  const range = useRef<SVGRectElement>(null)
  const art = useRef<SVGGElement>(null)
  const activation = useRef<(() => void) | null>(null)

  useEffect(() => {
    const trackElement = track.current
    const rangeElement = range.current
    const artElement = art.current
    const scene = trackElement?.closest('.tg-scene')
    if (!trackElement || !rangeElement || !artElement || !scene) return

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    let position: Point = { x: 0, y: 0 }
    let direction: Direction = 1
    let target: Point | null = null
    let last = 0
    let nextMeasurement = 0
    let frame = 0
    let previousTransform = ''

    const paint = () => {
      const transform = direction === 1 && position.x === 0 && position.y === 0 ? ''
        : `translate(${position.x + (direction === -1 ? artWidth : 0)} ${position.y}) scale(${direction} 1)`
      if (transform !== previousTransform) {
        if (transform) artElement.setAttribute('transform', transform)
        else artElement.removeAttribute('transform')
        previousTransform = transform
      }
    }

    const measure = () => {
      const route = readRoute(scene, trackElement, rangeElement)
      if (!route) {
        target = null
        return null
      }
      const { limits, obstacles } = route
      position = fitPosition(position, route)
      if (target && (target.x < limits.left || target.x > limits.right ||
        target.y < limits.top || target.y > limits.bottom || !clearPath(position, target, obstacles))) target = null
      paint()
      return route
    }

    const tick = (time: number) => {
      if (time >= nextMeasurement) {
        measure()
        nextMeasurement = time + 350
      }
      if (!target) return
      const dx = target.x - position.x
      const dy = target.y - position.y
      const length = Math.hypot(dx, dy)
      const distance = crawlSpeed * Math.min(last ? (time - last) / 1000 : 0, 0.05)
      if (length <= distance) {
        position = target
        target = null
      } else {
        position = { x: position.x + dx * distance / length, y: position.y + dy * distance / length }
      }
      paint()
      last = time
      if (target) frame = requestAnimationFrame(tick)
    }

    activation.current = () => {
      if (target || reduce.matches || document.hidden) return
      const route = measure()
      if (!route) return
      target = nextTarget(position, direction, route)
      if (!target) {
        const opposite = direction === 1 ? -1 : 1
        target = nextTarget(position, opposite, route)
        if (target) direction = opposite
      }
      if (target) {
        last = 0
        nextMeasurement = performance.now() + 350
        paint()
        frame = requestAnimationFrame(tick)
      }
    }

    const pause = () => {
      if (!reduce.matches && !document.hidden) return
      cancelAnimationFrame(frame)
      target = null
      if (reduce.matches) {
        position = { x: 0, y: 0 }
        direction = 1
        paint()
      }
    }

    const resize = new ResizeObserver(() => { if (!reduce.matches && !document.hidden) measure() })
    resize.observe(scene)
    resize.observe(rangeElement)
    reduce.addEventListener('change', pause)
    document.addEventListener('visibilitychange', pause)
    return () => {
      activation.current = null
      cancelAnimationFrame(frame)
      resize.disconnect()
      reduce.removeEventListener('change', pause)
      document.removeEventListener('visibilitychange', pause)
    }
  }, [])

  return (
    <g ref={track} className={styles.snailRoute}>
      <rect ref={range} data-tree-obstacle="decoration" y={artTop} width={artWidth} height={artBottom - artTop}
        fill="transparent" className={styles.snailRange} />
      <g ref={art}>
        <AnimalButton label="让背壳小蜗牛爬一段" top={artTop} onActivate={() => activation.current?.()}>
          <DecorationArt id="snail" />
        </AnimalButton>
      </g>
    </g>
  )
}
