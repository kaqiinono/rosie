'use client'

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import Bubbles, { isGroundBubble, type BubblesProps } from '@/components/tree-demo/garden/Bubbles'
import { ACADEMIC_BUBBLE_DIAMETER, GROUND_BUBBLE_DIAMETER } from '@/components/tree-demo/garden/model'
import { driftBubbles, movingBubble, overlapHitCells, packBubbles, releaseBubbles, type BubbleSpace, type BubbleSpec, type MovingBubble } from './bubbleLayout'

type Layout = { space: BubbleSpace; bodies: MovingBubble[]; overlapping: boolean; hitCells: Record<string, string> }
const playBubbleSpec: BubbleSpec = { id: 'play-bubble', diameter: 72, radius: 78, nearGround: false }

export default function ScatteredBubbles({ onVisibleChange, released, playBubble, ...props }: BubblesProps & {
  onVisibleChange: (ids: ReadonlySet<string>) => void
  released: boolean
  playBubble?: ReactNode
}) {
  const area = useRef<HTMLDivElement>(null)
  const motion = useRef<MovingBubble[]>([])
  const normalPositions = useRef<MovingBubble[]>([])
  const membership = useRef<Set<string> | null>(null)
  const [layout, setLayout] = useState<Layout | null>(null)
  const hasPlayBubble = !!playBubble
  // Include the visible decorations in the contact radius. Timers changing their text do not resize a bubble.
  const signature = JSON.stringify(props.bubbles.map(bud => {
    const nearGround = isGroundBubble(bud)
    const radius = (nearGround ? GROUND_BUBBLE_DIAMETER : ACADEMIC_BUBBLE_DIAMETER) / 2
    const trim = bud.crown ? 22 : nearGround ? 15
      : props.states?.[bud.id] === 'running' || bud.makeupDate ? 20 : props.savingIds?.has(bud.id) ? 10 : 1
    return { id: bud.id, diameter: radius * 2, radius: radius + trim, nearGround }
  }))
  const hidden = JSON.stringify(props.bubbles.filter(bud => props.hiddenIds?.has(bud.id)).map(bud => bud.id))

  useLayoutEffect(() => {
    const element = area.current
    const scene = element?.closest<HTMLElement>('.tg-scene')
    if (!element || !scene) return
    const specs: BubbleSpec[] = JSON.parse(signature)
    let frame = 0
    let lastGeometry = ''
    const measure = () => {
      const header = scene.querySelector('header')?.getBoundingClientRect()
      if (header) scene.style.setProperty('--tg-header-height', `${header.bottom - scene.getBoundingClientRect().top + 8}px`)
      const bounds = element.getBoundingClientRect()
      const groundRect = scene.querySelector('[data-tree-ground]')?.getBoundingClientRect()
      const ground = groundRect?.width
        ? { x: groundRect.left + groundRect.width / 2 - bounds.left, y: groundRect.bottom - bounds.top }
        : { x: bounds.width / 2, y: bounds.height }
      const obstacle = (node: Element) => {
        const rect = node.getBoundingClientRect()
        if (!rect.width || !rect.height) return []
        return [{ left: rect.left - bounds.left - 12, right: rect.right - bounds.left + 12,
          top: rect.top - bounds.top - 12, bottom: rect.bottom - bounds.top + 12,
          ellipse: node.getAttribute('data-tree-obstacle') === 'day-region' }]
      }
      const space: BubbleSpace = { width: bounds.width, height: bounds.height, ground,
        obstacles: Array.from(scene.querySelectorAll('[data-tree-obstacle]')).flatMap(obstacle) }
      const box = scene.querySelector('[data-tree-bubble-box]')
      const boxObstacles = box ? obstacle(box) : []
      const geometry = JSON.stringify([space, boxObstacles])
      if (geometry === lastGeometry) return
      lastGeometry = geometry
      const previous = released ? motion.current : normalPositions.current
      if (released) space.obstacles.push(...boxObstacles)
      const reservedPlay = hasPlayBubble ? packBubbles([playBubbleSpec], space, previous)[0] : undefined
      const play = reservedPlay ?? (hasPlayBubble && space.width > 0 && space.height > 0
        ? { ...playBubbleSpec, x: space.width / 2, y: Math.min(playBubbleSpec.radius, space.height / 2) }
        : undefined)
      const homeworkSpace = reservedPlay ? { ...space, obstacles: [...space.obstacles, {
        left: reservedPlay.x - reservedPlay.radius, right: reservedPlay.x + reservedPlay.radius,
        top: reservedPlay.y - reservedPlay.radius, bottom: reservedPlay.y + reservedPlay.radius, ellipse: true,
      }] } : space
      const packed = released ? releaseBubbles(specs, homeworkSpace, previous)
        : { placements: packBubbles(specs, homeworkSpace, previous), overlapping: false }
      let { placements } = packed
      if (!released && boxObstacles.length && placements.length < specs.length) {
        space.obstacles.push(...boxObstacles)
        if (reservedPlay) homeworkSpace.obstacles.push(...boxObstacles)
        placements = packBubbles(specs, homeworkSpace, previous)
      }
      const old = new Map(motion.current.map(body => [body.id, body]))
      const bodies = (play ? [play, ...placements] : placements).map(item => movingBubble(item, old.get(item.id)))
      motion.current = bodies
      if (!released) normalPositions.current = bodies
      setLayout({ space, bodies, overlapping: packed.overlapping, hitCells: packed.overlapping ? overlapHitCells(placements) : {} })
      const ids = new Set(placements.map(body => body.id))
      const last = membership.current
      if (!last || ids.size !== last.size || placements.some(body => !last.has(body.id))) {
        membership.current = ids
        onVisibleChange(ids)
      }
    }
    const schedule = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(measure)
    }
    const observer = new ResizeObserver(schedule)
    const observeObstacles = () => {
      observer.disconnect()
      observer.observe(element)
      scene.querySelectorAll('header, .tg-tree-wrap, [data-tree-obstacle], [data-tree-bubble-box]').forEach(node => observer.observe(node))
    }
    observeObstacles()
    measure()
    const changes = new MutationObserver(() => { observeObstacles(); schedule() })
    const tree = scene.querySelector('.tg-tree-wrap')
    if (tree) changes.observe(tree, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['data-tree-obstacle'] })
    const sky = scene.querySelector('.tg-sky')
    if (sky) changes.observe(sky, { childList: true, subtree: true })
    changes.observe(scene, { attributes: true, attributeFilter: ['data-panels-packed'] })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      changes.disconnect()
      window.removeEventListener('resize', schedule)
    }
  }, [signature, onVisibleChange, released, hasPlayBubble])

  useLayoutEffect(() => {
    if (!layout || !area.current) return
    const { bodies, space, overlapping } = layout
    const nodes = new Map(Array.from(area.current.querySelectorAll<HTMLElement>('[data-bubble-id]'),
      el => [el.dataset.bubbleId!, el] as const))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
    const hover = window.matchMedia('(hover: hover)')
    let frame = 0
    let previous = 0
    function paint() {
      for (const body of bodies) {
        const slot = nodes.get(body.id)?.parentElement
        if (slot) slot.style.translate = `${body.x - body.homeX}px ${body.y - body.homeY}px`
      }
    }
    function tick(now: number) {
      for (const body of bodies) {
        const el = nodes.get(body.id)
        body.pinned = !el || el.matches(':active, :focus-visible, :has(:focus-visible), [data-holding], [data-saving]') || (hover.matches && el.matches(':hover'))
      }
      driftBubbles(bodies, space, previous ? Math.min((now - previous) / 1000, 0.04) : 0)
      paint()
      previous = now
      frame = requestAnimationFrame(tick)
    }
    function resume() {
      cancelAnimationFrame(frame)
      previous = 0
      if (!document.hidden && !reduce.matches && !overlapping && nodes.size) {
        frame = requestAnimationFrame(tick)
      }
    }
    paint()
    resume()
    reduce.addEventListener('change', resume)
    document.addEventListener('visibilitychange', resume)
    return () => {
      cancelAnimationFrame(frame)
      reduce.removeEventListener('change', resume)
      document.removeEventListener('visibilitychange', resume)
    }
  }, [layout, hidden])

  const positions = Object.fromEntries((layout?.bodies ?? []).map(body => [body.id, {
    x: body.homeX, y: body.homeY, diameter: body.diameter, hitCell: layout?.hitCells[body.id],
  }]))
  const playPosition = positions[playBubbleSpec.id]
  return (
    <div ref={area} className="tg-bubble-area tg-bubble-area--scattered" data-overlapping={layout?.overlapping || undefined}>
      <Bubbles {...props} bubbles={props.bubbles.filter(bud => positions[bud.id])} positions={positions} />
      {playBubble && playPosition && (
        <div className="tg-bslot" style={{ left: playPosition.x, top: playPosition.y, zIndex: 6 }}>
          <div data-bubble-id={playBubbleSpec.id}>{playBubble}</div>
        </div>
      )}
    </div>
  )
}
